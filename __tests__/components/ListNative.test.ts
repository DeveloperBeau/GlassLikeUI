/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/svelte';
import listSource from '../../src/lib/components/list/List.svelte?raw';
import listRowSource from '../../src/lib/components/list/ListRow.svelte?raw';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import ListWrapper from '../wrappers/ListWrapper.svelte';
import { componentRules, declarationsOf, unscoped } from '../helpers/componentCss';
import { resolveToken } from '../helpers/cssCascade';
import { colour, worstContrast } from '../helpers/colourMath';
import type { Rgb } from '../helpers/contrast';

/**
 * List and ListRow as iOS 26 draws them. Rows sit on an opaque grouped card
 * (secondarySystemGroupedBackground), not on Liquid Glass, because the HIG
 * keeps glass out of the content layer. jsdom does not paint, so the layout
 * and colours are asserted on the compiled CSS.
 */

const list = componentRules(listSource);
const row = componentRules(listRowSource);

const LIGHT = ":where(:root[data-theme='light'])";
const BACKDROPS: Rgb[] = [
	[0, 0, 0],
	[255, 255, 255]
];

function at(rules: typeof list, selector: string, media: string | null = null) {
	const found = declarationsOf(rules, selector, media);
	expect(found, `no rule for ${selector}${media ? ` in ${media}` : ''}`).toBeDefined();
	return found!;
}

/** The text colour a theme uses where the page sets no --color-text. */
function pageText(theme: 'dark' | 'light') {
	const value = resolveToken(tokensCss, '--glass-text-color-default', {
		attributes: theme === 'light' ? { 'data-theme': 'light' } : {},
		features: {}
	});
	return colour(value!);
}

describe('List styles', () => {
	it('renders grouped and insetGrouped differently', () => {
		const grouped = at(list, '.list-grouped');
		const insetGrouped = at(list, '.list-insetGrouped');
		expect(grouped).not.toEqual(insetGrouped);
	});

	it('runs a grouped list edge to edge with square corners', () => {
		const grouped = at(list, '.list-grouped');
		expect(grouped['border-radius']).toBe('0');
		expect(grouped['margin-inline']).toBe('0');
	});

	it('insets an insetGrouped list from both edges with a large radius', () => {
		const insetGrouped = at(list, '.list-insetGrouped');
		expect(insetGrouped['margin-inline']).toBe('var(--glass-list-inset, 16px)');
		expect(insetGrouped['border-radius']).toBe('var(--glass-list-radius, 26px)');
	});

	// REGRESSION: inset kept width: 100% under a 24px margin, so the page grew
	// 48px wider than the viewport.
	it.each(['.list-inset', '.list-insetGrouped'])('lets %s shrink to fit its margins', (selector) => {
		const style = at(list, selector);
		expect(style['margin-inline']).toBe('var(--glass-list-inset, 16px)');
		expect(style.width).toBe('auto');
	});

	it('gives an inset list a smaller radius than an insetGrouped one', () => {
		expect(at(list, '.list-inset')['border-radius']).toBe('var(--glass-radius-sm)');
	});

	it('leaves a plain list without a card', () => {
		expect(at(list, '.list-plain').background).toBe('transparent');
	});
});

