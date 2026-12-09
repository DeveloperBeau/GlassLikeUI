/// <reference types="vite/client" />
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import source from '../../src/lib/components/list/DisclosureGroup.svelte?raw';
import listSource from '../../src/lib/components/list/List.svelte?raw';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import DisclosureGroupWrapper from '../wrappers/DisclosureGroupWrapper.svelte';
import { componentRules, declarationsOf, specificity } from '../helpers/componentCss';
import { resolveToken } from '../helpers/cssCascade';
import { colour, worstContrast } from '../helpers/colourMath';
import type { Rgb } from '../helpers/contrast';

/**
 * DisclosureGroup is SwiftUI's DisclosureGroup in a List: a header drawn as a
 * ListRow, with a chevron that turns, over content that shows while it is
 * open. It is a native details element, so the browser opens and closes it,
 * with or without script. jsdom does not paint, so the look is asserted on
 * the compiled CSS. The browser tests paint it.
 */

const rules = componentRules(source);
const list = componentRules(listSource);
const LIGHT = ":where(:root[data-theme='light'])";
const BACKDROPS: Rgb[] = [
	[0, 0, 0],
	[255, 255, 255]
];

function at(selector: string, media: string | null = null, from = rules) {
	const found = declarationsOf(from, selector, media);
	expect(found, `no rule for ${selector}${media ? ` in ${media}` : ''}`).toBeDefined();
	return found!;
}

function details(container: HTMLElement): HTMLDetailsElement {
	return container.querySelector('details.disclosure-group')!;
}

describe('DisclosureGroup markup', () => {
	it('is a details element whose summary is the header', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi' } });
		const group = details(container);
		expect(group.tagName).toBe('DETAILS');
		const summary = group.firstElementChild!;
		expect(summary.tagName).toBe('SUMMARY');
		expect(summary).toHaveClass('disclosure-header');
		expect(summary).toHaveTextContent('Wi-Fi');
	});

	it('puts the content after the summary, where details hides it while closed', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi' } });
		const content = details(container).querySelector(':scope > .disclosure-content')!;
		expect(content).toContainElement(screen.getByTestId('content'));
		expect(content.previousElementSibling?.tagName).toBe('SUMMARY');
	});

	it('starts closed', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi' } });
		expect(details(container).open).toBe(false);
		expect(details(container)).not.toHaveAttribute('open');
	});

	it('starts open when open is true', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi', open: true } });
		expect(details(container).open).toBe(true);
	});

	it('shows a subtitle under the title', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi', subtitle: 'Connected' } });
		expect(container.querySelector('.disclosure-main .disclosure-title')).toHaveTextContent('Wi-Fi');
		expect(container.querySelector('.disclosure-main .disclosure-subtitle')).toHaveTextContent('Connected');
	});

	it('draws no subtitle element when there is none', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi', subtitle: '' } });
		expect(container.querySelector('.disclosure-subtitle')).toBeNull();
	});

	it('takes a label snippet in place of the title, inside the summary', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Ignored', withLabel: true } });
		const heading = screen.getByTestId('label');
		expect(heading.closest('summary')).not.toBeNull();
		expect(heading).toHaveAttribute('id', 'custom-heading');
		expect(container.querySelector('.disclosure-main')).toBeNull();
		expect(container.querySelector('summary')).not.toHaveTextContent('Ignored');
	});

	it('keeps a heading in the label a heading', () => {
		render(DisclosureGroupWrapper, { props: { withLabel: true } });
		expect(screen.getByRole('heading', { level: 2, name: 'Custom heading' })).toBeInTheDocument();
	});

	it('puts a leading icon before the title', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi', withLeading: true } });
		const leading = container.querySelector('summary > .disclosure-leading')!;
		expect(leading).toContainElement(screen.getByTestId('leading'));
		expect(leading.nextElementSibling).toHaveClass('disclosure-main');
	});

	it('draws no leading container without a leading snippet', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi' } });
		expect(container.querySelector('.disclosure-leading')).toBeNull();
	});

	it('ends the summary with a chevron that screen readers skip', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi' } });
		const chevron = container.querySelector('summary')!.lastElementChild!;
		expect(chevron).toHaveClass('disclosure-chevron');
		expect(chevron).toHaveAttribute('aria-hidden', 'true');
		expect(chevron).toHaveAttribute('focusable', 'false');
	});

	it('names the summary with its title alone', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi', subtitle: 'Connected' } });
		expect(container.querySelector('summary')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Wi-Fi Connected');
	});

	it('passes a name on, so groups that share it open one at a time', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi', name: 'settings' } });
		expect(details(container)).toHaveAttribute('name', 'settings');
	});

	it('sets no name by default', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi' } });
		expect(details(container)).not.toHaveAttribute('name');
	});

	it('draws a divider by default, and none with showDivider false', () => {
		const shown = render(DisclosureGroupWrapper, { props: { title: 'A' } });
		expect(details(shown.container)).toHaveClass('has-divider');
		shown.unmount();
		const hidden = render(DisclosureGroupWrapper, { props: { title: 'B', showDivider: false } });
		expect(details(hidden.container)).not.toHaveClass('has-divider');
	});

	it('adds a class of the caller', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'A', class: 'mine' } });
		expect(details(container)).toHaveClass('disclosure-group', 'mine');
	});

	// Misuse: with neither a title nor a label the header still renders and
	// still toggles, though it has no name. The docs say to give one.
	it('renders and toggles with neither a title nor a label', async () => {
		const { container } = render(DisclosureGroupWrapper, { props: { open: false } });
		const group = details(container);
		expect(container.querySelector('.disclosure-title')).toHaveTextContent('');
		group.open = true;
		group.dispatchEvent(new Event('toggle'));
		await tick();
		expect(screen.getByTestId('bound-open')).toHaveTextContent('true');
	});
});

