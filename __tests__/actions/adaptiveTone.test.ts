import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { adaptiveTone, refreshAdaptiveTone } from '../../src/lib/actions/adaptiveTone';
import { contrast as referenceContrast } from '../helpers/contrast';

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
	position?: string;
	/** The --color-accent custom property. */
	accent?: string;
	/** The --glass-active-bg custom property. */
	selection?: string;
	backdropFilter?: string;
	webkitBackdropFilter?: string;
	/** A pseudo-element's content: none draws no box. */
	content?: string;
	display?: string;
	visibility?: string;
	zIndex?: string;
	/** The --color-danger custom property. */
	danger?: string;
	/** The capsule under labels on this surface, for each tone (the Alert's buttons). */
	labelFillLight?: string;
	labelFillDark?: string;
	/** The danger text strength the surface gives each tone. */
	dangerStrengthLight?: string;
	dangerStrengthDark?: string;
	/** The --_glass-tone-keep-red custom property: veil the glass so danger text stays red. */
	keepsRed?: string | undefined;
	/** The --_glass-tone-plain-danger custom property: measure danger text on the glass itself. */
	plainDanger?: string | undefined;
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
		colorScheme: own?.colorScheme ?? 'normal',
		position: own?.position ?? 'static',
		backdropFilter: own?.backdropFilter ?? '',
		content: own?.content ?? (pseudo ? '""' : 'normal'),
		display: own?.display ?? 'block',
		zIndex: own?.zIndex ?? 'auto',
		visibility: own?.visibility ?? 'visible',
		getPropertyValue: (name: string) =>
			({
				'--color-accent': own?.accent,
				'--glass-active-bg': own?.selection,
				'--color-danger': own?.danger,
				'--_glass-tone-label-fill-light': own?.labelFillLight,
				'--_glass-tone-label-fill-dark': own?.labelFillDark,
				'--_glass-tone-danger-strength-light': own?.dangerStrengthLight,
				'--_glass-tone-danger-strength-dark': own?.dangerStrengthDark,
				'--_glass-tone-keep-red': own?.keepsRed,
				'--_glass-tone-plain-danger': own?.plainDanger,
				'-webkit-backdrop-filter': own?.webkitBackdropFilter
			})[name] ?? ''
	} as unknown as CSSStyleDeclaration;
}

function el(tag = 'div', style: FakeStyle = {}, parent: Element = document.body): HTMLElement {
	const node = document.createElement(tag);
	parent.appendChild(node);
	styles.set(node, style);
	return node;
}

/** A floating glass surface, as a toolbar is: fixed, so scrolling moves the page under it. */
function glass(fill = 'rgba(28, 28, 30, 0.3)', width = 200, height = 44): HTMLElement {
	const node = el('div', { backgroundColor: fill, position: 'fixed' });
	node.id = `glass${Math.random().toString(36).slice(2)}`;
	node.getBoundingClientRect = () =>
		({ left: 0, top: 0, width, height, right: width, bottom: height, x: 0, y: 0 }) as DOMRect;
	return node;
}

