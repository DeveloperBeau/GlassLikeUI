/// <reference types="vite/client" />
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Checks the JavaScript `npm run package` writes to dist, the code consumers
 * run. Published 1.10.0 was transpiled to ES5 (see
 * __tests__/architecture/packageOutput.test.ts): spreading a Set gave an empty
 * array and for...of over a Map never ran, so adaptiveTone measured a surface
 * once and never again. Source tests could not see it, because Vitest runs the
 * TypeScript source.
 *
 * Run it after `npm run package`. CI sets REQUIRE_DIST=1 so a missing dist
 * fails; without it the suite is skipped when there is no dist.
 */

const sources: Record<string, string> = import.meta.glob('/dist/**/*.js', { query: '?raw', import: 'default', eager: true });
const modules = import.meta.glob('/dist/actions/adaptiveTone.js');
const built = Object.keys(sources).length > 0;
const required = import.meta.env.REQUIRE_DIST === '1' || (globalThis as { process?: { env?: Record<string, string> } }).process?.env?.REQUIRE_DIST === '1';

describe('dist', () => {
	it('exists when required', () => {
		if (required) expect(built, 'run npm run package first').toBe(true);
		else expect(true).toBe(true);
	});
});

describe.skipIf(!built)('dist JavaScript', () => {
	it('has no ES5 iteration or spread helpers anywhere', () => {
		const helpers = /\b__(spreadArray|values|read|spread|assign|awaiter|generator|extends)\b/;
		// An index loop over a Map or Set iterator, as ES5 output writes for...of.
		const indexLoop = /\.(keys|values|entries)\(\);\s*\w+ < \w+\.length/;
		const offenders = Object.entries(sources)
			.filter(([, source]) => helpers.test(source) || indexLoop.test(source))
			.map(([path]) => path);
		expect(offenders).toEqual([]);
	});
});

describe.skipIf(!built)('adaptiveTone from dist', () => {
	type Records = Array<{ target: Element; isIntersecting?: boolean }>;
	let frames: FrameRequestCallback[];
	let intersect: ((records: Records) => void) | undefined;
	let resized: ((records: Records) => void) | undefined;
	let styles: Map<Element, { backgroundColor: string; position?: string }>;
	let stack: () => Element[];

	const runFrames = () => {
		const pending = frames;
		frames = [];
		for (const callback of pending) callback(0);
	};

	beforeEach(() => {
		frames = [];
		styles = new Map();
		stack = () => [];
		vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
		vi.stubGlobal('cancelAnimationFrame', () => (frames = []));
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				constructor(callback: (records: Records) => void) {
					intersect = callback;
				}
				observe() {}
				unobserve() {}
				disconnect() {}
			}
		);
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor(callback: (records: Records) => void) {
					resized = callback;
				}
				observe() {}
				unobserve() {}
				disconnect() {}
			}
		);
		vi.stubGlobal('getComputedStyle', (node: Element, pseudo?: string | null) => {
			// The surface's ::before and ::after paint nothing here.
			const own = pseudo ? undefined : styles.get(node);
			return {
				backgroundColor: own?.backgroundColor ?? 'rgba(0, 0, 0, 0)',
				backgroundImage: 'none',
				opacity: '1',
				colorScheme: 'normal',
				position: own?.position ?? 'static',
				backdropFilter: '',
				getPropertyValue: () => ''
			} as unknown as CSSStyleDeclaration;
		});
		Object.defineProperty(document, 'elementsFromPoint', { value: () => stack(), configurable: true, writable: true });
		window.innerWidth = 1000;
		window.innerHeight = 800;
	});

	afterEach(() => {
		document.body.innerHTML = '';
		vi.unstubAllGlobals();
		Reflect.deleteProperty(document, 'elementsFromPoint');
	});

	function section(colour: string) {
		const node = document.createElement('section');
		document.body.appendChild(node);
		styles.set(node, { backgroundColor: colour });
		return node;
	}

	it('tones an in-flow surface that scrolls into view after load, and re-tones it later', async () => {
		const { adaptiveTone, refreshAdaptiveTone } = (await modules['/dist/actions/adaptiveTone.js']!()) as typeof import('../../src/lib/actions/adaptiveTone');
		const black = section('rgb(0, 0, 0)');
		const white = section('rgb(255, 255, 255)');
		const card = document.createElement('div');
		document.body.appendChild(card);
		styles.set(card, { backgroundColor: 'rgba(28, 28, 30, 0.3)' });
		let top = 1600;
		card.getBoundingClientRect = () => ({ left: 0, top, width: 300, height: 120 }) as DOMRect;
		let behind: Element = black;
		stack = () => [card, behind];
		const action = adaptiveTone(card, { tone: 'auto' });
		runFrames();
		expect(card.getAttribute('data-glass-tone')).toBeNull();
		top = 300;
		intersect!([{ target: card, isIntersecting: true }]);
		runFrames();
		expect(card.getAttribute('data-glass-tone')).toBe('dark');
		behind = white;
		refreshAdaptiveTone();
		runFrames();
		expect(card.getAttribute('data-glass-tone')).toBe('light');
		action.destroy();
	});

	it('re-tones a fixed surface on scroll', async () => {
		const { adaptiveTone } = (await modules['/dist/actions/adaptiveTone.js']!()) as typeof import('../../src/lib/actions/adaptiveTone');
		const black = section('rgb(0, 0, 0)');
		const white = section('rgb(255, 255, 255)');
		const bar = document.createElement('div');
		document.body.appendChild(bar);
		styles.set(bar, { backgroundColor: 'rgba(28, 28, 30, 0.3)', position: 'fixed' });
		bar.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 44 }) as DOMRect;
		let behind: Element = white;
		stack = () => [bar, behind];
		const action = adaptiveTone(bar, { tone: 'auto' });
		runFrames();
		expect(bar.getAttribute('data-glass-tone')).toBe('light');
		behind = black;
		window.dispatchEvent(new Event('scroll'));
		runFrames();
		expect(bar.getAttribute('data-glass-tone')).toBe('dark');
		action.destroy();
	});

	it('re-tones an in-flow surface on screen once the page size settles', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const { adaptiveTone } = (await modules['/dist/actions/adaptiveTone.js']!()) as typeof import('../../src/lib/actions/adaptiveTone');
		const black = section('rgb(0, 0, 0)');
		const white = section('rgb(255, 255, 255)');
		const card = document.createElement('div');
		document.body.appendChild(card);
		styles.set(card, { backgroundColor: 'rgba(28, 28, 30, 0.3)' });
		card.getBoundingClientRect = () => ({ left: 0, top: 200, width: 300, height: 120 }) as DOMRect;
		let behind: Element = white;
		stack = () => [card, behind];
		const action = adaptiveTone(card, { tone: 'auto' });
		runFrames();
		expect(card.getAttribute('data-glass-tone')).toBe('light');
		// Content loaded above it and moved a dark section under it, with nothing scrolling.
		behind = black;
		resized!([{ target: document.documentElement }]);
		vi.advanceTimersByTime(100);
		runFrames();
		expect(card.getAttribute('data-glass-tone')).toBe('dark');
		action.destroy();
		vi.useRealTimers();
	});
});