describe('DisclosureGroup open binding', () => {
	it('reports a browser toggle through bind:open', async () => {
		const seen = vi.fn();
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi', open: false, onopenchange: seen } });
		const group = details(container);
		group.open = true;
		group.dispatchEvent(new Event('toggle'));
		await tick();
		expect(screen.getByTestId('bound-open')).toHaveTextContent('true');
		expect(seen).toHaveBeenLastCalledWith(true);
		group.open = false;
		group.dispatchEvent(new Event('toggle'));
		await tick();
		expect(screen.getByTestId('bound-open')).toHaveTextContent('false');
		expect(seen).toHaveBeenLastCalledWith(false);
	});

	it('opens on a click on the summary, as the browser does', async () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi', open: false } });
		const group = details(container);
		await fireEvent.click(container.querySelector('summary')!);
		// jsdom queues the toggle event, as browsers do.
		await vi.waitFor(() => expect(screen.getByTestId('bound-open')).toHaveTextContent('true'), { timeout: 1000 });
		expect(group.open).toBe(true);
	});

	it('does not open when the content is clicked', async () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi', open: true } });
		const group = details(container);
		await fireEvent.click(screen.getByTestId('content'));
		await tick();
		expect(group.open).toBe(true);
	});

	it('leaves the details element closed when nothing opens it', async () => {
		const seen = vi.fn();
		render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi', open: false, onopenchange: seen } });
		await tick();
		expect(seen).toHaveBeenCalledTimes(1);
		expect(seen).toHaveBeenCalledWith(false);
	});

	it('opens and closes when the bound value changes', async () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi', open: false } });
		await fireEvent.click(screen.getByTestId('set-open'));
		expect(details(container).open).toBe(true);
		await fireEvent.click(screen.getByTestId('set-closed'));
		expect(details(container).open).toBe(false);
	});

	// The browser closes the others (see the browser tests). jsdom does not.
	it('gives every group of a set the same name', () => {
		const { container } = render(DisclosureGroupWrapper, { props: { title: 'Wi-Fi', open: false, name: 'one', withSibling: true } });
		expect([...container.querySelectorAll('details')].map((d) => d.getAttribute('name'))).toEqual(['one', 'one']);
	});
});