function attach(node: HTMLElement, tone?: 'auto' | 'light' | 'dark' | 'theme') {
	const action = adaptiveTone(node, tone === undefined ? undefined : { tone });
	cleanups.push(() => action.destroy());
	// The frame that marks the surface ready, so tests start with none queued.
	runFrames();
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
		for (const [fill, step] of [
			['rgba(28, 28, 30, 0.3)', '80'],
			['rgba(255, 255, 255, 0.22)', '60']
		] as const) {
			const section = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
			const node = glass(fill);
			stack = () => [node, section, document.body, document.documentElement];
			attach(node);
			expect(tone(node)).toBe('light');
			expect(secondary(node)).toBe(step);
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

	it('leaves out a ::before fill faded to nothing, as the navigation bar edge is at rest', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass('rgba(0, 0, 0, 0)');
		pseudoStyles.set(`${node.id}::before`, { backgroundColor: 'rgb(255, 255, 255)', opacity: '0' });
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('fades a pseudo-element fill by its opacity', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		// White at 0.2 over black is a dark grey: light text.
		const node = glass('rgba(0, 0, 0, 0)');
		pseudoStyles.set(`${node.id}::after`, { backgroundColor: 'rgb(255, 255, 255)', opacity: '0.2' });
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBe('dark');

		// At full strength the same layer is white: dark text.
		const full = glass('rgba(0, 0, 0, 0)');
		pseudoStyles.set(`${full.id}::after`, { backgroundColor: 'rgb(255, 255, 255)', opacity: '1' });
		stack = () => [full, section];
		attach(full);
		expect(tone(full)).toBe('light');
	});

	it('leaves out a pseudo-element with content none, which draws no box', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass('rgba(0, 0, 0, 0)');
		pseudoStyles.set(`${node.id}::before`, { backgroundColor: 'rgb(255, 255, 255)', content: 'none' });
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('keeps the fill of the surface itself whatever its content reads', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass('rgb(255, 255, 255)');
		styles.set(node, { backgroundColor: 'rgb(255, 255, 255)', position: 'fixed', content: 'none' });
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('reads the page a modal made inert, which hit testing skips, under the modal layers', () => {
		const page = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		page.setAttribute('inert', '');
		const row = el('div', { backgroundColor: 'rgb(255, 255, 255)' }, page);
		const box = { left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400, x: 0, y: 0 } as DOMRect;
		page.getBoundingClientRect = () => box;
		// The row covers only the right half of the page.
		row.getBoundingClientRect = () => ({ ...box, left: 200, width: 200 }) as DOMRect;
		const scrim = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)' });
		const node = glass('rgba(0, 0, 0, 0)');
		// Hit testing finds the glass, the clear scrim and the body: not the page.
		stack = () => [node, scrim, document.body];
		attach(node);
		// The glass is 200 wide from x 0: its points are over the black page.
		expect(tone(node)).toBe('dark');
		const right = glass('rgba(0, 0, 0, 0)', 150);
		right.getBoundingClientRect = () => ({ left: 220, top: 0, width: 150, height: 44, right: 370, bottom: 44, x: 220, y: 0 }) as DOMRect;
		stack = () => [right, scrim, document.body];
		attach(right);
		// Over the white row, in front of the page.
		expect(tone(right)).toBe('light');
	});

	it('walks each inert part once, and leaves a stack with nothing inert as it is', () => {
		const outer = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		outer.setAttribute('inert', '');
		const inner = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)' }, outer);
		inner.setAttribute('inert', '');
		const box = { left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400, x: 0, y: 0 } as DOMRect;
		outer.getBoundingClientRect = () => box;
		inner.getBoundingClientRect = () => box;
		const spy = vi.spyOn(inner, 'getBoundingClientRect');
		const node = glass('rgba(0, 0, 0, 0)');
		stack = () => [node];
		attach(node);
		expect(tone(node)).toBe('light');
		// Three sample points, one walk each through the outer part only.
		expect(spy).toHaveBeenCalledTimes(3);
	});

	describe('the inert walk', () => {
		const PAGE = { left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400, x: 0, y: 0 } as DOMRect;
		/**
		 * The secondary step of a clear glass 200 by 44 at the origin over a
		 * white inert page with one black row at `row`. The page goes again
		 * after, so the next call reads its own row alone.
		 */
		function overRow(row: Partial<DOMRect>): string | null {
			const page = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => PAGE;
			const strip = el('div', { backgroundColor: 'rgb(0, 0, 0)' }, page);
			strip.getBoundingClientRect = () => ({ ...PAGE, ...row }) as DOMRect;
			const node = glass('rgba(0, 0, 0, 0)');
			stack = () => [node];
			attach(node);
			const step = secondary(node);
			page.remove();
			return step;
		}

		// The middle sample point is at (100, 22). Black under it makes secondary
		// text step up from 60; white alone leaves it at 60.
		it('counts a point on the left and top edges of a box as inside it', () => {
			expect(overRow({ left: 100, right: 101 })).not.toBe('60');
			expect(overRow({ left: 100, right: 101, top: 22, bottom: 23 })).not.toBe('60');
		});

		it('counts a point on the right and bottom edges as outside it', () => {
			expect(overRow({ left: 99, right: 100 })).toBe('60');
			expect(overRow({ left: 100, right: 101, top: 21, bottom: 22 })).toBe('60');
			// A box wholly below or above the point.
			expect(overRow({ left: 100, right: 101, top: 30, bottom: 40 })).toBe('60');
			expect(overRow({ left: 100, right: 101, top: 5, bottom: 15 })).toBe('60');
			// And the control: the whole page white.
			expect(overRow({ left: 0, right: 0 })).toBe('60');
		});

		it('puts the inert page under the modal layers and above the body', () => {
			// The body is opaque white. The inert page, black, is read in front of it.
			styles.set(document.body, { backgroundColor: 'rgb(255, 255, 255)' });
			const page = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => PAGE;
			const node = glass('rgba(0, 0, 0, 0)');
			stack = () => [node, document.body];
			attach(node);
			expect(tone(node)).toBe('dark');
			// The body alone was hit, at the top of the stack: the page still goes before it.
			const other = glass('rgba(0, 0, 0, 0)');
			stack = () => [document.body];
			attach(other);
			expect(tone(other)).toBe('dark');
		});

		it('puts the inert page above the root element where the body was not hit', () => {
			styles.set(document.documentElement, { backgroundColor: 'rgb(255, 255, 255)' });
			const page = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => PAGE;
			const node = glass('rgba(0, 0, 0, 0)');
			stack = () => [node, document.documentElement];
			attach(node);
			expect(tone(node)).toBe('dark');
		});

		it('reads an inert element hit testing found as well only once', () => {
			styles.set(document.body, { backgroundColor: 'rgb(255, 255, 255)' });
			// Half black over white is a mid grey, where black text holds. Twice
			// over, it would be dark enough to want white.
			const page = el('section', { backgroundColor: 'rgba(0, 0, 0, 0.5)' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => PAGE;
			const node = glass('rgba(0, 0, 0, 0)');
			stack = () => [node, page, document.body];
			attach(node);
			expect(tone(node)).toBe('light');
		});

		it('looks for inert parts once a frame, however many surfaces it measures', () => {
			const page = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => PAGE;
			const surfaces = [glass('rgba(0, 0, 0, 0)'), glass('rgba(0, 0, 0, 0)'), glass('rgba(0, 0, 0, 0)')];
			stack = () => [document.body];
			for (const node of surfaces) attach(node);
			const lookups = vi.spyOn(document, 'querySelectorAll');
			refreshAdaptiveTone();
			runFrames();
			expect(lookups.mock.calls.filter(([selector]) => selector === '[inert]')).toHaveLength(1);
			for (const node of surfaces) expect(tone(node)).toBe('dark');
		});

		it('does not walk an inert part that the surface does not lie over', () => {
			const page = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => ({ ...PAGE, left: 500, right: 900 }) as DOMRect;
			const child = el('div', {}, page);
			const reads = vi.spyOn(child, 'getBoundingClientRect');
			const node = glass('rgba(0, 0, 0, 0)');
			stack = () => [node];
			attach(node);
			expect(reads).not.toHaveBeenCalled();
		});

		it('looks through a display: contents wrapper, which has no box', () => {
			const page = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => PAGE;
			const wrapper = el('div', { display: 'contents' }, page);
			wrapper.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 }) as DOMRect;
			const row = el('div', { backgroundColor: 'rgb(0, 0, 0)' }, wrapper);
			row.getBoundingClientRect = () => PAGE;
			const node = glass('rgba(0, 0, 0, 0)');
			stack = () => [node];
			attach(node);
			expect(tone(node)).toBe('dark');
		});

		it('leaves out an inert layer painted above the surface, and orders the rest by layer', () => {
			// The surface sits on layer 10. An inert banner on layer 20 is over it,
			// not behind it. An inert panel on layer 5 is in front of the page.
			const host = el('div', { position: 'fixed', zIndex: '10' });
			const page = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => PAGE;
			const panel = el('div', { backgroundColor: 'rgb(0, 0, 0)', position: 'absolute', zIndex: '5' }, page);
			panel.getBoundingClientRect = () => PAGE;
			const banner = el('div', { backgroundColor: 'rgb(255, 255, 255)', position: 'fixed', zIndex: '20' }, page);
			banner.getBoundingClientRect = () => PAGE;
			const node = glass('rgba(0, 0, 0, 0)');
			host.appendChild(node);
			stack = () => [node];
			attach(node);
			// The black panel is read, not the white banner above the glass.
			expect(tone(node)).toBe('dark');
		});

		it.each([
			['far to the right', { left: 500, right: 900 }],
			['touching its left edge', { left: -400, right: 0 }],
			['touching its right edge', { left: 200, right: 600 }],
			['touching its top edge', { top: -400, bottom: 0 }],
			['touching its bottom edge', { top: 44, bottom: 444 }]
		])('does not walk an inert part %s, which the surface does not lie over', (_where, edges) => {
			const page = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
			page.setAttribute('inert', '');
			const reads = vi.fn(() => ({ ...PAGE, ...edges }) as DOMRect);
			page.getBoundingClientRect = reads;
			// The glass is 200 by 44 at the origin.
			const node = glass('rgba(0, 0, 0, 0)');
			stack = () => [node];
			attach(node);
			// Its box is read once, to find it, and the walk never starts.
			expect(reads).toHaveBeenCalledTimes(1);
		});

		it('does not look inside an empty box that is not display: contents', () => {
			const page = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => PAGE;
			const empty = el('div', {}, page);
			empty.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 }) as DOMRect;
			// A child spilling out of its empty parent: not looked for, as documented.
			const spill = el('div', { backgroundColor: 'rgb(0, 0, 0)' }, empty);
			spill.getBoundingClientRect = () => PAGE;
			const node = glass('rgba(0, 0, 0, 0)');
			stack = () => [node];
			attach(node);
			expect(tone(node)).toBe('light');
		});

		it('ignores the z-index of an element that is not positioned, as CSS does', () => {
			const host = el('div', { position: 'fixed', zIndex: '10' });
			const page = el('section', { backgroundColor: 'rgb(0, 0, 0)', zIndex: '50' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => PAGE;
			const node = glass('rgba(0, 0, 0, 0)');
			host.appendChild(node);
			stack = () => [node];
			attach(node);
			// Static, so on layer 0 under the surface's layer 10: read.
			expect(tone(node)).toBe('dark');
		});

		it.each([':popover-open', ':modal'])('puts a surface in the top layer (%s) above every inert layer', (selector) => {
			const host = el('div', { position: 'fixed', zIndex: '10' });
			host.matches = ((query: string) => query === selector) as typeof host.matches;
			const page = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => PAGE;
			const banner = el('div', { backgroundColor: 'rgb(0, 0, 0)', position: 'fixed', zIndex: '2000' }, page);
			banner.getBoundingClientRect = () => PAGE;
			const node = glass('rgba(0, 0, 0, 0)');
			host.appendChild(node);
			stack = () => [node];
			attach(node);
			// The banner, on layer 2000, is still under the top layer: read.
			expect(tone(node)).toBe('dark');
		});

		it('reads a higher inert layer before a lower one, whatever the document order', () => {
			const page = el('section', { backgroundColor: 'rgb(128, 128, 128)' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => PAGE;
			// Earlier in the document but on a higher layer: it paints on top.
			const high = el('div', { backgroundColor: 'rgb(0, 0, 0)', position: 'absolute', zIndex: '50' }, page);
			high.getBoundingClientRect = () => PAGE;
			const low = el('div', { backgroundColor: 'rgb(255, 255, 255)', position: 'absolute', zIndex: '5' }, page);
			low.getBoundingClientRect = () => PAGE;
			// The glass sits on layer 100, above both.
			const host = el('div', { position: 'fixed', zIndex: '100' });
			const node = glass('rgba(0, 0, 0, 0)');
			host.appendChild(node);
			stack = () => [node];
			attach(node);
			expect(tone(node)).toBe('dark');
		});

		it('reads the later of two siblings on one layer first, as it paints over the earlier', () => {
			const page = el('section', { backgroundColor: 'rgb(128, 128, 128)' });
			page.setAttribute('inert', '');
			page.getBoundingClientRect = () => PAGE;
			const earlier = el('div', { backgroundColor: 'rgb(0, 0, 0)' }, page);
			earlier.getBoundingClientRect = () => PAGE;
			const later = el('div', { backgroundColor: 'rgb(255, 255, 255)' }, page);
			later.getBoundingClientRect = () => PAGE;
			const node = glass('rgba(0, 0, 0, 0)');
			stack = () => [node];
			attach(node);
			expect(tone(node)).toBe('light');
		});

		it('copes with the root element itself being inert', () => {
			document.documentElement.setAttribute('inert', '');
			try {
				const node = glass('rgba(0, 0, 0, 0)');
				stack = () => [node];
				expect(() => attach(node)).not.toThrow();
			} finally {
				document.documentElement.removeAttribute('inert');
			}
		});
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
		styles.set(node, { backgroundColor: 'rgba(0, 0, 0, 0)', position: 'fixed' });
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
		runFrames();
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
			styles.set(node, { backgroundColor: 'rgba(0, 0, 0, 0)', position: 'fixed' });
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
		const hero = el('section', { backgroundImage: 'radial-gradient(rgb(0, 0, 0), rgba(0, 0, 0, 0.5))' });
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

describe('adaptiveTone: floating surfaces and stale backdrops', () => {
	/** A glass surface that is not fixed, inside the given parent. */
	function inlineGlass(parent: Element = document.body): HTMLElement {
		const node = el('div', { backgroundColor: 'rgba(28, 28, 30, 0.3)' }, parent);
		node.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 44 }) as DOMRect;
		return node;
	}

	function swap() {
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		const black = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		let behind: Element = white;
		stack = () => [behind];
		return { black, white, setBehind: (next: Element) => (behind = next) };
	}

	it('re-checks a surface in the page flow on resize, not on scroll', () => {
		const { black, setBehind } = swap();
		const node = inlineGlass();
		attach(node);
		expect(tone(node)).toBe('light');
		setBehind(black);
		window.dispatchEvent(new Event('scroll'));
		expect(frames).toHaveLength(0);
		window.dispatchEvent(new Event('resize'));
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it.each(['fixed', 'sticky'])('re-checks on scroll inside a %s element', (position) => {
		const { black, setBehind } = swap();
		const bar = el('header', { position });
		const node = inlineGlass(bar);
		attach(node);
		setBehind(black);
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('learns that a surface became fixed when it resizes', () => {
		const { black, setBehind } = swap();
		const node = inlineGlass();
		attach(node);
		styles.set(node, { backgroundColor: 'rgba(28, 28, 30, 0.3)', position: 'fixed' });
		resizes[0]!.callback([{ target: node }]);
		runFrames();
		setBehind(black);
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('ignores a resize record for a surface it does not watch', () => {
		const node = inlineGlass();
		attach(node);
		resizes[0]!.callback([{ target: document.createElement('div') }]);
		expect(frames).toHaveLength(0);
	});

	it('tones a surface in the page flow when it scrolls into view after load', () => {
		const black = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = el('div', { backgroundColor: 'rgba(28, 28, 30, 0.3)' });
		let top = 1600;
		node.getBoundingClientRect = () => ({ left: 0, top, width: 300, height: 120 }) as DOMRect;
		stack = () => [node, black];
		attach(node);
		// Below the fold at load: nothing to sample, so no tone yet.
		expect(tone(node)).toBeNull();
		intersections[0]!.callback([{ target: node, isIntersecting: false }]);
		runFrames();
		expect(tone(node)).toBeNull();
		// Scrolled into view: the observer reports it and the next frame tones it.
		top = 300;
		intersections[0]!.callback([{ target: node, isIntersecting: true }]);
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('watches the page size, and re-checks surfaces on screen once it settles', () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const { black, setBehind } = swap();
		const node = inlineGlass();
		const away = inlineGlass();
		attach(node);
		attach(away);
		expect(resizes[0]!.observed.has(document.documentElement)).toBe(true);
		intersections[0]!.callback([{ target: away, isIntersecting: false }]);
		runFrames();
		setBehind(black);
		// Content loads above the surface in bursts and moves what is under it.
		resizes[0]!.callback([{ target: document.documentElement }]);
		vi.advanceTimersByTime(60);
		resizes[0]!.callback([{ target: document.documentElement }]);
		vi.advanceTimersByTime(99);
		// Still changing: nothing is queued yet.
		expect(frames).toHaveLength(0);
		vi.advanceTimersByTime(1);
		expect(frames).toHaveLength(1);
		runFrames();
		expect(tone(node)).toBe('dark');
		// The surface off screen is left for the observer to bring back.
		expect(tone(away)).toBe('light');
		// With every surface off screen, a page resize queues no work at all.
		intersections[0]!.callback([{ target: node, isIntersecting: false }]);
		runFrames();
		resizes[0]!.callback([{ target: document.documentElement }]);
		vi.advanceTimersByTime(100);
		expect(frames).toHaveLength(0);
	});

	it('drops a pending page resize check when the last surface goes', () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const { black, setBehind } = swap();
		const node = inlineGlass();
		const action = attach(node);
		setBehind(black);
		resizes[0]!.callback([{ target: document.documentElement }]);
		action.destroy();
		// A surface mounted before the old check would have fired is measured
		// once on mount, and not again by the dropped check.
		attach(inlineGlass());
		runFrames();
		vi.advanceTimersByTime(100);
		expect(frames).toHaveLength(0);
	});

	it('checks floating surfaces on screen every 500ms, for backdrops that change by themselves', () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
		Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
		const { black, setBehind } = swap();
		const floating = glass();
		const inline = inlineGlass();
		stack = () => [black];
		attach(floating);
		attach(inline);
		setBehind(black);
		elementsFromPoint.mockClear();
		vi.advanceTimersByTime(499);
		expect(frames).toHaveLength(0);
		vi.advanceTimersByTime(1);
		runFrames();
		// Three points, on the floating surface only.
		expect(elementsFromPoint).toHaveBeenCalledTimes(3);
		// Off screen: no work.
		intersections[0]!.callback([{ target: floating, isIntersecting: false }]);
		runFrames();
		vi.advanceTimersByTime(500);
		expect(frames).toHaveLength(0);
		Reflect.deleteProperty(document, 'visibilityState');
	});

	it('stops polling when the last floating surface goes, though others stay', () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
		Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
		const floating = adaptiveTone(glass());
		attach(inlineGlass());
		runFrames();
		expect(vi.getTimerCount()).toBe(1);
		floating.destroy();
		expect(vi.getTimerCount()).toBe(0);
		Reflect.deleteProperty(document, 'visibilityState');
	});

	it('does not poll while the page is hidden, nor after the last surface goes', () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
		Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
		const action = adaptiveTone(glass());
		runFrames();
		vi.advanceTimersByTime(1000);
		expect(frames).toHaveLength(0);
		Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
		action.destroy();
		vi.advanceTimersByTime(1000);
		expect(frames).toHaveLength(0);
		Reflect.deleteProperty(document, 'visibilityState');
	});

	it.each(['transitionend', 'animationend', 'animationiteration'])(
		're-checks every surface when a %s fires on the page',
		(type) => {
			const { black, setBehind } = swap();
			const node = inlineGlass();
			attach(node);
			setBehind(black);
			black.dispatchEvent(new Event(type, { bubbles: false }));
			runFrames();
			expect(tone(node)).toBe('dark');
		}
	);

	it('ignores a transition on glass itself, such as its own text fading', () => {
		const node = inlineGlass();
		const label = el('span', {}, node);
		attach(node);
		label.dispatchEvent(new Event('transitionend'));
		node.dispatchEvent(new Event('transitionend'));
		expect(frames).toHaveLength(0);
		window.dispatchEvent(new Event('transitionend'));
		expect(frames).toHaveLength(0);
	});

	it.each(['popstate', 'hashchange'])('re-checks every surface on %s', (type) => {
		const { black, setBehind } = swap();
		const node = inlineGlass();
		attach(node);
		setBehind(black);
		window.dispatchEvent(new Event(type));
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('re-checks every surface when the page calls refreshAdaptiveTone', () => {
		const { black, setBehind } = swap();
		const node = inlineGlass();
		attach(node);
		setBehind(black);
		refreshAdaptiveTone();
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('does nothing on refresh with no glass', () => {
		expect(() => refreshAdaptiveTone()).not.toThrow();
		expect(frames).toHaveLength(0);
	});

	it('stops listening for the change events when the last surface goes', () => {
		const action = adaptiveTone(inlineGlass());
		runFrames();
		action.destroy();
		document.body.dispatchEvent(new Event('animationend'));
		window.dispatchEvent(new Event('popstate'));
		window.dispatchEvent(new Event('hashchange'));
		expect(frames).toHaveLength(0);
	});

	it('measures again on the next frame after switching to auto', () => {
		const { black, setBehind } = swap();
		const node = inlineGlass();
		const action = attach(node, 'light');
		setBehind(black);
		action.update({ tone: 'auto' });
		expect(tone(node)).toBe('dark');
		// A framework clearing the forced tone from the markup after this runs.
		node.removeAttribute('data-glass-tone');
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('does not queue a check when switching away from auto', () => {
		const node = inlineGlass();
		const action = attach(node);
		action.update({ tone: 'dark' });
		// Only the frame that marks it ready again: no check.
		expect(frames.map((f) => f.name)).toEqual(['ready']);
	});
});

describe('adaptiveTone: first paint', () => {
	it('marks the surface ready a frame after its first tone, so only later flips fade', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		stack = () => [node, section];
		const action = adaptiveTone(node);
		expect(tone(node)).toBe('dark');
		expect(node.hasAttribute('data-glass-tone-ready')).toBe(false);
		runFrames();
		expect(node.hasAttribute('data-glass-tone-ready')).toBe(true);
		action.destroy();
		expect(node.hasAttribute('data-glass-tone-ready')).toBe(false);
	});

	it('does not mark a surface that was destroyed before the frame', () => {
		attach(glass());
		const node = glass();
		const action = adaptiveTone(node);
		action.destroy();
		runFrames();
		expect(node.hasAttribute('data-glass-tone-ready')).toBe(false);
	});

	it('writes the ready mark empty, as a plain flag', () => {
		const node = glass();
		attach(node);
		expect(node.getAttribute('data-glass-tone-ready')).toBe('');
	});

	it.each(['light', 'dark', 'theme'] as const)('marks a %s surface ready too, so its transitions run', (forced) => {
		const node = glass();
		const action = attach(node, forced);
		expect(node.hasAttribute('data-glass-tone-ready')).toBe(true);
		action.update({ tone: 'auto' });
		expect(node.hasAttribute('data-glass-tone-ready')).toBe(true);
	});

	it('marks the surface ready at once without requestAnimationFrame', () => {
		vi.stubGlobal('requestAnimationFrame', undefined);
		const node = glass();
		attach(node, 'dark');
		expect(node.hasAttribute('data-glass-tone-ready')).toBe(true);
	});
});

describe('adaptiveTone: a fill fading on the surface itself', () => {
	function transition(target: Element, type: string, propertyName: string) {
		const event = new Event(type);
		Object.defineProperty(event, 'propertyName', { value: propertyName });
		target.dispatchEvent(event);
	}

	/** A navigation bar: its scroll edge fill on ::before, hidden at rest, over black. */
	function bar() {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass('rgba(0, 0, 0, 0)');
		const edge: FakeStyle = { backgroundColor: 'rgb(255, 255, 255)', opacity: '0' };
		pseudoStyles.set(`${node.id}::before`, edge);
		stack = () => [node, section];
		attach(node);
		return { node, edge };
	}

	it('measures every frame while the fill fades, so the text follows it', () => {
		const { node, edge } = bar();
		expect(tone(node)).toBe('dark');
		transition(node, 'transitionrun', 'opacity');
		edge.opacity = '0.2';
		runFrames();
		expect(tone(node)).toBe('dark');
		edge.opacity = '0.9';
		runFrames();
		expect(tone(node)).toBe('light');
		// Still fading: the next frame is queued.
		expect(frames).toHaveLength(1);
	});

	it('stops once the fade ends, after one last check', () => {
		const { node, edge } = bar();
		transition(node, 'transitionrun', 'opacity');
		runFrames();
		edge.opacity = '1';
		transition(node, 'transitionend', 'opacity');
		runFrames();
		expect(tone(node)).toBe('light');
		expect(frames).toHaveLength(0);
	});

	it('keeps following until every fading property on the surface has ended', () => {
		const { node } = bar();
		transition(node, 'transitionrun', 'background-color');
		transition(node, 'transitionrun', 'opacity');
		runFrames();
		// The background ends first, at 0.25s; the opacity runs on to 1s.
		transition(node, 'transitionend', 'background-color');
		runFrames();
		expect(frames).toHaveLength(1);
		transition(node, 'transitionend', 'opacity');
		runFrames();
		expect(frames).toHaveLength(0);
	});

	it('counts a property on ::before apart from the same one on the surface', () => {
		const { node } = bar();
		const onBefore = new Event('transitionrun');
		Object.defineProperty(onBefore, 'propertyName', { value: 'opacity' });
		Object.defineProperty(onBefore, 'pseudoElement', { value: '::before' });
		node.dispatchEvent(onBefore);
		transition(node, 'transitionrun', 'opacity');
		runFrames();
		transition(node, 'transitionend', 'opacity');
		runFrames();
		// The ::before fade still runs.
		expect(frames).toHaveLength(1);
	});

	it('counts the same property on ::before and ::after apart', () => {
		const { node } = bar();
		for (const pseudo of ['::before', '::after']) {
			const run = new Event('transitionrun');
			Object.defineProperty(run, 'propertyName', { value: 'opacity' });
			Object.defineProperty(run, 'pseudoElement', { value: pseudo });
			node.dispatchEvent(run);
		}
		runFrames();
		const end = new Event('transitionend');
		Object.defineProperty(end, 'propertyName', { value: 'opacity' });
		Object.defineProperty(end, 'pseudoElement', { value: '::before' });
		node.dispatchEvent(end);
		runFrames();
		// The ::after fade still runs.
		expect(frames).toHaveLength(1);
	});

	it('checks once at the end of a fade whose start it never heard', () => {
		const { node, edge } = bar();
		edge.opacity = '1';
		expect(() => transition(node, 'transitionend', 'opacity')).not.toThrow();
		expect(frames).toHaveLength(1);
		runFrames();
		expect(tone(node)).toBe('light');
		expect(frames).toHaveLength(0);
	});

	it('stops on a cancelled fade too', () => {
		const { node } = bar();
		transition(node, 'transitionrun', 'background-color');
		runFrames();
		transition(node, 'transitioncancel', 'background-color');
		runFrames();
		expect(frames).toHaveLength(0);
	});

	it.each(['opacity', 'background', 'background-color', 'background-image', 'backdrop-filter', '-webkit-backdrop-filter'])(
		'follows a fade of %s on the surface',
		(property) => {
			const { node } = bar();
			transition(node, 'transitionrun', property);
			expect(frames).toHaveLength(1);
		}
	);

	it('listens for the fill fades in the capture phase, passively', () => {
		const added = vi.spyOn(document, 'addEventListener');
		attach(glass());
		for (const type of ['transitionrun', 'transitionend', 'transitioncancel']) {
			expect(added).toHaveBeenCalledWith(type, expect.any(Function), { capture: true, passive: true });
		}
		// transitionend has two listeners, the page change check and the end of a
		// fill fade. Every one of them is capture and passive.
		const ends = added.mock.calls.filter(([type]) => type === 'transitionend');
		expect(ends).toHaveLength(2);
		expect(new Set(ends.map(([, handler]) => handler)).size).toBe(2);
		for (const [, , options] of ends) expect(options).toEqual({ capture: true, passive: true });
	});

	it('ignores the surface fading its text colour, and fades inside it', () => {
		const { node } = bar();
		const label = el('span', {}, node);
		transition(node, 'transitionrun', 'color');
		expect(frames).toHaveLength(0);
		transition(label, 'transitionrun', 'opacity');
		expect(frames).toHaveLength(0);
	});

	it('forgets a fading surface that goes', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass('rgba(0, 0, 0, 0)');
		stack = () => [node, section];
		const keep = glass('rgba(0, 0, 0, 0)');
		attach(keep);
		const action = attach(node);
		transition(node, 'transitionrun', 'opacity');
		action.destroy();
		runFrames();
		expect(frames).toHaveLength(0);
	});
});

describe('adaptiveTone: danger text on a label capsule', () => {
	const danger = (node: Element) => node.getAttribute('data-glass-tone-danger');
	const DANGER = 'rgb(210, 60, 60)';

	function surfaceOver(backdrop: string, style: FakeStyle) {
		const section = el('section', { backgroundColor: backdrop });
		const node = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)', ...style });
		node.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 44 }) as DOMRect;
		stack = () => [node, section];
		return node;
	}

	it('writes no danger step on a surface that names no label capsule', () => {
		const node = surfaceOver('rgb(0, 0, 0)', { danger: DANGER });
		attach(node);
		expect(tone(node)).toBe('dark');
		expect(danger(node)).toBeNull();
	});

	describe('on a surface that asks for danger text on its glass', () => {
		it.each(['1', ' 1 '])('measures it on the glass, with no capsule, for %j', (value) => {
			// The theme strength holds on black, so it is kept, as a capsule of nothing would keep it.
			const node = surfaceOver('rgb(0, 0, 0)', { danger: DANGER, plainDanger: value, dangerStrengthDark: '33%' });
			attach(node);
			expect(tone(node)).toBe('dark');
			expect(danger(node)).toBe('33');
			expect(node.style.getPropertyValue('--_glass-tone-danger-mix')).toBe('33%');
		});

		it('steps the danger colour toward the tone where the strength does not hold on the glass', () => {
			// Over white the tone is light: full red on white is under 4.5:1, so it steps toward black.
			const node = surfaceOver('rgb(255, 255, 255)', { danger: DANGER, plainDanger: '1' });
			attach(node);
			expect(tone(node)).toBe('light');
			const step = Number(danger(node));
			expect(step).toBeGreaterThan(0);
			expect(step).toBeLessThan(100);
		});

		it.each(['0', '', 'true'])('writes no step when the request is %j', (value) => {
			const node = surfaceOver('rgb(0, 0, 0)', { danger: DANGER, plainDanger: value, dangerStrengthDark: '33%' });
			attach(node);
			expect(danger(node)).toBeNull();
		});

		it('still measures on the capsule where the surface names one', () => {
			const plain = surfaceOver('rgb(0, 0, 0)', { danger: DANGER, plainDanger: '1' });
			attach(plain);
			const node = surfaceOver('rgb(0, 0, 0)', { danger: DANGER, plainDanger: '1', labelFillDark: 'rgba(255, 255, 255, 0.3)' });
			attach(node);
			expect(Number(danger(node))).toBeLessThan(Number(danger(plain)));
		});
	});

	it('steps the danger colour toward the tone, 5% at a time, until it holds 4.5:1', () => {
		// Full danger red is under 4:1 on black; mixed a little with white it holds.
		const node = surfaceOver('rgb(0, 0, 0)', {
			danger: DANGER,
			labelFillLight: 'rgba(255, 255, 255, 0.8)',
			labelFillDark: 'rgba(255, 255, 255, 0)'
		});
		attach(node);
		expect(tone(node)).toBe('dark');
		const step = Number(danger(node));
		expect(step).toBeGreaterThan(0);
		expect(step).toBeLessThan(100);
		expect(step % 5).toBe(0);
		// Written inline too, for glasslikeui.css to mix with.
		expect(node.style.getPropertyValue('--_glass-tone-danger-mix')).toBe(`${step}%`);
	});

	it.each([
		['25% ', '25'],
		[' 25%', '25']
	])('reads a strength of %j as 25%%', (value, step) => {
		const node = surfaceOver('rgb(0, 0, 0)', { danger: DANGER, labelFillDark: 'rgba(255, 255, 255, 0)', dangerStrengthDark: value });
		attach(node);
		expect(danger(node)).toBe(step);
	});

	it.each(['1 25%', '25%x', '25'])('takes a strength of %j as unset, the most red that holds', (value) => {
		const node = surfaceOver('rgb(0, 0, 0)', { danger: DANGER, labelFillDark: 'rgba(255, 255, 255, 0)', dangerStrengthDark: value });
		attach(node);
		expect(Number(danger(node))).toBeGreaterThan(25);
	});

	it('keeps the strength the surface gives the tone where it holds, the theme look', () => {
		const node = surfaceOver('rgb(0, 0, 0)', {
			danger: DANGER,
			labelFillDark: 'rgba(255, 255, 255, 0)',
			dangerStrengthDark: '25%'
		});
		attach(node);
		expect(danger(node)).toBe('25');
	});

	it('measures on the capsule of the chosen tone too, which a lighter capsule pushes further toward white', () => {
		const clear = surfaceOver('rgb(0, 0, 0)', { danger: DANGER, labelFillDark: 'rgba(255, 255, 255, 0)' });
		attach(clear);
		const node = surfaceOver('rgb(0, 0, 0)', {
			danger: DANGER,
			labelFillLight: 'rgba(255, 255, 255, 0)',
			labelFillDark: 'rgba(255, 255, 255, 0.3)'
		});
		attach(node);
		expect(tone(node)).toBe('dark');
		expect(Number(danger(node))).toBeLessThan(Number(danger(clear)));
	});

	it('veils a glass where no tone holds on it and on its lighter capsule, and keeps the capsule', () => {
		// A mid grey glass under a faint white lift: white holds on the glass,
		// not on the lift, and black holds on neither.
		const lift = 'rgba(255, 255, 255, 0.08)';
		const node = surfaceOver('rgb(115, 115, 115)', { labelFillLight: 'rgba(255, 255, 255, 0.8)', labelFillDark: lift });
		attach(node);
		const veil = Number(node.getAttribute('data-glass-tone-veil'));
		expect(veil).toBeGreaterThan(0);
		expect(veil % 5).toBe(0);
		const colour = node.getAttribute('data-glass-tone') === 'dark' ? '0, 0, 0' : '255, 255, 255';
		expect(node.style.getPropertyValue('--_glass-tone-veil')).toBe(`rgba(${colour}, ${veil / 100})`);
	});

	describe('which tone, and how much veil', () => {
		// A clear glass over a plain grey, with the Alert's capsules: the light
		// highlight under black labels, a white lift of 0.3 under white ones.
		const veilOver = (grey: number, lift = 0.3) => {
			const node = surfaceOver(`rgb(${grey}, ${grey}, ${grey})`, {
				labelFillLight: 'rgba(255, 255, 255, 0.8)',
				labelFillDark: `rgba(255, 255, 255, ${lift})`
			});
			attach(node);
			return {
				tone: tone(node),
				veil: node.getAttribute('data-glass-tone-veil'),
				colour: node.style.getPropertyValue('--_glass-tone-veil'),
				secondary: secondary(node)
			};
		};

		it('keeps the dark tone where it needs the least veil, and veils with black', () => {
			// Grey 72: white needs a 20% black veil, black a 25% white one.
			expect(veilOver(72)).toMatchObject({ tone: 'dark', veil: '20', colour: 'rgba(0, 0, 0, 0.2)' });
		});

		it('keeps its tone on a tie', () => {
			// Grey 76: 25% either way.
			expect(veilOver(76)).toMatchObject({ tone: 'dark', veil: '25', colour: 'rgba(0, 0, 0, 0.25)' });
		});

		it('takes the other tone where it needs less veil, and veils with white', () => {
			// Grey 82: white would need 30% black, black needs 20% white.
			expect(veilOver(82)).toMatchObject({ tone: 'light', veil: '20', colour: 'rgba(255, 255, 255, 0.2)' });
		});

		it('measures danger text on the capsule over the veiled glass, the only thing behind the label', () => {
			// Grey 98 under the light tone: a 15% white veil, and the label on its
			// 0.8 white capsule over that.
			const node = surfaceOver('rgb(98, 98, 98)', {
				danger: 'rgb(210, 60, 60)',
				labelFillLight: 'rgba(255, 255, 255, 0.8)',
				labelFillDark: 'rgba(255, 255, 255, 0.3)'
			});
			attach(node);
			expect(tone(node)).toBe('light');
			expect(node.getAttribute('data-glass-tone-veil')).toBe('15');
			const glass = 98 + (255 - 98) * 0.15;
			const capsule = 255 * 0.8 + glass * 0.2;
			const p = Number(node.getAttribute('data-glass-tone-danger'));
			// Red mixed toward black, as the light tone's danger text is.
			const mixed = (share: number): [number, number, number] => [(share / 100) * 210, (share / 100) * 60, (share / 100) * 60];
			// It holds on that capsule, and one step more red would not, with the
			// glass glow and shade on it.
			expect(referenceContrast(mixed(p), [capsule, capsule, capsule])).toBeGreaterThanOrEqual(4.5);
			const shaded = capsule * 0.97;
			expect(referenceContrast(mixed(p + 5), [shaded, shaded, shaded])).toBeLessThan(4.5);
			// Still clearly red.
			expect(p).toBeGreaterThanOrEqual(50);
		});

		// A Menu: labels on the glass, a faint row tint under them, and the
		// theme strengths. It asks to keep its danger text red.
		const menuOver = (grey: number, keepsRed: string | undefined) => {
			const node = surfaceOver(`rgb(${grey}, ${grey}, ${grey})`, {
				danger: 'rgb(210, 60, 60)',
				labelFillLight: 'rgba(0, 0, 0, 0.06)',
				labelFillDark: 'rgba(255, 255, 255, 0.1)',
				dangerStrengthLight: '70%',
				dangerStrengthDark: '25%',
				keepsRed
			});
			attach(node);
			return {
				tone: tone(node),
				veil: Number(node.getAttribute('data-glass-tone-veil') ?? 0),
				danger: Number(danger(node))
			};
		};

		it('veils a surface that keeps its danger text red, where the red would not hold on the bare glass', () => {
			const plain = menuOver(128, undefined);
			expect(plain).toMatchObject({ tone: 'light', veil: 0 });
			expect(plain.danger).toBeLessThan(45);
			const kept = menuOver(128, '1');
			expect(kept.veil).toBeGreaterThan(0);
			expect(kept.veil % 5).toBe(0);
			// Recognisably red under the light tone, the theme's own red under the dark one.
			expect(kept.danger).toBeGreaterThanOrEqual(kept.tone === 'light' ? 45 : 25);
		});

		it('leaves a surface that keeps its danger text red alone where the red already holds', () => {
			expect(menuOver(250, '1')).toMatchObject({ tone: 'light', veil: 0, danger: 70 });
			expect(menuOver(10, '1')).toMatchObject({ tone: 'dark', veil: 0, danger: 25 });
		});

		it('asks the dark tone only for the theme danger strength the surface gives it', () => {
			// Grey 52: the dark theme's 25% holds with no veil. Asked for a
			// recognisable red, the dark tone would need a 20% veil.
			expect(menuOver(52, '1')).toMatchObject({ tone: 'dark', veil: 0 });
		});

		it('takes a full strength where the surface names none, and still keeps the red', () => {
			const node = surfaceOver('rgb(128, 128, 128)', {
				danger: 'rgb(210, 60, 60)',
				labelFillLight: 'rgba(0, 0, 0, 0.06)',
				labelFillDark: 'rgba(255, 255, 255, 0.1)',
				keepsRed: '1'
			});
			attach(node);
			expect(Number(node.getAttribute('data-glass-tone-veil'))).toBeGreaterThan(0);
		});

		it('reads the keep red flag with space around it', () => {
			expect(menuOver(128, ' 1 ').veil).toBeGreaterThan(0);
		});

		it('asks nothing of a surface whose keep red is not 1', () => {
			expect(menuOver(128, '0')).toMatchObject({ tone: 'light', veil: 0 });
		});

		it('keeps the plain choice where no veil keeps the red', () => {
			// An opaque mid grey row under the labels: nothing reaches it.
			const node = surfaceOver('rgb(128, 128, 128)', {
				danger: 'rgb(210, 60, 60)',
				labelFillLight: 'rgb(128, 128, 128)',
				labelFillDark: 'rgb(128, 128, 128)',
				keepsRed: '1'
			});
			attach(node);
			expect(tone(node)).toBe('light');
			expect(node.getAttribute('data-glass-tone-veil')).toBe('0');
		});

		it('keeps the red only for an opaque danger colour', () => {
			const node = surfaceOver('rgb(128, 128, 128)', {
				danger: 'rgba(210, 60, 60, 0.5)',
				labelFillLight: 'rgba(0, 0, 0, 0.06)',
				labelFillDark: 'rgba(255, 255, 255, 0.1)',
				keepsRed: '1'
			});
			attach(node);
			expect(node.getAttribute('data-glass-tone-veil')).toBe('0');
		});

		it('measures secondary text on the veiled glass', () => {
			// Grey 92 under a 0.2 lift: a 10% black veil. Over the darker glass,
			// white at 80% holds where it needed 100% on the bare glass.
			expect(veilOver(92, 0.2)).toMatchObject({ tone: 'dark', veil: '10', secondary: '80' });
		});
	});

	it('writes a zero veil and no colour where the labels already hold', () => {
		const node = surfaceOver('rgb(0, 0, 0)', { labelFillDark: 'rgba(255, 255, 255, 0.08)' });
		attach(node);
		expect(node.getAttribute('data-glass-tone-veil')).toBe('0');
		expect(node.style.getPropertyValue('--_glass-tone-veil')).toBe('');
	});

	it('writes no veil on a surface that names no capsule, and clears it on destroy', () => {
		const plain = surfaceOver('rgb(115, 115, 115)', {});
		attach(plain);
		expect(plain.hasAttribute('data-glass-tone-veil')).toBe(false);
		const node = surfaceOver('rgb(115, 115, 115)', { labelFillLight: 'rgba(255, 255, 255, 0.8)', labelFillDark: 'rgba(255, 255, 255, 0.08)' });
		const action = attach(node);
		expect(node.hasAttribute('data-glass-tone-veil')).toBe(true);
		action.destroy();
		expect(node.hasAttribute('data-glass-tone-veil')).toBe(false);
		expect(node.style.getPropertyValue('--_glass-tone-veil')).toBe('');
	});

	it('takes the other tone where it holds with less veil', () => {
		// Light grey: black holds as it is. A dark-tone first guess must not keep
		// a heavy veil when the light tone needs none.
		const node = surfaceOver('rgb(200, 200, 200)', { labelFillLight: 'rgba(255, 255, 255, 0.8)', labelFillDark: 'rgba(255, 255, 255, 0.08)' });
		attach(node);
		expect(node.getAttribute('data-glass-tone')).toBe('light');
		expect(node.getAttribute('data-glass-tone-veil')).toBe('0');
	});

	it('chooses the tone whose labels hold on their capsule too', () => {
		// White text holds on this dark grey glass, but the dark tone's capsule
		// is near white, where it fails: the light tone, black text, wins.
		const plain = surfaceOver('rgb(110, 110, 110)', {});
		attach(plain);
		expect(tone(plain)).toBe('dark');
		const node = surfaceOver('rgb(110, 110, 110)', {
			labelFillLight: 'rgba(255, 255, 255, 0.8)',
			labelFillDark: 'rgba(255, 255, 255, 0.8)'
		});
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('writes no step without an opaque danger colour, and clears the step with the tone', () => {
		const none = surfaceOver('rgb(0, 0, 0)', { danger: 'rgba(210, 60, 60, 0.5)', labelFillDark: 'rgba(0, 0, 0, 0)' });
		attach(none);
		expect(danger(none)).toBeNull();
		const node = surfaceOver('rgb(0, 0, 0)', { danger: DANGER, labelFillDark: 'rgba(0, 0, 0, 0)' });
		const action = attach(node);
		expect(danger(node)).not.toBeNull();
		action.destroy();
		expect(danger(node)).toBeNull();
		expect(node.style.getPropertyValue('--_glass-tone-danger-mix')).toBe('');
	});
});

describe('adaptiveTone: accent text', () => {
	const accent = (node: Element) => node.getAttribute('data-glass-tone-accent');

	it('writes how much accent the text may keep over the backdrop', () => {
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)', accent: 'rgb(0, 104, 214)' });
		node.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 44 }) as DOMRect;
		stack = () => [node, white];
		attach(node);
		expect(accent(node)).toBe('100');
	});

	it('steps the accent toward the tone where the full accent fails', () => {
		const black = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)', accent: 'rgb(0, 113, 227)' });
		node.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 44 }) as DOMRect;
		stack = () => [node, black];
		attach(node);
		expect(accent(node)).toBe('75');
	});

	it('writes no step without an opaque accent, so the defaults apply', () => {
		for (const value of ['', 'rgba(0, 113, 227, 0.5)', 'not a colour']) {
			const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
			const node = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)', accent: value });
			node.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 44 }) as DOMRect;
			stack = () => [node, white];
			vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
			attach(node);
			expect(tone(node)).toBe('light');
			expect(accent(node)).toBeNull();
		}
	});

	it('clears the step with the tone', () => {
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)', accent: 'rgb(0, 113, 227)' });
		node.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 44 }) as DOMRect;
		stack = () => [node, white];
		const action = attach(node);
		action.destroy();
		expect(accent(node)).toBeNull();
	});
});

