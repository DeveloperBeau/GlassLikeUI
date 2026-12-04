import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { adaptiveTone } from '../../src/lib/actions/adaptiveTone';

/**
 * jsdom does not paint or hit test, so the page is described to the action
 * through mocks: elementsFromPoint returns a stack, front first, and
 * getComputedStyle returns the styles each element is given here.
 */

interface FakeStyle {
	backgroundColor?: string;
	backgroundImage?: string;
	opacity?: string;
	colorScheme?: string;
}

let styles: Map<Element, FakeStyle>;
let pseudoStyles: Map<string, FakeStyle>;
let stack: (x: number, y: number) => Element[];
let frames: Array<FrameRequestCallback>;
let media: Map<string, { matches: boolean; listeners: Set<() => void> }>;
/** Listeners added for an event other than change, which nothing fires. */
let strayListeners: number;
let intersections: FakeIntersectionObserver[];
let resizes: FakeResizeObserver[];
let cleanups: Array<() => void>;
let elementsFromPoint: ReturnType<typeof vi.fn>;

class FakeIntersectionObserver {
	observed = new Set<Element>();
	disconnected = false;
	constructor(public callback: (records: Array<{ target: Element; isIntersecting: boolean }>) => void) {
		intersections.push(this);
	}
	observe(el: Element) {
		this.observed.add(el);
	}
	unobserve(el: Element) {
		this.observed.delete(el);
	}
	disconnect() {
		this.observed.clear();
		this.disconnected = true;
	}
}

class FakeResizeObserver {
	observed = new Set<Element>();
	disconnected = false;
	constructor(public callback: (records: Array<{ target: Element }>) => void) {
		resizes.push(this);
	}
	observe(el: Element) {
		this.observed.add(el);
	}
	unobserve(el: Element) {
		this.observed.delete(el);
	}
	disconnect() {
		this.observed.clear();
		this.disconnected = true;
	}
}

function styleFor(el: Element, pseudo?: string | null): CSSStyleDeclaration {
	const own = pseudo ? pseudoStyles.get(`${(el as HTMLElement).id}${pseudo}`) : styles.get(el);
	return {
		backgroundColor: own?.backgroundColor ?? 'rgba(0, 0, 0, 0)',
		backgroundImage: own?.backgroundImage ?? 'none',
		opacity: own?.opacity ?? '1',
		colorScheme: own?.colorScheme ?? 'normal'
	} as unknown as CSSStyleDeclaration;
}

function el(tag = 'div', style: FakeStyle = {}, parent: Element = document.body): HTMLElement {
	const node = document.createElement(tag);
	parent.appendChild(node);
	styles.set(node, style);
	return node;
}

function glass(fill = 'rgba(28, 28, 30, 0.3)', width = 200, height = 44): HTMLElement {
	const node = el('div', { backgroundColor: fill });
	node.id = `glass${Math.random().toString(36).slice(2)}`;
	node.getBoundingClientRect = () =>
		({ left: 0, top: 0, width, height, right: width, bottom: height, x: 0, y: 0 }) as DOMRect;
	return node;
}

function attach(node: HTMLElement, tone?: 'auto' | 'light' | 'dark' | 'theme') {
	const action = adaptiveTone(node, tone === undefined ? undefined : { tone });
	cleanups.push(() => action.destroy());
	return action;
}

function runFrames() {
	const pending = frames;
	frames = [];
	for (const callback of pending) callback(0);
}

const tone = (node: Element) => node.getAttribute('data-glass-tone');
const secondary = (node: Element) => node.getAttribute('data-glass-tone-secondary');