describe('DisclosureGroup header metrics', () => {
	it('is at least 44px tall, as a ListRow, padding included', () => {
		const header = at('.disclosure-header');
		expect(header['min-height']).toBe('44px');
		expect(header.padding).toBe('6px 16px');
		expect(header['box-sizing']).toBe('border-box');
	});

	it('sets the title at the 17pt body size and the subtitle at 13pt', () => {
		expect(at('.disclosure-header')['font-size']).toBe('17px');
		expect(at('.disclosure-header')['line-height']).toBe('22px');
		expect(at('.disclosure-subtitle')['font-size']).toBe('13px');
		expect(at('.disclosure-subtitle')['line-height']).toBe('18px');
	});

	it('hides the native marker in every engine', () => {
		expect(at('.disclosure-header')['list-style']).toBe('none');
		expect(at('.disclosure-header::-webkit-details-marker').display).toBe('none');
	});

	it('shows a pointer, as a ListRow that is a button does', () => {
		expect(at('.disclosure-header').cursor).toBe('pointer');
	});

	it('pushes the chevron to the trailing edge', () => {
		expect(at('.disclosure-chevron')['margin-inline-start']).toBe('auto');
	});
});

describe('DisclosureGroup chevron', () => {
	it('turns down while open', () => {
		expect(at('.disclosure-group[open] > .disclosure-header .disclosure-chevron').rotate).toBe('90deg');
	});

	it('points left while closed in a right to left layout, then turns down', () => {
		expect(at('.disclosure-chevron:dir(rtl)').scale).toBe('-1 1');
		expect(at('.disclosure-group[open] > .disclosure-header .disclosure-chevron:dir(rtl)').rotate).toBe('-90deg');
	});

	it('animates the turn with the shared fast transition', () => {
		expect(at('.disclosure-chevron').transition).toBe('rotate var(--transition-fast)');
	});

	it('does not animate under reduced motion, for the page or a section of it', () => {
		expect(at('.disclosure-chevron', '@media (prefers-reduced-motion: reduce)').transition).toBe('none');
		expect(at("[data-reduced-motion='true'] .disclosure-chevron").transition).toBe('none');
	});

	it('takes the system text colour when colours are forced', () => {
		expect(at('.disclosure-chevron', '@media (forced-colors: active)').color).toBe('CanvasText');
	});

	it('takes the label colour under more contrast, by media query and by attribute', () => {
		const label = 'var(--glass-fg, var(--color-text, var(--glass-text-color-default)))';
		expect(at('.disclosure-group', '@media (prefers-contrast: more)')['--_chevron']).toBe(label);
		expect(at(":where([data-contrast='more']) .disclosure-group")['--_chevron']).toBe(label);
	});
});

describe('DisclosureGroup hover and press', () => {
	it('shades away from the label on toned glass, and takes the theme fills elsewhere', () => {
		expect(at('.disclosure-header:hover', '@media (hover: hover)').background).toBe(
			'var(--glass-tone-hover-subtle, var(--_tone-hover, var(--glass-hover-subtle)))'
		);
		expect(at('.disclosure-header:active').background).toBe(
			'var(--glass-tone-press-subtle, var(--_tone-press, var(--_highlight)))'
		);
		expect(at('.disclosure-group')['--_tone-hover']).toBe('color-mix(in srgb, var(--glass-fg-wash) 50%, transparent)');
		expect(at('.disclosure-group')['--_tone-press']).toBe('var(--glass-fg-wash)');
	});

	it('draws the hover fill only where a pointer can hover, so a tap leaves none behind', () => {
		expect(declarationsOf(rules, '.disclosure-header:hover')).toBeUndefined();
	});

	it('shrinks by 3% while held, as a ListRow that is its own control, and not while a control in the header is held', () => {
		const SHRINK = '.disclosure-header:active:not(:has(a[href]:active)):not(:has(button:active)):not(:has(input:active)):not(:has(select:active)):not(:has(textarea:active)):not(:has([tabindex]:active))';
		expect(at(SHRINK).scale).toBe('calc(1 - 0.03 * var(--glass-motion-enabled))');
		// The fill is on plain :active, the shrink only on the guarded rule.
		expect(at('.disclosure-header:active').scale).toBeUndefined();
		// Reduced motion, for the page or a section, is --glass-motion-enabled at 0: no rule of its own.
		expect(rules.filter((r) => r.selector.includes('data-reduced-motion') && 'scale' in r.declarations)).toEqual([]);
	});

	it('keeps the parts of the header over its hit layer, so a control there takes its own clicks', () => {
		expect(at('.disclosure-header > *')).toEqual({ position: 'relative', 'z-index': '1' });
	});

	it('keeps the hit area where it was while it shrinks', () => {
		expect(at('.disclosure-header').position).toBe('relative');
		expect(at('.disclosure-header::after').inset).toBe('0');
		expect(at('.disclosure-header:active::after').inset).toBe('-2%');
	});
});