describe('adaptiveTone: what it reads', () => {
	it('opens up an open shadow root, and reads what is inside', () => {
		const host = el('div');
		const root = host.attachShadow({ mode: 'open' });
		const inner = document.createElement('section');
		root.appendChild(inner);
		styles.set(inner, { backgroundColor: 'rgb(0, 0, 0)' });
		const stray = el('div', { backgroundColor: 'rgb(255, 255, 255)' });
		Object.defineProperty(root, 'elementsFromPoint', { value: () => [stray, inner], configurable: true });
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = glass();
		stack = () => [node, host, white];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('treats inline SVG as an image: the hint around it, or unknown', () => {
		const ns = 'http://www.w3.org/2000/svg';
		const wrap = el('section');
		const svg = document.createElementNS(ns, 'svg');
		const shape = document.createElementNS(ns, 'rect');
		svg.appendChild(shape);
		wrap.appendChild(svg);
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = glass();
		stack = () => [node, shape, svg, white];
		attach(node);
		expect(tone(node)).toBeNull();
		wrap.setAttribute('data-glass-backdrop', 'dark');
		refreshAdaptiveTone();
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('reads a linear gradient at each point', () => {
		const hero = el('section', { backgroundImage: 'linear-gradient(to right, rgb(0, 0, 0) 50%, rgb(255, 255, 255) 50%)' });
		hero.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800 }) as DOMRect;
		const left = glass('rgba(0, 0, 0, 0)');
		const right = glass('rgba(0, 0, 0, 0)');
		right.getBoundingClientRect = () => ({ left: 700, top: 0, width: 200, height: 44 }) as DOMRect;
		stack = () => [hero];
		attach(left);
		attach(right);
		expect(tone(left)).toBe('dark');
		expect(tone(right)).toBe('light');
	});

	it('paints a linear gradient over its element background, faded by opacity', () => {
		const hero = el('section', {
			backgroundImage: 'linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0))',
			backgroundColor: 'rgb(0, 0, 0)',
			opacity: '0.5'
		});
		hero.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800 }) as DOMRect;
		const node = glass('rgba(0, 0, 0, 0)');
		stack = () => [hero];
		attach(node);
		// Black at half opacity over the white canvas is mid grey, nearer white for text.
		expect(tone(node)).toBe('light');
		styles.set(hero, { backgroundImage: 'linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0))', backgroundColor: 'rgb(0, 0, 0)' });
		refreshAdaptiveTone();
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('reads each element once per frame, however many points land on it', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		stack = () => [node, section];
		const spy = vi.fn(styleFor);
		vi.stubGlobal('getComputedStyle', spy);
		attach(node);
		expect(spy.mock.calls.filter(([target]) => target === section)).toHaveLength(1);
		refreshAdaptiveTone();
		runFrames();
		expect(spy.mock.calls.filter(([target]) => target === section)).toHaveLength(2);
	});

	it('reads every surface before it writes any', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const a = glass();
		const b = glass();
		stack = () => [section];
		attach(a);
		attach(b);
		const log: string[] = [];
		elementsFromPoint.mockImplementation(() => {
			log.push('read');
			return [document.querySelector('section')!];
		});
		section.remove();
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		elementsFromPoint.mockImplementation(() => {
			log.push('read');
			return [white];
		});
		for (const node of [a, b]) {
			const set = node.setAttribute.bind(node);
			node.setAttribute = (name: string, value: string) => {
				log.push('write');
				set(name, value);
			};
		}
		refreshAdaptiveTone();
		runFrames();
		expect(log.indexOf('write')).toBeGreaterThan(log.lastIndexOf('read'));
		expect(log.filter((x) => x === 'read')).toHaveLength(6);
	});
});