describe('List surface', () => {
	it.each(['inset', 'grouped', 'insetGrouped'] as const)('draws %s on a card, not on glass', (style) => {
		const { container } = render(ListWrapper, { props: { style } });
		const root = container.querySelector('.list')!;
		expect(root).toHaveClass('list-card');
		expect(container.querySelector('.glass, .glass-content')).toBeNull();
	});

	it('keeps a plain list off the card', () => {
		const { container } = render(ListWrapper, { props: { style: 'plain' } });
		expect(container.querySelector('.list')).not.toHaveClass('list-card');
	});

	it('fills the card with the opaque grouped background in both themes', () => {
		expect(at(list, '.list-card').background).toBe('var(--_list-bg)');
		expect(at(list, '.list')['--_list-bg']).toBe('var(--glass-list-background, #1c1c1e)');
		expect(at(list, `${LIGHT} .list`)['--_list-bg']).toBe('var(--glass-list-background, #ffffff)');
	});

	it('clips the rows to the card corners', () => {
		expect(at(list, '.list-card').overflow).toBe('hidden');
	});

	it('never blurs what is behind a list', () => {
		for (const r of list) {
			expect(r.declarations['backdrop-filter'], unscoped(r.selector)).toBeUndefined();
		}
	});

	it('outlines the card when the system forces its colours', () => {
		expect(at(list, '.list-card', '@media (forced-colors: active)').border).toBe('1px solid CanvasText');
	});
});

describe('ListRow metrics', () => {
	it('keeps rows at the 44pt minimum with a compact inset', () => {
		const content = at(row, '.list-row .row-content');
		expect(content['min-height']).toBe('44px');
		expect(content.padding).toBe('6px 16px');
		// REGRESSION: content-box added the padding on top, for 56px rows.
		expect(content['box-sizing']).toBe('border-box');
	});

	it('sets the title in the 17pt body size', () => {
		const title = at(row, '.row-title');
		expect(title['font-size']).toBe('17px');
		expect(title['line-height']).toBe('22px');
	});

	// 22 + 18 + 6 + 6 = 52, the height of an iOS subtitle cell.
	it('sets the subtitle in the 13pt footnote size with no extra gap', () => {
		const subtitle = at(row, '.row-subtitle');
		expect(subtitle['font-size']).toBe('13px');
		expect(subtitle['line-height']).toBe('18px');
		expect(subtitle['margin-top']).toBeUndefined();
	});

	it('aligns text to the reading start, so RTL rows read from the right', () => {
		expect(at(row, '.list-row')['text-align']).toBe('start');
	});
});

describe('ListRow separators', () => {
	it('no longer draws an edge to edge border on the row', () => {
		for (const r of row.filter((r) => /^\.list-row[.:\w-]*$/.test(unscoped(r.selector)))) {
			expect(r.declarations['border-bottom'], unscoped(r.selector)).toBeUndefined();
		}
	});

	it('starts the separator at the text, after any leading icon', () => {
		const line = at(row, '.list-row.has-divider .row-main::after');
		expect(line.content).toBe("''");
		expect(line.position).toBe('absolute');
		expect(line['inset-inline-start']).toBe('0');
		expect(line['border-bottom']).toBe('0.5px solid var(--_separator)');
	});

	it('runs the separator on to the trailing edge of the row', () => {
		const line = at(row, '.list-row.has-divider .row-main::after');
		// Far past the row, then clipped by the row's content, which fills the
		// row: the trailing accessory varies in width.
		expect(line['inset-inline-end']).toBe('-100vw');
		expect(at(row, '.list-row .row-content').overflow).toBe('hidden');
	});

	it('lays the separator along the bottom of the row', () => {
		const line = at(row, '.list-row.has-divider .row-main::after');
		expect(line.bottom).toBe('-6px');
		const main = at(row, '.list-row .row-main');
		expect(main.position).toBe('relative');
		expect(main['align-self']).toBe('stretch');
		expect(main['justify-content']).toBe('center');
	});

	it('hides the separator under the last row, swipeable or not', () => {
		const selectors = row.filter((r) => r.declarations.content === 'none').map((r) => unscoped(r.selector));
		expect(selectors).toContain('.list-row:last-child:not(.swipe-content > .list-row) .row-main::after');
		expect(selectors).toContain('.swipe-row:last-child .list-row .row-main::after');
	});

	it('uses the iOS separator colours in both themes', () => {
		expect(at(row, '.list-row')['--_separator']).toBe('var(--glass-list-separator, rgba(84, 84, 88, 0.65))');
		expect(at(row, `${LIGHT} .list-row`)['--_separator']).toBe(
			'var(--glass-list-separator, rgba(60, 60, 67, 0.29))'
		);
	});

	it('draws the separator in the system text colour when colours are forced', () => {
		expect(at(row, '.list-row', '@media (forced-colors: active)')['--_separator']).toBe('CanvasText');
	});

	it('darkens the separator when more contrast is asked for', () => {
		expect(at(row, '.list-row', '@media (prefers-contrast: more)')['--_separator']).toBeDefined();
		expect(at(row, ":where([data-contrast='more']) .list-row")['--_separator']).toBeDefined();
	});
});