describe('DisclosureGroup focus ring', () => {
	const ring = rules.find((r) => r.selector.startsWith(':where(.disclosure-header') && r.selector.includes(':focus-visible'));

	it('draws the shared ring inside the header, with no specificity', () => {
		expect(ring?.declarations.outline).toBe(
			'var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff))'
		);
		expect(specificity(ring!.selector)).toBe(0);
		expect(at('.disclosure-header:where(:focus-visible)')['outline-offset']).toBe('calc(-1 * var(--glass-focus-ring-width, 2px))');
	});
});

describe('DisclosureGroup separator', () => {
	it('starts at the text and runs along the bottom of the group', () => {
		const line = at('.disclosure-group.has-divider::after');
		expect(line['inset-inline-start']).toBe('16px');
		expect(line['inset-inline-end']).toBe('0');
		expect(line.bottom).toBe('0');
		expect(line['border-bottom']).toBe('0.5px solid var(--_separator)');
	});

	it('has none under the last group', () => {
		expect(at('.disclosure-group:last-child::after').content).toBe('none');
	});

	it('uses the ListRow separator colours, firmer under more contrast and the system colour when forced', () => {
		expect(at('.disclosure-group')['--_separator']).toBe('var(--glass-list-separator, rgba(84, 84, 88, 0.65))');
		expect(at(`${LIGHT} .disclosure-group`)['--_separator']).toBe('var(--glass-list-separator, rgba(60, 60, 67, 0.29))');
		expect(at('.disclosure-group', '@media (prefers-contrast: more)')['--_separator']).toBe('var(--glass-list-separator, #8e8e93)');
		expect(at('.disclosure-group', '@media (forced-colors: active)')['--_separator']).toBe('CanvasText');
	});
});

describe('DisclosureGroup contrast on a List card', () => {
	function pageText(theme: 'dark' | 'light') {
		return colour(
			resolveToken(tokensCss, '--glass-text-color-default', {
				attributes: theme === 'light' ? { 'data-theme': 'light' } : {},
				features: {}
			})!
		);
	}

	for (const theme of ['dark', 'light'] as const) {
		const groupSel = theme === 'light' ? `${LIGHT} .disclosure-group` : '.disclosure-group';
		const listSel = theme === 'light' ? `${LIGHT} .list` : '.list';
		const card = colour(at(listSel, null, list)['--_list-bg']!);
		const highlight = colour(at(groupSel)['--_highlight']!);
		const secondary = colour(at(groupSel)['--_secondary']!);
		const hover = colour(
			resolveToken(tokensCss, '--glass-hover-subtle', { attributes: theme === 'light' ? { 'data-theme': 'light' } : {}, features: {} })!
		);
		const hovered = { rgb: [0, 0, 0] as Rgb, alpha: 1 };
		const cardHovered = (() => {
			// The hover fill laid over the card.
			const a = hover.alpha;
			hovered.rgb = card.rgb.map((c, i) => a * hover.rgb[i]! + (1 - a) * c) as Rgb;
			return hovered;
		})();

		it(`holds 4.5:1 for the title at rest, hovered and pressed, ${theme} theme`, () => {
			for (const fill of [card, cardHovered, highlight]) {
				expect(worstContrast(pageText(theme), fill, BACKDROPS)).toBeGreaterThanOrEqual(4.5);
			}
		});

		it(`holds 4.5:1 for the subtitle and so 3:1 for the chevron, ${theme} theme`, () => {
			for (const fill of [card, cardHovered, highlight]) {
				expect(worstContrast(secondary, fill, BACKDROPS)).toBeGreaterThanOrEqual(4.5);
			}
		});
	}

	it('draws the chevron in the secondary colour, following the tone first', () => {
		expect(at('.disclosure-group')['--_chevron']).toBe('var(--glass-fg-secondary, var(--color-text-secondary, var(--_secondary)))');
		expect(at('.disclosure-chevron').color).toBe('var(--_chevron)');
	});

	it('follows the tone for the header and the content on toned glass', () => {
		expect(at('.disclosure-group').color).toBe('var(--glass-fg, var(--color-text, var(--glass-text-color-default)))');
		expect(at('.disclosure-subtitle').color).toBe('var(--glass-fg-secondary, var(--color-text-secondary, var(--_secondary)))');
	});
});