describe('adaptiveTone: colours beyond sRGB', () => {
	async function fresh() {
		vi.resetModules();
		return (await import('../../src/lib/actions/adaptiveTone')).adaptiveTone;
	}

	function fakeContext(paint: Record<string, [number, number, number, number]>) {
		let style = '#000000';
		let pending: [number, number, number, number] = [0, 0, 0, 0];
		const ctx = {
			get fillStyle() {
				return style;
			},
			set fillStyle(value: string) {
				if (value === '#000000' || value === '#ffffff' || value in paint) style = value;
			},
			clearRect: vi.fn(),
			fillRect: vi.fn(() => {
				pending = paint[style] ?? [1, 2, 3, 255];
			}),
			getImageData: vi.fn(() => ({ data: pending }))
		};
		return ctx;
	}

	it('paints oklch on a canvas and reads it back, once per colour', async () => {
		const adapt = await fresh();
		const ctx = fakeContext({ 'oklch(0.2 0 0)': [0, 0, 0, 255] });
		const getContext = vi
			.spyOn(HTMLCanvasElement.prototype, 'getContext')
			.mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
		const section = el('section', { backgroundColor: 'oklch(0.2 0 0)' });
		const node = glass();
		stack = () => [node, section];
		const action = adapt(node);
		expect(tone(node)).toBe('dark');
		action.destroy();
		const again = adapt(node);
		expect(tone(node)).toBe('dark');
		again.destroy();
		expect(getContext).toHaveBeenCalledTimes(1);
		expect(ctx.getImageData).toHaveBeenCalledTimes(1);
		getContext.mockRestore();
	});

	it('reads a colour the canvas takes, and asks for a context it can read from often', async () => {
		const adapt = await fresh();
		const ctx = fakeContext({ 'lab(5 0 0)': [10, 10, 10, 255] });
		const getContext = vi
			.spyOn(HTMLCanvasElement.prototype, 'getContext')
			.mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
		const section = el('section', { backgroundColor: 'lab(5 0 0)' });
		const node = glass();
		stack = () => [node, section];
		const action = adapt(node);
		expect(tone(node)).toBe('dark');
		expect(getContext).toHaveBeenCalledWith('2d', { willReadFrequently: true });
		// Cleared first, so a see-through colour is not painted over the last one.
		expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 1, 1);
		expect(ctx.clearRect.mock.invocationCallOrder[0]!).toBeLessThan(ctx.fillRect.mock.invocationCallOrder[0]!);
		action.destroy();
	});

	it('reads oklch stops in a gradient', async () => {
		const adapt = await fresh();
		const ctx = fakeContext({ 'oklch(0.98 0 0)': [250, 250, 250, 255] });
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
		const hero = el('section', { backgroundImage: 'radial-gradient(oklch(0.98 0 0), oklch(0.98 0 0))' });
		const node = glass();
		stack = () => [node, hero];
		const action = adapt(node);
		expect(tone(node)).toBe('light');
		action.destroy();
	});

	it('treats a colour the canvas refuses as unknown', async () => {
		const adapt = await fresh();
		const ctx = fakeContext({});
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
		const section = el('section', { backgroundColor: 'nonsense(1)' });
		const node = glass('rgba(0, 0, 0, 0)');
		stack = () => [node, section];
		const action = adapt(node);
		// Unknown, so every point is skipped and the theme colours stay.
		expect(tone(node)).toBeNull();
		action.destroy();
	});

	it('treats such a colour as unknown without a canvas', async () => {
		const adapt = await fresh();
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
		const section = el('section', { backgroundColor: 'oklch(0.2 0 0)' });
		const node = glass('rgba(0, 0, 0, 0)');
		stack = () => [node, section];
		const action = adapt(node);
		expect(tone(node)).toBeNull();
		action.destroy();
	});
});