describe('ListRow highlight', () => {
	it('fills a pressed row with the iOS cell highlight', () => {
		expect(at(row, '.list-row.interactive:active').background).toBe('var(--glass-tone-press-subtle, var(--_tone-press, var(--_highlight)))');
		expect(at(row, '.list-row')['--_highlight']).toBe('var(--glass-list-row-highlight, #3a3a3c)');
		expect(at(row, `${LIGHT} .list-row`)['--_highlight']).toBe('var(--glass-list-row-highlight, #d1d1d6)');
	});
});

describe('ListRow text contrast (4.5:1)', () => {
	const themes = [
		{ theme: 'dark' as const, rowSel: '.list-row', listSel: '.list' },
		{ theme: 'light' as const, rowSel: `${LIGHT} .list-row`, listSel: `${LIGHT} .list` }
	];

	for (const { theme, rowSel, listSel } of themes) {
		const card = colour(at(list, listSel)['--_list-bg']!);
		const highlight = colour(at(row, rowSel)['--_highlight']!);
		const secondary = colour(at(row, rowSel)['--_secondary']!);

		it(`reads the title on the ${theme} card and when pressed`, () => {
			expect(at(row, '.row-title').color).toBe('var(--glass-fg, var(--color-text, var(--glass-text-color-default)))');
			for (const fill of [card, highlight]) {
				expect(worstContrast(pageText(theme), fill, BACKDROPS)).toBeGreaterThanOrEqual(4.5);
			}
		});

		it(`reads the subtitle on the ${theme} card and when pressed`, () => {
			expect(at(row, '.row-subtitle').color).toBe('var(--glass-fg-secondary, var(--color-text-secondary, var(--_secondary)))');
			for (const fill of [card, highlight]) {
				expect(worstContrast(secondary, fill, BACKDROPS)).toBeGreaterThanOrEqual(4.5);
			}
		});
	}
});

describe('ListRow swipe strip at rest', () => {
	const RTL = ".swipe-row[data-swipe-direction='rtl']";
	// REGRESSION: the strip sat behind a see-through row and showed at rest.
	it('clips a trailing strip to the distance revealed on its own edge', () => {
		expect(at(row, ".swipe-actions[data-swipe-edge='trailing']")['clip-path']).toBe(
			'inset(0 0 0 calc(100% - var(--swipe-reveal-trailing, 0px)))'
		);
	});

	it('clips a leading strip to the distance revealed on its own edge', () => {
		expect(at(row, ".swipe-actions[data-swipe-edge='leading']")['clip-path']).toBe(
			'inset(0 calc(100% - var(--swipe-reveal-leading, 0px)) 0 0)'
		);
	});

	// Keyed on the direction the gesture read, so a page that sets CSS
	// direction (and no dir) gets clips that match the gesture.
	it('mirrors both clips when the gesture reads RTL', () => {
		expect(at(row, `${RTL} .swipe-actions[data-swipe-edge='leading']`)['clip-path']).toBe(
			'inset(0 0 0 calc(100% - var(--swipe-reveal-leading, 0px)))'
		);
		expect(at(row, `${RTL} .swipe-actions[data-swipe-edge='trailing']`)['clip-path']).toBe(
			'inset(0 calc(100% - var(--swipe-reveal-trailing, 0px)) 0 0)'
		);
		expect(row.some((r) => r.selector.includes("[dir='rtl']"))).toBe(false);
	});

	it('pins each strip to its edge in reading order, so RTL swaps them', () => {
		expect(at(row, ".swipe-actions[data-swipe-edge='leading']")['inset-inline-start']).toBe('0');
		expect(at(row, ".swipe-actions[data-swipe-edge='trailing']")['inset-inline-end']).toBe('0');
	});

	it('animates the clip with the slide', () => {
		const settled = row.find((r) => r.declarations.transition?.includes('min-width'));
		expect(settled!.declarations.transition).toContain('clip-path var(--transition-fast)');
	});
});

