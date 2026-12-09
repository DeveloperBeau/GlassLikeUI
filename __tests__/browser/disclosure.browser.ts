/// <reference types="@vitest/browser-playwright" />
import { describe, it, expect, afterEach } from 'vitest';
import { mount, unmount, flushSync, tick } from 'svelte';
import { commands, server, userEvent } from 'vitest/browser';
import DisclosureHarness from './DisclosureHarness.svelte';

/**
 * DisclosureGroup in a real browser: a native details element that the
 * mouse and the keyboard open and close, that the accessibility tree reports
 * as expanded or collapsed, and whose header holds 4.5:1 for text and 3:1 for
 * the chevron at rest, under the pointer and while held, on a List card in
 * both themes and on toned glass over pages that do and do not suit the
 * theme. The painted colour is worked out from the computed fills under the
 * text, since Firefox and WebKit in Playwright do not paint backdrop-filter.
 */

let app: ReturnType<typeof mount> | null = null;

async function render(props: Record<string, unknown>, theme: 'dark' | 'light' = 'dark') {
	document.documentElement.setAttribute('data-theme', theme);
	const target = document.createElement('div');
	document.body.append(target);
	app = mount(DisclosureHarness, { target, props: props as never });
	flushSync();
	await tick();
}

afterEach(async () => {
	await commands.mouse([['up'], ['move', -1, -1]]);
	if (app) unmount(app);
	app = null;
	document.body.innerHTML = '';
	for (const attribute of ['data-theme', 'data-reduced-motion', 'data-contrast']) document.documentElement.removeAttribute(attribute);
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check: () => boolean, timeout = 3000): Promise<void> {
	const end = performance.now() + timeout;
	while (!check() && performance.now() < end) await wait(30);
}

async function settled(): Promise<void> {
	await wait(50);
	await Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
	await wait(250);
}

const group = (which: string) => document.querySelector<HTMLDetailsElement>(`details.${which}`)!;
const header = (which: string) => group(which).querySelector<HTMLElement>(':scope > summary')!;

function centre(element: Element): [number, number] {
	const box = element.getBoundingClientRect();
	return [box.left + box.width / 2, box.top + box.height / 2];
}

/** Whether an element takes up room on the page, as content a closed details hides does not. */
function shown(element: Element): boolean {
	const box = element.getBoundingClientRect();
	// A closed details hides its content with display: none in older engines
	// and content-visibility: hidden in newer ones. checkVisibility sees both.
	return element.checkVisibility() && box.width > 0 && box.height > 0;
}

describe('DisclosureGroup open and close', () => {
	it('opens and closes on a real mouse click on the header, and the binding follows', async () => {
		let bound: boolean | undefined;
		await render({ scene: 'card', onfirst: (open: boolean) => (bound = open) });
		const content = group('first').querySelector('.disclosure-content')!;
		expect(group('first').open).toBe(false);
		expect(shown(content)).toBe(false);
		const [x, y] = centre(header('first'));
		await commands.mouse([['move', x, y], ['down'], ['up']]);
		await until(() => bound === true);
		expect(group('first').open).toBe(true);
		expect(bound).toBe(true);
		expect(shown(content)).toBe(true);
		await commands.mouse([['down'], ['up']]);
		await until(() => bound === false);
		expect(group('first').open).toBe(false);
		expect(shown(content)).toBe(false);
	});

	it('does not close on a click in its content', async () => {
		await render({ scene: 'card' });
		const [x, y] = centre(group('second').querySelector('.second-content')!);
		await commands.mouse([['move', x, y], ['down'], ['up']]);
		await wait(100);
		expect(group('second').open).toBe(true);
	});

	it('opens and closes with Enter and with Space, and Tab reaches the header', async () => {
		let bound: boolean | undefined;
		await render({ scene: 'card', onfirst: (open: boolean) => (bound = open) });
		// Safari's default Tab skips links and buttons but not a summary.
		header('first').focus();
		expect(document.activeElement).toBe(header('first'));
		await userEvent.keyboard('{Enter}');
		await until(() => bound === true);
		expect(group('first').open).toBe(true);
		await userEvent.keyboard('{Enter}');
		await until(() => bound === false);
		expect(group('first').open).toBe(false);
		await userEvent.keyboard(' ');
		await until(() => bound === true);
		expect(group('first').open).toBe(true);
		await userEvent.keyboard(' ');
		await until(() => bound === false);
		expect(group('first').open).toBe(false);
		await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
		await userEvent.keyboard('{Tab}');
		expect(document.activeElement).toBe(header('first'));
	});

	it('draws the shared focus ring inside the header on keyboard focus', async () => {
		await render({ scene: 'card' });
		header('first').focus();
		await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
		await userEvent.keyboard('{Tab}');
		const style = getComputedStyle(header('first'));
		expect(header('first').matches(':focus-visible')).toBe(true);
		expect(style.outlineStyle).toBe('solid');
		expect(style.outlineWidth).toBe('2px');
		expect(style.outlineOffset).toBe('-2px');
		expect(style.boxShadow).toContain('inset');
	});

	it('opens one at a time when the groups share a name', async () => {
		let bound: boolean | undefined;
		await render({ scene: 'card', name: 'releases', onfirst: (open: boolean) => (bound = open) });
		// The second starts open. The browser closes any but one on insertion.
		const [x, y] = centre(header('first'));
		await commands.mouse([['move', x, y], ['down'], ['up']]);
		await until(() => bound === true);
		await until(() => !group('second').open && !group('third').open);
		expect(group('first').open).toBe(true);
		expect(group('second').open).toBe(false);
		expect(group('third').open).toBe(false);
	});

	it('is at least 44px tall, and 52px with a subtitle', async () => {
		await render({ scene: 'card' });
		expect(header('first').getBoundingClientRect().height).toBeGreaterThanOrEqual(52);
		expect(header('second').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
		expect(header('third').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
	});

	it('lets a page open a group from the hash of a link to the heading before it', async () => {
		await render({ scene: 'card' });
		const heading = document.getElementById('version-0')!;
		expect(heading.nextElementSibling).toBe(group('third'));
		(heading.nextElementSibling as HTMLDetailsElement).open = true;
		await wait(50);
		expect(group('third').open).toBe(true);
		expect(shown(group('third').querySelector('.third-content')!)).toBe(true);
		// The hidden heading sits in the flow, just above the header, so a scroll to it shows the header.
		const gap = header('third').getBoundingClientRect().top - heading.getBoundingClientRect().bottom;
		expect(Math.abs(gap)).toBeLessThanOrEqual(1);
	});

	it('keeps every bound value in step when groups share a name and the user opens one', async () => {
		let bound: boolean[] = [];
		await render({ scene: 'card', name: 'releases', onall: (open: boolean[]) => (bound = open) });
		// The second starts open.
		await until(() => bound.join() === 'false,true,false');
		expect(bound).toEqual([false, true, false]);
		const [x, y] = centre(header('first'));
		await commands.mouse([['move', x, y], ['down'], ['up']]);
		await until(() => bound.join() === 'true,false,false');
		expect(bound).toEqual([true, false, false]);
		expect([group('first').open, group('second').open, group('third').open]).toEqual([true, false, false]);
	});

	it('closes the others, and reports it, when the page opens one through its binding', async () => {
		let bound: boolean[] = [];
		await render({ scene: 'card', name: 'releases', onall: (open: boolean[]) => (bound = open) });
		await until(() => bound.join() === 'false,true,false');
		document.querySelector<HTMLButtonElement>('.open-third')!.click();
		await until(() => bound.join() === 'false,false,true');
		expect(bound).toEqual([false, false, true]);
		expect([group('first').open, group('second').open, group('third').open]).toEqual([false, false, true]);
	});
});

describe('DisclosureGroup accessibility tree', () => {
	it.runIf(server.browser === 'chromium')('is a disclosure control named by its header that reports expanded or collapsed', async () => {
		await render({ scene: 'card' });
		const tree = await commands.chromiumAxTree();
		const triangles = tree.filter((node) => node.role === 'DisclosureTriangle' && !node.ignored);
		expect(triangles.map((node) => node.name)).toEqual(['Version 2 May', 'Version 1', 'Version 0']);
		expect(triangles.map((node) => node.expanded)).toEqual([false, true, false]);
		// The chevron is not read, and the hidden heading before the group is a heading.
		expect(tree.some((node) => node.role === 'heading' && node.name === 'Version 0' && !node.ignored)).toBe(true);
		expect(tree.filter((node) => !node.ignored && /chevron/i.test(node.name))).toEqual([]);
	});

	it('exposes each header with its state in every engine', async () => {
		await render({ scene: 'card' });
		const snapshot = await commands.ariaSnapshot('.list');
		console.log(`ARIA ${server.browser}\n${snapshot}`);
		expect(snapshot).toContain('Version 2');
		expect(snapshot).toContain('heading "Version 0" [level=2]');
		// Closed content is not in the tree. Open content is.
		expect(snapshot).not.toContain('Release notes');
		expect(snapshot).toContain('Older notes');
		header('first').click();
		await until(() => group('first').open);
		await wait(50);
		expect(await commands.ariaSnapshot('.list')).toContain('Release notes');
	});
});

type Rgba = [number, number, number, number];

function channels(colour: string): Rgba {
	const parts = colour.match(/[\d.]+/g)!.map(Number);
	if (colour.startsWith('color(')) return [parts[0]! * 255, parts[1]! * 255, parts[2]! * 255, parts[3] ?? 1];
	return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1];
}

function luminance([r, g, b]: number[]): number {
	const lin = (v: number) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
}

function contrast(a: number[], b: number[]): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi! + 0.05) / (lo! + 0.05);
}