describe('adaptiveTone: selection fills', () => {
	function over(colour: string, own: FakeStyle = {}) {
		const section = el('section', { backgroundColor: colour });
		const node = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)', position: 'fixed', ...own });
		node.id = `sat${Math.random().toString(36).slice(2)}`;
		node.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 44 }) as DOMRect;
		stack = () => [node, section];
		attach(node);
		return node;
	}

	it('measures accent text on the selection fill too, as the selected tab sits on it', () => {
		const accent = (node: Element) => node.getAttribute('data-glass-tone-accent');
		// The system blue holds 4.68:1 on white, but not on the 8% black of a
		// light theme selection fill, so it steps toward black.
		expect(accent(over('rgb(255, 255, 255)', { accent: 'rgb(0, 104, 214)' }))).toBe('100');
		expect(accent(over('rgb(255, 255, 255)', { accent: 'rgb(0, 104, 214)', selection: 'rgba(0, 0, 0, 0.08)' }))).toBe('75');
		expect(accent(over('rgb(255, 255, 255)', { accent: 'rgb(0, 104, 214)', selection: 'rgba(0, 0, 0, 0)' }))).toBe('100');
	});
});

describe('adaptiveTone: details of reading', () => {
	it('reads styles afresh on each frame', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = glass();
		stack = () => [node, section];
		attach(node);
		expect(tone(node)).toBe('dark');
		styles.set(section, { backgroundColor: 'rgb(255, 255, 255)' });
		refreshAdaptiveTone();
		runFrames();
		expect(tone(node)).toBe('light');
		styles.set(section, { backgroundColor: 'rgb(0, 0, 0)' });
		refreshAdaptiveTone();
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('reads the stops of a radial gradient', () => {
		const hero = el('section', { backgroundImage: 'radial-gradient(rgb(0, 0, 0), rgb(10, 10, 10))' });
		const node = glass('rgba(0, 0, 0, 0)');
		stack = () => [node, hero];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('listens for the change events in the capture phase, passively', () => {
		const added = vi.spyOn(document, 'addEventListener');
		attach(glass());
		for (const type of ['transitionend', 'animationend', 'animationiteration']) {
			expect(added).toHaveBeenCalledWith(type, expect.any(Function), { capture: true, passive: true });
		}
	});

	it('stops the 500ms check when the last surface goes', () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
		const action = adaptiveTone(glass());
		expect(vi.getTimerCount()).toBe(1);
		action.destroy();
		expect(vi.getTimerCount()).toBe(0);
	});
});

describe('adaptiveTone: round 3', () => {
	function surface(own: FakeStyle = {}, parent: Element = document.body): HTMLElement {
		const node = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)', ...own }, parent);
		node.id = `r3${Math.random().toString(36).slice(2)}`;
		node.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 44 }) as DOMRect;
		return node;
	}

	it('measures an in-flow surface that came on screen before any sample point did, on the next scroll', () => {
		const black = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		const node = surface();
		let top = 820;
		node.getBoundingClientRect = () => ({ left: 0, top, width: 200, height: 100 }) as DOMRect;
		stack = () => [node, black];
		attach(node);
		expect(tone(node)).toBeNull();
		// The first pixel crossed the viewport edge: every point is still below it.
		intersections[0]!.callback([{ target: node, isIntersecting: true }]);
		runFrames();
		expect(tone(node)).toBeNull();
		top = 600;
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(tone(node)).toBe('dark');
		// Measured now, so a further scroll leaves it alone.
		window.dispatchEvent(new Event('scroll'));
		expect(frames).toHaveLength(0);
	});

	it('does not chase a pending surface that is off screen', () => {
		const node = surface();
		node.getBoundingClientRect = () => ({ left: 0, top: 2000, width: 200, height: 44 }) as DOMRect;
		attach(node);
		intersections[0]!.callback([{ target: node, isIntersecting: false }]);
		runFrames();
		window.dispatchEvent(new Event('scroll'));
		expect(frames).toHaveLength(0);
	});

	it('watches several visibility thresholds, so a surface is checked as more of it shows', () => {
		const seen: unknown[] = [];
		class Recording extends FakeIntersectionObserver {
			constructor(cb: (records: Array<{ target: Element; isIntersecting: boolean }>) => void, options?: unknown) {
				super(cb);
				seen.push(options);
			}
		}
		vi.stubGlobal('IntersectionObserver', Recording);
		attach(surface());
		expect(seen).toEqual([{ threshold: [0, 0.25, 0.5, 0.75, 1] }]);
	});

	it('re-checks glass over an inner scroller when it scrolls, but not glass inside it', () => {
		const scroller = el('div');
		const inside = surface({}, scroller);
		const over = surface();
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		stack = () => [white];
		attach(inside);
		attach(over);
		const black = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		stack = () => [black];
		scroller.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(tone(over)).toBe('dark');
		expect(tone(inside)).toBe('light');
	});

	/** Says which backdrop-filter properties the engine paints. */
	function paints(...properties: string[]) {
		vi.stubGlobal('CSS', {
			supports: (property: string, value: string) => properties.includes(property) && /^saturate\(/.test(value)
		});
	}

	it('reads fine stripes under the glass as the blur paints them, not as the stripe at each point', () => {
		paints('backdrop-filter');
		// As the browser gives it back from the computed style.
		const hero = el('section', {
			backgroundImage: 'repeating-linear-gradient(90deg, rgb(0, 0, 0) 0px, rgb(0, 0, 0) 3px, rgb(255, 255, 255) 3px, rgb(255, 255, 255) 6px)'
		});
		hero.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800 }) as DOMRect;
		// 600 wide from x 1: every sample point (91, 301 and 511) is on a black stripe.
		const make = (backdropFilter: string) => {
			const node = surface({ backgroundColor: 'rgba(28, 28, 30, 0.3)' });
			node.getBoundingClientRect = () => ({ left: 1, top: 0, width: 600, height: 44 }) as DOMRect;
			pseudoStyles.set(`${node.id}::before`, { backdropFilter });
			stack = () => [node, hero];
			attach(node);
			return node;
		};
		const sharp = make('none');
		expect(tone(sharp)).toBe('dark');
		expect(secondary(sharp)).toBe('60');
		// Blurred, the glass is a mid grey, where white at 60% fails 4.5:1.
		const blurred = make('blur(20px) saturate(1.8)');
		expect(secondary(blurred)).not.toBe('60');
	});

	it('reads the stripes sharp in an engine that does not paint backdrop-filter, as it shows them', () => {
		paints();
		const hero = el('section', {
			backgroundImage: 'repeating-linear-gradient(90deg, rgb(0, 0, 0) 0px, rgb(0, 0, 0) 3px, rgb(255, 255, 255) 3px, rgb(255, 255, 255) 6px)'
		});
		hero.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800 }) as DOMRect;
		const node = surface({ backgroundColor: 'rgba(28, 28, 30, 0.3)' });
		node.getBoundingClientRect = () => ({ left: 1, top: 0, width: 600, height: 44 }) as DOMRect;
		pseudoStyles.set(`${node.id}::before`, { backdropFilter: 'blur(20px) saturate(1.8)' });
		stack = () => [node, hero];
		attach(node);
		// Every point is on a black stripe, and nothing mixes them.
		expect(secondary(node)).toBe('60');
	});

	it('blurs by a faded layer only as far as it shows', () => {
		paints('backdrop-filter');
		const hero = el('section', {
			backgroundImage: 'repeating-linear-gradient(90deg, rgb(0, 0, 0) 0px, rgb(0, 0, 0) 3px, rgb(255, 255, 255) 3px, rgb(255, 255, 255) 6px)'
		});
		hero.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800 }) as DOMRect;
		const node = surface({ backgroundColor: 'rgba(28, 28, 30, 0.3)' });
		node.getBoundingClientRect = () => ({ left: 1, top: 0, width: 600, height: 44 }) as DOMRect;
		// Barely shown: a 20px blur at 0.02 is under half a pixel, the stripes stay sharp.
		pseudoStyles.set(`${node.id}::before`, { backdropFilter: 'blur(20px)', opacity: '0.02' });
		stack = () => [node, hero];
		attach(node);
		expect(secondary(node)).toBe('60');
	});

	it('measures the saturated painting where the engine paints backdrop-filter', () => {
		paints('backdrop-filter');
		const navy = el('section', { backgroundColor: 'rgb(0, 0, 120)' });
		const plain = surface();
		stack = () => [plain, navy];
		attach(plain);
		expect(secondary(plain)).toBe('60');
		const saturated = surface();
		pseudoStyles.set(`${saturated.id}::before`, { backdropFilter: 'blur(20px) saturate(1.8)' });
		stack = () => [saturated, navy];
		attach(saturated);
		// Saturated, the navy is rgb(0, 0, 209), where 60% white fails.
		expect(tone(saturated)).toBe('dark');
		expect(secondary(saturated)).toBe('80');
	});

	it('leaves out the saturation of a layer that draws nothing, faded out or with no content', () => {
		paints('backdrop-filter');
		const navy = el('section', { backgroundColor: 'rgb(0, 0, 120)' });
		const faded = surface();
		pseudoStyles.set(`${faded.id}::before`, { backdropFilter: 'blur(20px) saturate(1.8)', opacity: '0' });
		stack = () => [faded, navy];
		attach(faded);
		// Unsaturated, as with no filter at all.
		expect(secondary(faded)).toBe('60');
		const empty = surface();
		pseudoStyles.set(`${empty.id}::before`, { backdropFilter: 'blur(20px) saturate(1.8)', content: 'none' });
		stack = () => [empty, navy];
		attach(empty);
		expect(secondary(empty)).toBe('60');
	});

	it('leaves out a layer hidden with display none or visibility hidden', () => {
		const section = el('section', { backgroundColor: 'rgb(0, 0, 0)' });
		for (const hidden of [{ display: 'none' }, { visibility: 'hidden' }]) {
			const node = surface();
			pseudoStyles.set(`${node.id}::before`, { backgroundColor: 'rgb(255, 255, 255)', ...hidden });
			stack = () => [node, section];
			attach(node);
			expect(tone(node), JSON.stringify(hidden)).toBe('dark');
		}
	});

	it('scales the saturation of a partly faded layer by its opacity', () => {
		paints('backdrop-filter');
		const navy = el('section', { backgroundColor: 'rgb(0, 0, 120)' });
		// saturate(1.8) at full strength pushes the navy to where 60% white fails.
		const full = surface();
		pseudoStyles.set(`${full.id}::before`, { backdropFilter: 'saturate(1.8)', opacity: '1' });
		stack = () => [full, navy];
		attach(full);
		expect(secondary(full)).toBe('80');
		// Barely shown, it barely saturates: as with no filter.
		const faint = surface();
		pseudoStyles.set(`${faint.id}::before`, { backdropFilter: 'saturate(1.8)', opacity: '0.05' });
		stack = () => [faint, navy];
		attach(faint);
		expect(secondary(faint)).toBe('60');
	});

	it('reads the -webkit- filter, and an engine that paints only that form', () => {
		paints('-webkit-backdrop-filter');
		const navy = el('section', { backgroundColor: 'rgb(0, 0, 120)' });
		const webkit = surface();
		pseudoStyles.set(`${webkit.id}::before`, { webkitBackdropFilter: 'saturate(180%)' });
		stack = () => [webkit, navy];
		attach(webkit);
		expect(secondary(webkit)).toBe('80');
	});

	it('decides by the saturated painting alone, even where the plain one wants the other tone', () => {
		// Plain, the glass over this red is a dark red (white text). Saturated it
		// is pure red, where white is 4:1 and black 5.3:1.
		const red = el('section', { backgroundColor: 'rgb(220, 0, 0)' });
		const make = () => {
			const node = surface();
			pseudoStyles.set(`${node.id}::before`, { backdropFilter: 'saturate(1.8)' });
			stack = () => [node, red];
			attach(node);
			return node;
		};
		paints();
		expect(tone(make())).toBe('dark');
		paints('backdrop-filter');
		expect(tone(make())).toBe('light');
	});

	it('measures the plain painting where the engine paints no backdrop-filter', () => {
		const navy = el('section', { backgroundColor: 'rgb(0, 0, 120)' });
		const node = surface();
		pseudoStyles.set(`${node.id}::before`, { backdropFilter: 'saturate(1.8)' });
		stack = () => [node, navy];
		vi.stubGlobal('CSS', undefined);
		attach(node);
		expect(secondary(node)).toBe('60');
		const other = surface();
		pseudoStyles.set(`${other.id}::before`, { backdropFilter: 'saturate(1.8)' });
		stack = () => [other, navy];
		vi.stubGlobal('CSS', {});
		attach(other);
		expect(secondary(other)).toBe('60');
	});

	it('runs the 500ms check only while a floating surface is on screen and the page is shown', () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
		Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
		const inline = surface();
		attach(inline);
		expect(vi.getTimerCount()).toBe(0);
		const floating = surface({ position: 'fixed' });
		attach(floating);
		expect(vi.getTimerCount()).toBe(1);
		intersections[0]!.callback([{ target: floating, isIntersecting: false }]);
		expect(vi.getTimerCount()).toBe(0);
		intersections[0]!.callback([{ target: floating, isIntersecting: true }]);
		expect(vi.getTimerCount()).toBe(1);
		Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
		document.dispatchEvent(new Event('visibilitychange'));
		expect(vi.getTimerCount()).toBe(0);
		Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
		document.dispatchEvent(new Event('visibilitychange'));
		expect(vi.getTimerCount()).toBe(1);
		// A resize that makes it static stops the check too.
		styles.set(floating, { backgroundColor: 'rgba(0, 0, 0, 0)' });
		resizes[0]!.callback([{ target: floating }]);
		expect(vi.getTimerCount()).toBe(0);
		Reflect.deleteProperty(document, 'visibilityState');
	});

	it('keeps the check while another floating surface stays, and stops it with the last', () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
		Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
		const a = adaptiveTone(surface({ position: 'fixed' }));
		const b = adaptiveTone(surface({ position: 'fixed' }));
		a.destroy();
		expect(vi.getTimerCount()).toBe(1);
		b.destroy();
		expect(vi.getTimerCount()).toBe(0);
		Reflect.deleteProperty(document, 'visibilityState');
	});

	it('reads through a clear plain element, which is not a custom element', () => {
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		const node = surface();
		stack = () => [node, el('div'), white];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('treats a custom element with no open shadow root and no paint of its own as unknown', () => {
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		const host = el('x-card');
		const node = surface();
		stack = () => [node, host, white];
		attach(node);
		expect(tone(node)).toBeNull();
		host.setAttribute('data-glass-backdrop', 'dark');
		refreshAdaptiveTone();
		runFrames();
		expect(tone(node)).toBe('dark');
	});

	it('reads a custom element that paints a background, or has an open root', () => {
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		const painted = el('x-panel', { backgroundColor: 'rgb(0, 0, 0)' });
		const a = surface();
		stack = () => [a, painted, white];
		attach(a);
		expect(tone(a)).toBe('dark');
		const open = el('x-open');
		open.attachShadow({ mode: 'open' });
		Object.defineProperty(open.shadowRoot!, 'elementsFromPoint', { value: () => [], configurable: true });
		const b = surface();
		stack = () => [b, open, white];
		attach(b);
		expect(tone(b)).toBe('light');
		const gradient = el('x-grad', { backgroundImage: 'radial-gradient(rgb(0, 0, 0), rgb(0, 0, 0))' });
		const c = surface();
		stack = () => [c, gradient, white];
		attach(c);
		expect(tone(c)).toBe('dark');
	});

	it('marks the surface ready again after a tone change', () => {
		const node = surface();
		const action = attach(node, 'dark');
		node.removeAttribute('data-glass-tone-ready');
		action.update({ tone: 'auto' });
		runFrames();
		expect(node.getAttribute('data-glass-tone-ready')).toBe('');
	});

	it('marks a forced tone ready at once where there is no requestAnimationFrame', () => {
		vi.stubGlobal('requestAnimationFrame', undefined);
		const node = surface();
		const action = adaptiveTone(node, { tone: 'dark' });
		expect(node.getAttribute('data-glass-tone-ready')).toBe('');
		node.removeAttribute('data-glass-tone-ready');
		action.update({ tone: 'light' });
		expect(tone(node)).toBe('light');
		expect(node.getAttribute('data-glass-tone-ready')).toBe('');
		action.destroy();
	});

	it('treats a custom element whose background cannot be read as unknown unless hinted', () => {
		const white = el('section', { backgroundColor: 'rgb(255, 255, 255)' });
		const host = el('x-odd', { backgroundColor: 'color(unknown-space 1 2 3)' });
		const node = surface();
		stack = () => [node, host, white];
		attach(node);
		expect(tone(node)).toBeNull();
		host.setAttribute('data-glass-backdrop', 'dark');
		refreshAdaptiveTone();
		runFrames();
		expect(tone(node)).toBe('dark');
	});
});

