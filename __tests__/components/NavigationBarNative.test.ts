/// <reference types="vite/client" />
import { describe, it, expect, afterEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { tick } from 'svelte';
import navSource from '../../src/lib/components/navigation/NavigationBar.svelte?raw';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import NavigationBarWrapper from '../wrappers/NavigationBarWrapper.svelte';
import { componentRules, declarationsOf, unscoped } from '../helpers/componentCss';
import { resolveToken, type PageState } from '../helpers/cssCascade';
import { colour, worstContrast } from '../helpers/colourMath';
import type { Rgb } from '../helpers/contrast';

/**
 * The iOS 26 navigation bar has no background and no divider of its own.
 * Content that scrolls under it is softened by a scroll edge effect: a blur
 * and a tint that fade out below the bar. jsdom does not paint, so the look is
 * asserted on the compiled CSS and the wiring on the rendered DOM.
 */

const rules = componentRules(navSource);
const EDGE = '.navigation-bar::before';
const RT_ATTR = ":where([data-reduced-transparency='true']) .navigation-bar::before";

function at(selector: string, media: string | null = null) {
	const found = declarationsOf(rules, selector, media);
	expect(found, `no rule for ${selector}${media ? ` in ${media}` : ''}`).toBeDefined();
	return found!;
}

describe('NavigationBar compiled CSS', () => {
	it('paints no bar background, blur or divider of its own', () => {
		const bar = at('.navigation-bar');
		expect(bar.background).toBeUndefined();
		expect(bar['backdrop-filter']).toBeUndefined();
		expect(bar['-webkit-backdrop-filter']).toBeUndefined();
		expect(bar['border-bottom']).toBeUndefined();
	});

	it('draws the scroll edge effect as a layer behind the bar content', () => {
		const edge = at(EDGE);
		expect(edge.content).toBe("''");
		expect(edge.position).toBe('absolute');
		expect(edge['z-index']).toBe('-1');
		expect(edge['pointer-events']).toBe('none');
	});

	it('blurs and tints what scrolls under the bar', () => {
		const edge = at(EDGE);
		expect(edge.background).toBe('var(--glass-nav-bg)');
		expect(edge['backdrop-filter']).toBe('blur(var(--glass-blur-nav)) saturate(var(--glass-saturation))');
		expect(edge['-webkit-backdrop-filter']).toBe(edge['backdrop-filter']);
	});

	it('reaches below the bar and fades out there, with no hard edge', () => {
		const edge = at(EDGE);
		expect(edge.inset).toBe('0 0 calc(-1 * var(--glass-nav-edge-fade, 24px)) 0');
		const fade = 'linear-gradient(to bottom, #000 calc(100% - var(--glass-nav-edge-fade, 24px)), transparent)';
		expect(edge['mask-image']).toBe(fade);
		expect(edge['-webkit-mask-image']).toBe(fade);
	});

	it('hides the effect until content scrolls under the bar', () => {
		expect(at(EDGE).opacity).toBe('0');
		expect(at('.navigation-bar.scrolled::before').opacity).toBe('1');
	});

	it('fades the effect in and out with the reduced motion aware token', () => {
		expect(at(EDGE).transition).toBe('opacity var(--transition)');
		expect(at('.navigation-bar').transition).toBeUndefined();
	});

	// `transparent` used to hide the bar and show nothing on scroll. The new
	// default is transparent at rest, so the prop no longer changes the look.
	it('treats transparent the same as the default', () => {
		const touched = rules.filter((r) => unscoped(r.selector).includes('.transparent'));
		expect(touched).toEqual([]);
	});

	it.each([
		['@media (prefers-reduced-transparency: reduce)', EDGE],
		[null, RT_ATTR]
	])('turns into a solid bar under reduced transparency (%s)', (media, selector) => {
		const edge = at(selector, media);
		expect(edge['mask-image']).toBe('none');
		expect(edge['-webkit-mask-image']).toBe('none');
		expect(edge.inset).toBe('0');
	});

	it.each([
		['@media (prefers-contrast: more)', EDGE],
		[null, ":where([data-contrast='more']) .navigation-bar::before"]
	])('turns into a near opaque bar with a strong divider under more contrast (%s)', (media, selector) => {
		const edge = at(selector, media);
		expect(edge['mask-image']).toBe('none');
		expect(edge['-webkit-mask-image']).toBe('none');
		expect(edge.inset).toBe('0');
		expect(edge.background).toBe('var(--_nav-solid)');
		expect(edge['backdrop-filter']).toBe('none');
		expect(edge['border-bottom']).toBe('1px solid #8e8e93');
	});

	it('makes the more contrast bar 98% opaque in both themes', () => {
		expect(at('.navigation-bar')['--_nav-solid']).toBe('rgba(0, 0, 0, 0.98)');
		expect(at(":where(:root[data-theme='light']) .navigation-bar")['--_nav-solid']).toBe(
			'rgba(255, 255, 255, 0.98)'
		);
	});

	it('uses system colours when colours are forced', () => {
		const edge = at(EDGE, '@media (forced-colors: active)');
		expect(edge.background).toBe('Canvas');
		expect(edge['border-bottom']).toBe('1px solid CanvasText');
		expect(edge['mask-image']).toBe('none');
		expect(edge['backdrop-filter']).toBe('none');
	});

	// The titles sit on the scroll edge material, so they follow the adaptive
	// glass tone when one is set, and the theme text colour until then.
	it('reads the title colour from the glass tone, then the theme', () => {
		const ink = 'var(--glass-fg, var(--color-text, var(--glass-text-color-default)))';
		expect(at('.nav-title-compact').color).toBe(ink);
		expect(at('.nav-large-title').color).toBe(ink);
	});
});

describe('NavigationBar title contrast over scrolled content (4.5:1)', () => {
	const backdrops: Rgb[] = [
		[0, 0, 0],
		[255, 255, 255]
	];
	const pages: [string, PageState][] = [
		['dark', { attributes: {}, features: {} }],
		['light', { attributes: { 'data-theme': 'light' }, features: {} }],
		['dark, reduced transparency', { attributes: {}, features: { reducedTransparency: true } }],
		['light, reduced transparency', { attributes: { 'data-theme': 'light' }, features: { reducedTransparency: true } }]
	];

	// The blur only helps, so the worst case is the bare tint over black or white.
	it.each(pages)('holds 4.5:1 on the tint in the %s theme', (_, page) => {
		const tint = colour(resolveToken(tokensCss, '--glass-nav-bg', page)!);
		const ink = colour(resolveToken(tokensCss, '--glass-text-color-default', page)!);
		expect(worstContrast(ink, tint, backdrops)).toBeGreaterThanOrEqual(4.5);
	});
});

describe('NavigationBar scroll wiring', () => {
	afterEach(() => {
		setScroll(0, false);
	});

	function setScroll(y: number, fire = true) {
		Object.defineProperty(window, 'scrollY', { value: y, configurable: true, writable: true });
		if (fire) window.dispatchEvent(new Event('scroll'));
	}

	it('shows the effect once the page scrolls under an inline bar', async () => {
		const { container } = render(NavigationBarWrapper, { props: { title: 'Inbox' } });
		const bar = container.querySelector('.navigation-bar')!;
		expect(bar).not.toHaveClass('scrolled');
		setScroll(40);
		await tick();
		expect(bar).toHaveClass('scrolled');
		setScroll(0);
		await tick();
		expect(bar).not.toHaveClass('scrolled');
	});

	it('shows it on a transparent bar too, so the title stays readable', async () => {
		const { container } = render(NavigationBarWrapper, { props: { title: 'Photos', transparent: true } });
		setScroll(40);
		await tick();
		expect(container.querySelector('.navigation-bar')).toHaveClass('scrolled');
	});

	it('shows it under a large title bar as soon as the page moves', async () => {
		const { container } = render(NavigationBarWrapper, { props: { title: 'Mail', largeTitle: true } });
		setScroll(8);
		await tick();
		expect(container.querySelector('.navigation-bar')).toHaveClass('scrolled');
	});

	it('starts with the effect on when the page is already scrolled', async () => {
		setScroll(300, false);
		const { container } = render(NavigationBarWrapper, { props: { title: 'Inbox' } });
		await tick();
		expect(container.querySelector('.navigation-bar')).toHaveClass('scrolled');
	});

	it('keeps the effect on at the top when scrolled is passed', async () => {
		const { container } = render(NavigationBarWrapper, { props: { title: 'Inbox', scrolled: true } });
		setScroll(0);
		await tick();
		expect(container.querySelector('.navigation-bar')).toHaveClass('scrolled');
	});

	it('stops listening when it goes away', async () => {
		const { container, unmount } = render(NavigationBarWrapper, { props: { title: 'Inbox' } });
		const bar = container.querySelector('.navigation-bar')!;
		unmount();
		setScroll(50);
		await tick();
		expect(bar).not.toHaveClass('scrolled');
	});
});