/** The colour painted under a point: every fill in the stack, from the white canvas up. */
function paintedAt(x: number, y: number): number[] {
	const layers: Rgba[] = [];
	for (const element of document.elementsFromPoint(x, y)) {
		const style = getComputedStyle(element);
		const [r, g, b, a] = channels(style.backgroundColor);
		const alpha = a * Number.parseFloat(style.opacity);
		if (alpha > 0) layers.push([r, g, b, alpha]);
		if (alpha >= 1) break;
	}
	let base = [255, 255, 255];
	for (const [r, g, b, a] of layers.reverse()) base = [r * a + base[0]! * (1 - a), g * a + base[1]! * (1 - a), b * a + base[2]! * (1 - a)];
	return base;
}

/** The contrast of an element's colour, laid over what is painted under it, against that. */
function labelContrast(element: Element, under: number[]): number {
	const [r, g, b, a] = channels(getComputedStyle(element).color);
	return contrast([r * a + under[0]! * (1 - a), g * a + under[1]! * (1 - a), b * a + under[2]! * (1 - a)], under);
}

interface Part {
	selector: string;
	floor: number;
}

const PARTS: Part[] = [
	{ selector: '.first .disclosure-title', floor: 4.5 },
	// Open content sits on the same card or glass, under no fill of the header.
	{ selector: '.second .second-content', floor: 4.5 },
	{ selector: '.first .disclosure-subtitle', floor: 4.5 },
	{ selector: '.first .disclosure-chevron', floor: 3 }
];