describe('adaptiveTone: a surface in a modal dialog', () => {
	const BOX = { left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400, x: 0, y: 0 } as DOMRect;
	const realClosest = Element.prototype.closest;
	const realMatches = Element.prototype.matches;

	/** jsdom has no :modal: an element marked data-test-modal is a modal dialog. */
	beforeEach(() => {
		vi.spyOn(Element.prototype, 'closest').mockImplementation(function (this: Element, selector: string) {
			if (selector !== ':modal') return realClosest.call(this, selector);
			for (let e: Element | null = this; e; e = e.parentElement) if (e.hasAttribute('data-test-modal')) return e;
			return null;
		});
		vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
			if (selector === ':modal') return this.hasAttribute('data-test-modal');
			return realMatches.call(this, selector);
		});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	/** A page section holding a modal dialog holding a clear glass surface. */
	function modal(pageFill: string, backdrop: string) {
		styles.set(document.body, { backgroundColor: 'rgb(255, 255, 255)' });
		const page = el('section', { backgroundColor: pageFill });
		page.getBoundingClientRect = () => BOX;
		const dialog = el('dialog', { position: 'fixed' }, page);
		dialog.id = `dialog${Math.random().toString(36).slice(2)}`;
		dialog.setAttribute('data-test-modal', '');
		dialog.getBoundingClientRect = () => BOX;
		pseudoStyles.set(`${dialog.id}::backdrop`, { backgroundColor: backdrop });
		const node = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)', position: 'fixed' }, dialog);
		node.id = `glass${Math.random().toString(36).slice(2)}`;
		node.getBoundingClientRect = () => ({ ...BOX, width: 200, height: 44, right: 200, bottom: 44 }) as DOMRect;
		return { page, dialog, node };
	}

	it('reads the dim of the dialog ::backdrop over the page it blocks', () => {
		const { dialog, node } = modal('rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.6)');
		// Hit testing finds the surface, the dialog and the root: not the page.
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('reads no dim from a clear ::backdrop', () => {
		const { dialog, node } = modal('rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)');
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('reads the dim when hit testing finds nothing outside the dialog', () => {
		const { dialog, node } = modal('rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.6)');
		stack = () => [node, dialog];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('reads the page the dialog blocks, its own ancestors included, which hit testing skips', () => {
		const { dialog, node } = modal('rgb(0, 0, 0)', 'rgba(0, 0, 0, 0)');
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('does not read what is inside the dialog as behind it', () => {
		const { dialog, node } = modal('rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)');
		// Black, in the dialog at the point, but not hit: it is not behind the glass.
		const decoy = el('div', { backgroundColor: 'rgb(0, 0, 0)' }, dialog);
		decoy.getBoundingClientRect = () => BOX;
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('reads a part the page made inert once, not again as blocked', () => {
		const { page, dialog, node } = modal('rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)');
		// Half black over white is a mid grey, where black text holds. Twice
		// over, it would be dark enough to want white.
		const inert = el('div', { backgroundColor: 'rgba(0, 0, 0, 0.5)' }, page);
		inert.setAttribute('inert', '');
		inert.getBoundingClientRect = () => BOX;
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('looks inside an ancestor of the dialog even where its own box misses the point', () => {
		styles.set(document.body, { backgroundColor: 'rgb(255, 255, 255)' });
		const wrapper = el('div', {});
		wrapper.getBoundingClientRect = () => ({ ...BOX, left: 500, right: 600 }) as DOMRect;
		const sibling = el('section', { backgroundColor: 'rgb(0, 0, 0)' }, wrapper);
		sibling.getBoundingClientRect = () => BOX;
		const dialog = el('dialog', { position: 'fixed' }, wrapper);
		dialog.id = 'dialog-in-wrapper';
		dialog.setAttribute('data-test-modal', '');
		dialog.getBoundingClientRect = () => BOX;
		const node = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)', position: 'fixed' }, dialog);
		node.id = 'glass-in-wrapper';
		node.getBoundingClientRect = () => ({ ...BOX, width: 200, height: 44, right: 200, bottom: 44 }) as DOMRect;
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('skips a part of the page off the point that does not hold the dialog', () => {
		const { dialog, node } = modal('rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)');
		const away = el('div', {});
		away.getBoundingClientRect = () => ({ ...BOX, left: 500, right: 600 }) as DOMRect;
		// Black and at the point, but inside a box that misses it, as a child
		// outside its parent's box is not looked for.
		const inside = el('div', { backgroundColor: 'rgb(0, 0, 0)' }, away);
		inside.getBoundingClientRect = () => BOX;
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('looks into a display: contents box with no size, which draws no box of its own', () => {
		const { dialog, node } = modal('rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)');
		const contents = el('div', { display: 'contents' });
		contents.getBoundingClientRect = () => ({ ...BOX, left: 0, right: 0, width: 0, height: 0, bottom: 0 }) as DOMRect;
		const inside = el('div', { backgroundColor: 'rgb(0, 0, 0)' }, contents);
		inside.getBoundingClientRect = () => BOX;
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('does not look into a box with no size that is not display: contents', () => {
		const { dialog, node } = modal('rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)');
		for (const [display, width, height] of [['block', 0, 0], ['contents', 10, 0], ['contents', 0, 10]] as const) {
			const empty = el('div', { display });
			empty.getBoundingClientRect = () => ({ ...BOX, left: 500, right: 500 + width, width, height, bottom: height }) as DOMRect;
			const inside = el('div', { backgroundColor: 'rgb(0, 0, 0)' }, empty);
			inside.getBoundingClientRect = () => BOX;
		}
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('does not read an ancestor of the dialog whose box misses the point', () => {
		styles.set(document.body, { backgroundColor: 'rgb(255, 255, 255)' });
		const wrapper = el('div', { backgroundColor: 'rgb(0, 0, 0)' });
		wrapper.getBoundingClientRect = () => ({ ...BOX, left: 500, right: 600 }) as DOMRect;
		const dialog = el('dialog', { position: 'fixed' }, wrapper);
		dialog.id = 'dialog-missed';
		dialog.setAttribute('data-test-modal', '');
		dialog.getBoundingClientRect = () => BOX;
		const node = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)', position: 'fixed' }, dialog);
		node.id = 'glass-missed';
		node.getBoundingClientRect = () => ({ ...BOX, width: 200, height: 44, right: 200, bottom: 44 }) as DOMRect;
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('reads a later part of the blocked page in front of an earlier one', () => {
		const { dialog, node } = modal('rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)');
		const earlier = el('div', { backgroundColor: 'rgb(255, 255, 255)' });
		earlier.getBoundingClientRect = () => BOX;
		const later = el('div', { backgroundColor: 'rgb(0, 0, 0)' });
		later.getBoundingClientRect = () => BOX;
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('puts the dim in front of the page it blocks, not behind it', () => {
		// A light dim over a black page is a mid grey, where dark text holds.
		// Behind the opaque page it would show nothing, and the glass would be black.
		const { dialog, node } = modal('rgb(0, 0, 0)', 'rgba(255, 255, 255, 0.6)');
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('light');
	});

	it('reads the page through a dim that does not cover it', () => {
		const { dialog, node } = modal('rgb(0, 0, 0)', 'rgba(0, 0, 0, 0.3)');
		stack = () => [node, dialog, document.documentElement];
		attach(node);
		expect(tone(node)).toBe('dark');
	});

	it('reads the dim over the canvas where nothing at all is outside the dialog', () => {
		styles.set(document.body, { backgroundColor: 'rgb(255, 255, 255)' });
		const dialog = el('dialog', { position: 'fixed' });
		dialog.id = 'dialog-alone';
		dialog.setAttribute('data-test-modal', '');
		dialog.getBoundingClientRect = () => BOX;
		pseudoStyles.set('dialog-alone::backdrop', { backgroundColor: 'rgba(0, 0, 0, 0.6)' });
		const node = el('div', { backgroundColor: 'rgba(0, 0, 0, 0)', position: 'fixed' }, dialog);
		node.id = 'glass-alone';
		node.getBoundingClientRect = () => ({ ...BOX, width: 200, height: 44, right: 200, bottom: 44 }) as DOMRect;
		stack = () => [node, dialog];
		attach(node);
		expect(tone(node)).toBe('dark');
	});
});