describe('ListRow swipe action capsules (iOS 26)', () => {
	const capsule = () => at(row, ':where(.swipe-actions > *)');

	it('insets the actions from the row with a gap between them', () => {
		const strip = at(row, '.swipe-actions');
		expect(strip.gap).toBe('8px');
		expect(strip.padding).toBe('6px 8px');
		// The padding is inside the measured width, so the row opens just far enough.
		expect(strip['box-sizing']).toBe('border-box');
	});

	it('draws each action as a capsule', () => {
		expect(capsule()['border-radius']).toBe('var(--glass-radius-full)');
		expect(capsule().border).toBe('0');
		expect(capsule()['min-width']).toBe('52px');
	});

	it('keeps the capsule rule at zero specificity, so caller styles win', () => {
		const parts = row.map((r) => r.selector).filter((x) => /swipe-actions[^,]*> \*/.test(x));
		expect(parts.length).toBeGreaterThan(0);
		for (const p of parts) expect(p.startsWith(':where(')).toBe(true);
	});

	it('outlines each capsule when colours are forced', () => {
		expect(at(row, ':where(.swipe-actions > *)', '@media (forced-colors: active)').border).toBe(
			'1px solid ButtonText'
		);
	});

	it('gives the default capsule a label that holds 4.5:1', () => {
		const fill = colour(capsule().background!);
		const ink = colour(capsule().color!);
		expect(worstContrast(ink, fill, BACKDROPS)).toBeGreaterThanOrEqual(4.5);
	});
});

describe('ListRow swipe drag', () => {
	it('does not select the row text while a mouse drags it', () => {
		const content = at(row, '.swipe-content');
		expect(content['user-select']).toBe('none');
		expect(content['-webkit-user-select']).toBe('none');
	});
});

describe('ListRow swipe background', () => {
	// REGRESSION: a page that sets --color-bg (as many do, to the page colour)
	// painted it over the card on every swipeable row.
	it('slides on the card colour inside a List, ahead of the page --color-bg', () => {
		expect(at(row, '.swipe-content').background).toBe('var(--_row-bg, var(--color-bg, transparent))');
		expect(at(list, '.list-card')['--_row-bg']).toBe('var(--_list-bg)');
	});

	it('falls back to the page --color-bg in a plain list', () => {
		expect(at(list, '.list-plain')['--_row-bg']).toBe('initial');
	});

	it('resolves to the card, not the page, with --color-bg set on the page', () => {
		const { container } = render(ListWrapper, { props: { style: 'insetGrouped' } });
		const card = container.querySelector<HTMLElement>('.list')!;
		document.documentElement.style.setProperty('--color-bg', '#f2f2f7');
		try {
			// Work the swipe row's background out the way the browser does: the
			// card's --_row-bg wins over the page colour.
			const background = at(row, '.swipe-content').background!;
			const tokens: Record<string, string> = {
				'--color-bg': document.documentElement.style.getPropertyValue('--color-bg'),
				'--_row-bg': at(list, '.list-card')['--_row-bg']!,
				'--_list-bg': at(list, `${LIGHT} .list`)['--_list-bg']!
			};
			expect(card).toHaveClass('list-card');
			expect(colour(background, tokens).rgb).toEqual([255, 255, 255]);
		} finally {
			document.documentElement.style.removeProperty('--color-bg');
		}
	});
});