/** The contrast of each part against the fills painted under its centre. Text and the chevron paint no fill of their own. */
function partContrasts(): number[] {
	return PARTS.map((part) => {
		const element = document.querySelector(part.selector)!;
		return labelContrast(element, paintedAt(...centre(element)));
	});
}

async function statesOf(label: string): Promise<void> {
	const [x, y] = centre(header('first'));
	await commands.mouse([['move', -1, -1]]);
	await settled();
	const rest = partContrasts();
	await commands.mouse([['move', x, y]]);
	await settled();
	const hover = partContrasts();
	await commands.mouse([['down']]);
	await settled();
	const pressed = partContrasts();
	await commands.mouse([['up'], ['move', -1, -1]]);
	for (const [i, part] of PARTS.entries()) {
		console.log(
			`DISCLOSURE ${server.browser} | ${label} | ${part.selector} | rest ${rest[i]!.toFixed(2)} hover ${hover[i]!.toFixed(2)} pressed ${pressed[i]!.toFixed(2)}`
		);
		expect.soft(rest[i], `${part.selector} at rest`).toBeGreaterThanOrEqual(part.floor);
		expect.soft(hover[i], `${part.selector} hovered`).toBeGreaterThanOrEqual(part.floor);
		expect.soft(pressed[i], `${part.selector} pressed`).toBeGreaterThanOrEqual(part.floor);
	}
}

describe.each(['dark', 'light'] as const)('DisclosureGroup contrast on a List card, %s theme', (theme) => {
	it('holds 4.5:1 for the text and 3:1 for the chevron at rest, hovered and pressed', async () => {
		await render({ scene: 'card', pageColour: theme === 'dark' ? '#000000' : '#f2f2f7' }, theme);
		await statesOf(`card ${theme}`);
	});

	it('holds them under more contrast, where the chevron takes the label colour', async () => {
		document.documentElement.setAttribute('data-contrast', 'more');
		await render({ scene: 'card', pageColour: theme === 'dark' ? '#000000' : '#f2f2f7' }, theme);
		const chevron = getComputedStyle(document.querySelector('.first .disclosure-chevron')!).color;
		expect(chevron).toBe(getComputedStyle(header('first')).color);
		await statesOf(`card ${theme} more contrast`);
	});
});

/** Pages that suit each theme, pages that do not, and a mid grey. */
const GLASS_PAGES: ['dark' | 'light', string][] = [
	['dark', '#000000'],
	['dark', '#ffffff'],
	['dark', '#808080'],
	['light', '#ffffff'],
	['light', '#000000'],
	['light', '#808080']
];