beforeEach(() => {
	styles = new Map();
	pseudoStyles = new Map();
	frames = [];
	media = new Map();
	strayListeners = 0;
	intersections = [];
	resizes = [];
	cleanups = [];
	stack = () => [];
	elementsFromPoint = vi.fn((x: number, y: number) => stack(x, y));
	Object.defineProperty(document, 'elementsFromPoint', { value: elementsFromPoint, configurable: true, writable: true });
	vi.stubGlobal('getComputedStyle', (node: Element, pseudo?: string | null) => styleFor(node, pseudo));
	vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
	vi.stubGlobal('cancelAnimationFrame', () => {
		frames = [];
	});
	vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
	vi.stubGlobal('ResizeObserver', FakeResizeObserver);
	vi.stubGlobal('matchMedia', (query: string) => {
		if (!media.has(query)) media.set(query, { matches: false, listeners: new Set() });
		const entry = media.get(query)!;
		return {
			get matches() {
				return entry.matches;
			},
			addEventListener: (type: string, fn: () => void) => {
				if (type === 'change') entry.listeners.add(fn);
				else strayListeners++;
			},
			removeEventListener: (type: string, fn: () => void) => {
				if (type === 'change') entry.listeners.delete(fn);
			}
		};
	});
	window.innerWidth = 1000;
	window.innerHeight = 800;
});

afterEach(() => {
	for (const cleanup of cleanups) cleanup();
	document.body.innerHTML = '';
	document.documentElement.removeAttribute('data-theme');
	document.documentElement.removeAttribute('data-glass-adaptive');
	vi.unstubAllGlobals();
	vi.useRealTimers();
	// jsdom has no elementsFromPoint of its own.
	Reflect.deleteProperty(document, 'elementsFromPoint');
});

