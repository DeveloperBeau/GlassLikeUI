/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/svelte';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import navigationLinkSource from '../../src/lib/components/navigation/NavigationLink.svelte?raw';
import badgeSource from '../../src/lib/components/interactive/Badge.svelte?raw';
import sectionSource from '../../src/lib/components/glass/GlassSection.svelte?raw';
import listSource from '../../src/lib/components/list/List.svelte?raw';
import ToneListWrapper from '../wrappers/ToneListWrapper.svelte';
import { parseRules } from '../helpers/cssCascade';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { colour, over } from '../helpers/colourMath';
import { contrast, type Rgb } from '../helpers/contrast';

/**
 * Parts with text that sits on glass and had kept the theme colour, so it did
 * not flip with the tone of the glass, and the List card, which is opaque and
 * so must not take that tone.
 */

/** The selector list of the reset rule, as one string with no spaces. */
const resetSelector = parseRules(tokensCss)
	.filter((r) => r.declarations['--glass-fg'] === 'initial')
	.map((r) => r.selector)
	.join(', ');

describe('text on glass reads the tone', () => {
	it.each([
		['NavigationLink', navigationLinkSource, '.navigation-link', 'var(--glass-fg-secondary, var(--color-text-secondary))'],
		['NavigationLink hover', navigationLinkSource, '.navigation-link:hover', 'var(--glass-fg, var(--color-text))'],
		['Badge default', badgeSource, '.badge.variant-default', 'var(--glass-fg-secondary, var(--color-text-secondary))'],
		['GlassSection subtitle', sectionSource, '.section-subtitle', 'var(--glass-fg-secondary, var(--color-text-secondary))']
	])('%s', (_name, source, selector, value) => {
		expect(declarationsOf(componentRules(source), selector)?.color).toBe(value);
	});

	it('gives the default Badge the tone wash as its fill on toned glass', () => {
		expect(declarationsOf(componentRules(badgeSource), '.badge.variant-default')?.background).toBe(
			'var(--glass-fg-wash, var(--glass-badge-bg))'
		);
	});

	it('leans the wash away from the text, so badge text keeps at least its contrast on the glass', () => {
		const rules = parseRules(tokensCss);
		const wash = (tone: string) =>
			rules.find((r) => r.selector === `:where([data-glass-tone='${tone}'])` && r.declarations['--glass-fg-wash'])!.declarations['--glass-fg-wash']!;
		const ink = { light: [0, 0, 0], dark: [255, 255, 255] } as const;
		for (const tone of ['light', 'dark'] as const) {
			const fill = colour(wash(tone));
			for (let v = 0; v <= 255; v += 15) {
				const surface: Rgb = [v, v, v];
				expect(contrast(ink[tone] as unknown as Rgb, over(fill, surface))).toBeGreaterThanOrEqual(contrast(ink[tone] as unknown as Rgb, surface));
			}
		}
	});

	it('keeps the active NavigationLink on its own accent fill', () => {
		expect(declarationsOf(componentRules(navigationLinkSource), '.navigation-link.active')?.color).toBe(
			'var(--color-on-accent, white)'
		);
	});
});

describe('List card on toned glass', () => {
	it('is in the reset, so its opaque card does not take the tone of the glass around it', () => {
		expect(resetSelector.replace(/\s+/g, '')).toContain('.list.list-card');
		// The card is opaque: a fill of its own, not see-through glass.
		expect(declarationsOf(componentRules(listSource), '.list-card')?.background).toBe('var(--_list-bg)');
	});

	it('starts a Toggle label in the list afresh, while the plain list keeps the tone', () => {
		const selector = `:where(${resetSelector})`;
		const { container } = render(ToneListWrapper);
		const glass = container.querySelector('.glass-surface')!;
		expect(glass).toHaveAttribute('data-glass-tone', 'light');
		const card = container.querySelector('.list')!;
		const label = container.querySelector('.toggle-label, label')!;
		expect(card.matches(selector)).toBe(true);
		// The nearest surface that sets the tokens is the card, not the glass.
		expect(label.closest(`${selector}, [data-glass-tone]`)).toBe(card);
		// Text outside the list still takes the tone.
		for (const part of ['.badge', '.navigation-link']) {
			expect(container.querySelector(part)!.closest(`${selector}, [data-glass-tone]`)).toBe(glass);
		}
	});

	it('leaves a plain list, which has no fill, in the tone of the glass', () => {
		const selector = `:where(${resetSelector})`;
		const { container } = render(ToneListWrapper, { props: { listStyle: 'plain' } });
		const card = container.querySelector('.list')!;
		expect(card.matches(selector)).toBe(false);
		expect(card.closest(`${selector}, [data-glass-tone]`)).toBe(container.querySelector('.glass-surface'));
	});
});