describe.each(GLASS_PAGES)('DisclosureGroup on toned glass, %s theme over %s', (theme, pageColour) => {
	it('follows the tone, and holds 4.5:1 for the text and 3:1 for the chevron at rest, hovered and pressed', async () => {
		await render({ scene: 'glass', pageColour }, theme);
		await until(() => !!document.querySelector('.list-glass')?.hasAttribute('data-glass-tone'), 15000);
		const tone = document.querySelector('.list-glass')!.getAttribute('data-glass-tone');
		expect(tone, 'the glass was never toned').not.toBeNull();
		const fg = channels(getComputedStyle(header('first')).color);
		// The tone's own label colour, pure black or white, not the theme's.
		expect(fg.slice(0, 3)).toEqual(tone === 'light' ? [0, 0, 0] : [255, 255, 255]);
		await statesOf(`glass ${theme} ${pageColour} tone ${tone}`);
	});
});

describe('DisclosureGroup motion', () => {
	it('turns the chevron down when open, with a transition', async () => {
		await render({ scene: 'card' });
		const chevron = document.querySelector<SVGElement>('.second .disclosure-chevron')!;
		expect(getComputedStyle(chevron).rotate).toBe('90deg');
		expect(getComputedStyle(document.querySelector('.first .disclosure-chevron')!).rotate).toBe('none');
		expect(Number.parseFloat(getComputedStyle(chevron).transitionDuration)).toBeGreaterThan(0);
	});

	it('shrinks a held header by 3%, keeping the hit area', async () => {
		await render({ scene: 'card' });
		const [x, y] = centre(header('first'));
		await commands.mouse([['move', x, y], ['down']]);
		await settled();
		expect(getComputedStyle(header('first')).scale).toBe('0.97');
		await commands.mouse([['up']]);
	});

	it.each([
		['the page', (page: HTMLElement) => void page.ownerDocument.documentElement.setAttribute('data-reduced-motion', 'true')],
		['a section', (page: HTMLElement) => void page.setAttribute('data-reduced-motion', 'true')]
	])('does not turn or shrink under reduced motion set for %s', async (_where, mark) => {
		await render({ scene: 'card' });
		mark(document.querySelector<HTMLElement>('.disclosure-page')!);
		await tick();
		const chevron = document.querySelector('.first .disclosure-chevron')!;
		expect(getComputedStyle(chevron).transitionProperty === 'none' || Number.parseFloat(getComputedStyle(chevron).transitionDuration) === 0).toBe(true);
		const [x, y] = centre(header('first'));
		await commands.mouse([['move', x, y], ['down']]);
		await settled();
		expect(['none', '1']).toContain(getComputedStyle(header('first')).scale);
		await commands.mouse([['up']]);
		await until(() => group('first').open);
		expect(group('first').getAnimations({ subtree: true })).toEqual([]);
	});
});

describe('DisclosureGroup with a control in its header', () => {
	it('does not shrink or toggle while the control is held and clicked, and the control gets the click', async () => {
		let clicks = 0;
		await render({ scene: 'card', withControl: true, oncontrol: () => void clicks++ });
		const control = document.querySelector<HTMLButtonElement>('.header-control')!;
		const [x, y] = centre(control);
		await commands.mouse([['move', x, y], ['down']]);
		await settled();
		expect(control.matches(':active')).toBe(true);
		expect(['none', '1']).toContain(getComputedStyle(header('fourth')).scale);
		await commands.mouse([['up']]);
		await wait(100);
		expect(clicks).toBe(1);
		expect(group('fourth').open).toBe(false);
		// Held anywhere else, the header shrinks as before.
		const [hx, hy] = centre(header('fourth').querySelector('span')!);
		await commands.mouse([['move', hx, hy], ['down']]);
		await settled();
		expect(getComputedStyle(header('fourth')).scale).toBe('0.97');
		await commands.mouse([['up']]);
	});
});

describe('DisclosureGroup right to left', () => {
	it('puts the chevron on the left, pointing left, and turns it down when open', async () => {
		await render({ scene: 'card', dir: 'rtl' });
		const chevron = document.querySelector('.first .disclosure-chevron')!;
		const title = document.querySelector('.first .disclosure-title')!;
		expect(chevron.getBoundingClientRect().right).toBeLessThan(title.getBoundingClientRect().left);
		expect(getComputedStyle(chevron).scale).toBe('-1 1');
		expect(getComputedStyle(document.querySelector('.second .disclosure-chevron')!).rotate).toBe('-90deg');
	});
});