describe('adaptiveTone: detection', () => {
	it('gives dark text over a white section, in either theme fill', () => {
		for (const fill of ['rgba(28, 28, 30, 0.3)', 'rgba(255, 255, 255, 0.22)']) {
			const section = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
			const node = glass(fill);
			stack = () => [node, section, document.body, document.documentElement];
			attach(node);
			expect(tone(node)).toBe('light');
			expect(secondary(node)).toBe('60');
		}
	});

	it('gives light text over a black section, in either theme fill', () => {
		for (const fill of ['rgba(28, 28, 30, 0.3)', 'rgba(255, 255, 255, 0.22)']) {
			const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
			const node = glass(fill);
			stack = () => [node, section];
			attach(node);
			expect(tone(node)).toBe('dark');
		}
	});

	it('samples three points across a toolbar', () => {
		const section = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = glass();
		stack = () => [node, section];
		attach(node);
		expect(elementsFromPoint.mock.calls).toEqual([
			[30, 22],
			[100, 22],
			[170, 22]
		]);
	});

	it('skips the surface, its own content, and anything in front of it', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		const label = el('span', { backgroundColor: 'rgb(255, 255, 255)' }, node);
		const overlay = el('div', { backgroundColor: 'rgb(255, 255, 255)' });
		stack = () => [overlay, label, node, section];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('reads the whole stack when the surface is not hit', () => {
		const section = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = glass();
		stack = () => [section];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('paints see-through layers over each other and the canvas', () => {
		// Black at 90% over white is near black.
		const scrim = el('div', { backgroundColor: 'rgba(0, 0, 0, 0.9)' });
		const page = el('main', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = glass('rgba(0, 0, 0, 0)');
		stack = () => [node, scrim, page];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('stops reading styles at the first opaque layer', () => {
		const page = el('main', { backgroundColor: 'rgb(255, 255, 255)' });
		const below = el('div', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		stack = () => [node, page, below];
		const spy = vi.fn(styleFor);
		vi.stubGlobal('getComputedStyle', spy);
		attach(node);
		expect(spy.mock.calls.some(([target]) => target === below)).toBe(false);
		expect(tone(node)).toBe('light');
	});

	it("multiplies a layer's colour by its opacity", () => {
		const faded = el('div', { backgroundColor: 'rgb(0, 0, 0)', opacity: '0.1' });
		const page = el('main', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = glass('rgba(0, 0, 0, 0)');
		stack = () => [node, faded, page];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('treats an unreadable opacity as 1', () => {
		const layer = el('div', { backgroundColor: 'rgb(0, 0, 0)', opacity: '' });
		const page = el('main', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = glass('rgba(0, 0, 0, 0)');
		stack = () => [node, layer, page];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it("follows the surface's own fill when it is solid, as under reduced transparency", () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass('rgb(255, 255, 255)');
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('includes a fill drawn on ::before or ::after', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass('rgba(0, 0, 0, 0)');
		pseudoStyles.set(`${node.id}::before`, { backgroundColor: 'rgb(255, 255, 255)' });
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBe('light');

		const other = glass('rgba(0, 0, 0, 0)');
		pseudoStyles.set(`${other.id}::after`, { backgroundColor: 'rgb(250, 250, 250)' });
		stack = () => [other, section];
		attach(other);
		expect(tone(other)).toBe('light');
	});

	it('shows the canvas where the page paints nothing: dark for a dark color-scheme', () => {
		const node = glass('rgba(0, 0, 0, 0)');
		styles.set(document.documentElement, { colorScheme: 'dark' });
		stack = () => [node];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('shows a light canvas by default and for light dark when the system is light', () => {
		const node = glass('rgba(0, 0, 0, 0)');
		styles.set(document.documentElement, { colorScheme: 'light dark' });
		stack = () => [node];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('shows a dark canvas for light dark when the system is dark', () => {
		media.set('(prefers-color-scheme: dark)', { matches: true, listeners: new Set() });
		const node = glass('rgba(0, 0, 0, 0)');
		styles.set(document.documentElement, { colorScheme: 'light dark' });
		stack = () => [node];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('reads the stops of a gradient background', () => {
		const hero = el('section', {
			backgroundImage: 'linear-gradient(rgb(10, 10, 40), rgb(40, 10, 60))',
			backgroundColor: 'rgb(255, 255, 255)'
		});
		const node = glass();
		stack = () => [node, hero];
		attach(node);
		expect(tone(node)).toBe('dark');
	});
});

describe('adaptiveTone: images, video and canvas', () => {
	it.each(['img', 'video', 'canvas', 'iframe', 'picture', 'object', 'embed'])('keeps the theme colours over an unmarked %s', (tag) => {
		const media = el(tag);
		const node = glass();
		stack = () => [node, media, document.body];
		attach(node);
		expect(tone(node)).toBeNull();
		expect(secondary(node)).toBeNull();
	});

	it('keeps the theme colours over a background image', () => {
		const hero = el('section', { backgroundImage: 'url("photo.jpg")', backgroundColor: 'rgb(255, 255, 255)' });
		const node = glass();
		stack = () => [node, hero];
		attach(node);
		expect(tone(node)).toBeNull();
	});

	it('keeps the theme colours over a colour it cannot read', () => {
		const odd = el('section', { backgroundColor: 'oklch(0.5 0.1 200)' });
		const node = glass();
		stack = () => [node, odd];
		attach(node);
		expect(tone(node)).toBeNull();
	});

	it('uses a hint on the media itself', () => {
		const photo = el('img');
		photo.setAttribute('data-glass-backdrop', 'dark');
		const node = glass('rgba(255, 255, 255, 0.22)');
		stack = () => [node, photo];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('uses a hint on a section that holds the media', () => {
		const section = el('section');
		section.setAttribute('data-glass-backdrop', 'light');
		const video = el('video', {}, section);
		const node = glass();
		stack = () => [node, video, section];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it("lets an author's hint override a plain colour", () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		section.setAttribute('data-glass-backdrop', 'light');
		const node = glass();
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('ignores a hint that is not light or dark', () => {
		const photo = el('img');
		photo.setAttribute('data-glass-backdrop', 'bright');
		const node = glass();
		stack = () => [node, photo];
		attach(node);
		expect(tone(node)).toBeNull();
	});

	it('uses the points it can read and skips the rest', () => {
		const photo = el('img');
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		stack = (x) => (x < 50 ? [node, photo] : [node, section]);
		attach(node);
		expect(tone(node)).toBe('dark');
	});
});

describe('adaptiveTone: when it re-checks', () => {
	function scene() {
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		const black = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		let behind: Element = white;
		stack = () => [node, behind];
		attach(node);
		return { node, white, black, setBehind: (next: Element) => (behind = next) };
	}

	it('re-checks once per frame on scroll, and only then', () => {
		const { node, black, setBehind } = scene();
		runFrames();
		expect(tone(node)).toBe('light');
		setBehind(black);
		elementsFromPoint.mockClear();
		window.dispatchEvent(new Event('scroll'));
		window.dispatchEvent(new Event('scroll'));
		document.body.dispatchEvent(new Event('scroll'));
		expect(frames).toHaveLength(1);
		expect(tone(node)).toBe('light');
		runFrames();
		expect(tone(node)).toBe('dark');
		expect(elementsFromPoint).toHaveBeenCalledTimes(3);
		// Nothing moves, so nothing is queued.
		expect(frames).toHaveLength(0);
	});

	it('re-checks on resize', () => {
		const { node, black, setBehind } = scene();
		runFrames();
		setBehind(black);
		window.dispatchEvent(new Event('resize'));
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('re-checks when the surface itself resizes', () => {
		const { node, black, setBehind } = scene();
		runFrames();
		setBehind(black);
		resizes[0]!.callback([{ target: node }, { target: document.body }]);
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('does no work for a surface off screen, and re-checks it when it returns', () => {
		const { node, black, setBehind } = scene();
		runFrames();
		const observer = intersections[0]!;
		expect(observer.observed.has(node)).toBe(true);
		observer.callback([{ target: node, isIntersecting: false }, { target: document.body, isIntersecting: true }]);
		setBehind(black);
		elementsFromPoint.mockClear();
		window.dispatchEvent(new Event('scroll'));
		resizes[0]!.callback([{ target: node }]);
		runFrames();
		expect(elementsFromPoint).not.toHaveBeenCalled();
		expect(tone(node)).toBe('light');
		observer.callback([{ target: node, isIntersecting: true }]);
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('drops a queued check when the surface goes off screen first', () => {
		const { node, black, setBehind } = scene();
		runFrames();
		setBehind(black);
		window.dispatchEvent(new Event('scroll'));
		intersections[0]!.callback([{ target: node, isIntersecting: false }]);
		runFrames();
		expect(tone(node)).toBe('light');
	});

	it('re-checks on a theme change, and again once fills have faded', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const { node, black, setBehind } = scene();
		runFrames();
		setBehind(black);
		document.documentElement.setAttribute('data-theme', 'light');
		await new Promise<void>((resolve) => queueMicrotask(resolve));
		expect(frames).toHaveLength(1);
		runFrames();
		expect(tone(node)).toBe('dark');
		vi.advanceTimersByTime(399);
		expect(frames).toHaveLength(0);
		vi.advanceTimersByTime(1);
		expect(frames).toHaveLength(1);
	});

	it.each([
		'(prefers-color-scheme: dark)',
		'(prefers-reduced-transparency: reduce)',
		'(prefers-contrast: more)',
		'(forced-colors: active)'
	])('re-checks when %s changes', (query) => {
		const { node, black, setBehind } = scene();
		runFrames();
		setBehind(black);
		for (const listener of media.get(query)!.listeners) listener();
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('holds the tone at the threshold instead of flickering', () => {
		const grey = el('section', { backgroundColor: 'rgb(117, 117, 117)' });
		const { node, black, white, setBehind } = scene();
		// The surface fill moves the backdrop, so measure with a clear one.
		styles.set(node, { backgroundColor: 'rgba(0, 0, 0, 0)' });
		runFrames();
		expect(tone(node)).toBe('light');
		setBehind(grey);
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(tone(node)).toBe('light');
		setBehind(black);
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(tone(node)).toBe('dark');
		setBehind(grey);
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(tone(node)).toBe('dark');
		setBehind(white);
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(tone(node)).toBe('light');
	});

	it('keeps its tone while the surface is outside the viewport or not laid out', () => {
		const { node, black, setBehind } = scene();
		setBehind(black);
		node.getBoundingClientRect = () => ({ left: 0, top: 2000, width: 200, height: 44 }) as DOMRect;
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(tone(node)).toBe('light');
	});

	it('does not touch a surface that has left the document', () => {
		const { node, black, setBehind } = scene();
		setBehind(black);
		node.remove();
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(tone(node)).toBe('light');
	});

	it('does not rewrite attributes that have not changed', () => {
		const { node } = scene();
		const spy = vi.spyOn(node, 'setAttribute');
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(spy).not.toHaveBeenCalled();
	});
});

describe('adaptiveTone: options and opting out', () => {
	it.each(['light', 'dark'] as const)('forces %s without measuring', (forced) => {
		const node = glass();
		attach(node, forced);
		expect(tone(node)).toBe(forced);
		expect(secondary(node)).toBeNull();
		expect(elementsFromPoint).not.toHaveBeenCalled();
		window.dispatchEvent(new Event('scroll'));
		expect(frames).toHaveLength(0);
	});

	it('writes nothing for theme', () => {
		const node = glass();
		attach(node, 'theme');
		expect(tone(node)).toBeNull();
		expect(elementsFromPoint).not.toHaveBeenCalled();
	});

	it('defaults to auto, and reads an unknown tone as auto', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBe('dark');
		const other = glass();
		stack = () => [other, section];
		attach(other, 'bogus' as never);
		expect(tone(other)).toBe('dark');
	});

	it('switches between modes on update', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		stack = () => [node, section];
		const action = attach(node, 'light');
		expect(tone(node)).toBe('light');
		action.update({ tone: 'auto' });
		expect(tone(node)).toBe('dark');
		expect(secondary(node)).toBe('60');
		action.update({ tone: 'theme' });
		expect(tone(node)).toBeNull();
		expect(secondary(node)).toBeNull();
		elementsFromPoint.mockClear();
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(elementsFromPoint).not.toHaveBeenCalled();
		action.update();
		expect(tone(node)).toBe('dark');
	});

	it('does nothing on an update that keeps the mode', () => {
		const node = glass();
		const action = attach(node, 'dark');
		node.setAttribute('data-glass-tone', 'light');
		action.update({ tone: 'dark' });
		expect(tone(node)).toBe('light');
	});

	it('cleans up on destroy, and stops listening once the last surface goes', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		stack = () => [node, section];
		const removed = vi.spyOn(window, 'removeEventListener');
		const action = adaptiveTone(node);
		const intersection = intersections[0]!;
		expect(tone(node)).toBe('dark');
		window.dispatchEvent(new Event('scroll'));
		action.destroy();
		expect(tone(node)).toBeNull();
		expect(secondary(node)).toBeNull();
		expect(intersection.observed.size).toBe(0);
		expect(removed).toHaveBeenCalledWith('scroll', expect.any(Function), { capture: true, passive: true });
		expect(frames).toHaveLength(0);
		elementsFromPoint.mockClear();
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(elementsFromPoint).not.toHaveBeenCalled();
		for (const entry of media.values()) expect(entry.listeners.size).toBe(0);
		action.destroy();
	});

	it('keeps shared listeners while another surface is still watched', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const first = glass();
		const second = glass();
		stack = (x) => [x >= 0 ? first : second, section];
		const a = adaptiveTone(first);
		attach(second);
		a.destroy();
		elementsFromPoint.mockClear();
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(elementsFromPoint).toHaveBeenCalled();
	});

	it('watches a surface once even when attached twice', () => {
		const node = glass();
		attach(node);
		attach(node);
		expect(intersections).toHaveLength(1);
		expect(intersections[0]!.observed.size).toBe(1);
	});

	it('turns off inside data-glass-adaptive="off"', async () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBe('dark');
		document.documentElement.setAttribute('data-glass-adaptive', 'off');
		await Promise.resolve();
		runFrames();
		expect(tone(node)).toBeNull();
		expect(secondary(node)).toBeNull();
	});

	it('turns off under forced colours, so system colours win', () => {
		media.set('(forced-colors: active)', { matches: true, listeners: new Set() });
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBeNull();
	});

	it('does nothing where the browser cannot hit test', () => {
		Reflect.deleteProperty(document, 'elementsFromPoint');
		const node = glass();
		expect(() => attach(node)).not.toThrow();
		expect(tone(node)).toBeNull();
		expect(intersections).toHaveLength(0);
	});

	it('does nothing without requestAnimationFrame', () => {
		vi.stubGlobal('requestAnimationFrame', undefined);
		const node = glass();
		attach(node);
		expect(tone(node)).toBeNull();
	});

	it('works without the observers or matchMedia', () => {
		vi.stubGlobal('IntersectionObserver', undefined);
		vi.stubGlobal('ResizeObserver', undefined);
		vi.stubGlobal('MutationObserver', undefined);
		vi.stubGlobal('matchMedia', undefined);
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBe('dark');
		section.remove();
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		stack = () => [node, white];
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(tone(node)).toBe('light');
	});
});

describe('adaptiveTone: details', () => {
	it('paints a translucent layer over the dark canvas', () => {
		// White at 60% over the dark canvas (18) is 160: light.
		const veil = el('div', { backgroundColor: 'rgba(255, 255, 255, 0.6)' });
		const node = glass('rgba(0, 0, 0, 0)');
		styles.set(document.documentElement, { colorScheme: 'dark' });
		stack = () => [node, veil];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it.each([
		['light', true],
		['normal', true],
		['light dark', false]
	] as const)('uses the light canvas for color-scheme %s when the system is dark: %s', (scheme, isLight) => {
		media.set('(prefers-color-scheme: dark)', { matches: true, listeners: new Set() });
		const node = glass('rgba(0, 0, 0, 0)');
		styles.set(document.documentElement, { colorScheme: scheme });
		stack = () => [node];
		attach(node);
		expect(tone(node)).toBe(isLight ? 'light' : 'dark');
	});

	it('uses the light canvas for light dark without matchMedia', () => {
		vi.stubGlobal('matchMedia', undefined);
		const node = glass('rgba(0, 0, 0, 0)');
		styles.set(document.documentElement, { colorScheme: 'light dark' });
		stack = () => [node];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('multiplies a light layer by its opacity too', () => {
		// White at 20% over black is 51: dark. Dividing would make it light.
		const faded = el('div', { backgroundColor: 'rgb(255, 255, 255)', opacity: '0.2' });
		const page = el('main', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass('rgba(0, 0, 0, 0)');
		stack = () => [node, faded, page];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('fades gradient stops by the opacity of their element', () => {
		const hero = el('section', { backgroundImage: 'linear-gradient(rgb(255, 255, 255), rgb(255, 255, 255))', opacity: '0.2' });
		const page = el('main', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass('rgba(0, 0, 0, 0)');
		stack = () => [node, hero, page];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('skips a fill layer it cannot read', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass('rgba(0, 0, 0, 0)');
		pseudoStyles.set(`${node.id}::before`, { backgroundColor: 'oklch(0.9 0 0)' });
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it.each([
		['a hint', (below: HTMLElement) => {
			const hinted = el('section');
			hinted.setAttribute('data-glass-backdrop', 'dark');
			return [hinted, below];
		}],
		['an unknown image', (below: HTMLElement) => [el('img'), below]],
		['an opaque gradient', (below: HTMLElement) => [el('section', { backgroundImage: 'linear-gradient(rgb(0, 0, 0), rgb(9, 9, 9))' }), below]]
	])('stops reading styles at %s', (_name, build) => {
		const below = el('div', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = glass();
		const layers = build(below);
		stack = () => [node, ...layers];
		const spy = vi.fn(styleFor);
		vi.stubGlobal('getComputedStyle', spy);
		attach(node);
		expect(spy.mock.calls.some(([target]) => target === below)).toBe(false);
	});

	it('reads on through a see-through layer', () => {
		const scrim = el('div', { backgroundColor: 'rgba(0, 0, 0, 0.2)' });
		const below = el('div', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = glass();
		stack = () => [node, scrim, below];
		const spy = vi.fn(styleFor);
		vi.stubGlobal('getComputedStyle', spy);
		attach(node);
		expect(spy.mock.calls.some(([target]) => target === below)).toBe(true);
	});

	it.each(['data-theme', 'class', 'style', 'data-reduced-transparency', 'data-contrast', 'data-glass-adaptive'])(
		're-checks when <html> changes %s',
		async (name) => {
			const node = glass();
			attach(node);
			document.documentElement.setAttribute(name, 'x');
			await new Promise<void>((resolve) => queueMicrotask(resolve));
			expect(frames).toHaveLength(1);
			document.documentElement.removeAttribute(name);
		}
	);

	it('re-checks when <body> changes its class', async () => {
		const node = glass();
		attach(node);
		document.body.className = 'dark';
		await new Promise<void>((resolve) => queueMicrotask(resolve));
		expect(frames).toHaveLength(1);
		document.body.className = '';
	});

	it('ignores other attributes on <html>', async () => {
		const node = glass();
		attach(node);
		document.documentElement.setAttribute('data-other', 'x');
		await new Promise<void>((resolve) => queueMicrotask(resolve));
		expect(frames).toHaveLength(0);
		document.documentElement.removeAttribute('data-other');
	});

	it('works in a document with no <body>', () => {
		const body = document.body;
		body.remove();
		try {
			const node = document.createElement('div');
			document.documentElement.appendChild(node);
			styles.set(node, { backgroundColor: 'rgba(0, 0, 0, 0)' });
			expect(() => attach(node)).not.toThrow();
			cleanups.pop()!();
			node.remove();
		} finally {
			document.documentElement.appendChild(body);
		}
	});

	it('restarts the settle timer on each theme change', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const node = glass();
		attach(node);
		const flushMutations = () => new Promise<void>((resolve) => queueMicrotask(resolve));
		document.documentElement.setAttribute('data-theme', 'light');
		await flushMutations();
		runFrames();
		vi.advanceTimersByTime(200);
		document.documentElement.setAttribute('data-theme', 'dark');
		await flushMutations();
		runFrames();
		vi.advanceTimersByTime(200);
		expect(frames).toHaveLength(0);
		vi.advanceTimersByTime(200);
		expect(frames).toHaveLength(1);
	});

	it('drops the settle timer when the last surface goes', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const node = glass();
		const action = adaptiveTone(node);
		document.documentElement.setAttribute('data-theme', 'light');
		await new Promise<void>((resolve) => queueMicrotask(resolve));
		action.destroy();
		attach(glass());
		frames = [];
		vi.advanceTimersByTime(500);
		expect(frames).toHaveLength(0);
	});

	it('only re-checks the surfaces that asked', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const a = glass();
		const b = glass();
		stack = (x) => [x >= 0 ? a : b, section];
		attach(a);
		attach(b);
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		elementsFromPoint.mockClear();
		resizes[0]!.callback([{ target: b }]);
		runFrames();
		expect(elementsFromPoint).toHaveBeenCalledTimes(3);
	});

	it('forgets a queued check for a surface that is destroyed', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const a = glass();
		const b = glass();
		stack = () => [section];
		const first = adaptiveTone(a);
		attach(b);
		window.dispatchEvent(new Event('scroll'));
		first.destroy();
		elementsFromPoint.mockClear();
		runFrames();
		expect(tone(a)).toBeNull();
		expect(elementsFromPoint).toHaveBeenCalledTimes(3);
	});

	it('measures a surface once when attached twice', () => {
		const node = glass();
		attach(node);
		attach(node);
		expect(elementsFromPoint).toHaveBeenCalledTimes(3);
	});

	it('sets up the shared observers once for many surfaces', () => {
		attach(glass());
		attach(glass());
		expect(intersections).toHaveLength(1);
		expect(resizes).toHaveLength(1);
		expect(intersections[0]!.observed.size).toBe(2);
	});

	it('listens passively, and catches scrolls in any scroller', () => {
		const added = vi.spyOn(window, 'addEventListener');
		attach(glass());
		expect(added).toHaveBeenCalledWith('scroll', expect.any(Function), { capture: true, passive: true });
		expect(added).toHaveBeenCalledWith('resize', expect.any(Function), { passive: true });
		expect(strayListeners).toBe(0);
		for (const entry of media.values()) expect(entry.listeners.size).toBe(1);
		const scroller = el('div');
		scroller.dispatchEvent(new Event('scroll'));
		expect(frames).toHaveLength(1);
	});

	it('stops listening for resize when the last surface goes', () => {
		const action = adaptiveTone(glass());
		action.destroy();
		window.dispatchEvent(new Event('resize'));
		expect(frames).toHaveLength(0);
	});

	it('reads on through a gradient with any see-through stop', () => {
		const hero = el('section', { backgroundImage: 'linear-gradient(rgb(0, 0, 0), rgba(0, 0, 0, 0.5))' });
		const below = el('div', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = glass();
		stack = () => [node, hero, below];
		const spy = vi.fn(styleFor);
		vi.stubGlobal('getComputedStyle', spy);
		attach(node);
		expect(spy.mock.calls.some(([target]) => target === below)).toBe(true);
	});

	it('disconnects every observer when the last surface goes', () => {
		const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
		const action = adaptiveTone(glass());
		action.destroy();
		expect(intersections[0]!.disconnected).toBe(true);
		expect(resizes[0]!.disconnected).toBe(true);
		expect(disconnect).toHaveBeenCalledTimes(1);
		disconnect.mockRestore();
	});
});
