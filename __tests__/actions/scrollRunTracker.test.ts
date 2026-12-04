import { describe, it, expect, afterEach } from 'vitest';
import fc from 'fast-check';
import {
	IGNORED_SCROLL_SOURCES,
	ScrollRunTracker,
	isIgnoredScrollSource
} from '../../src/lib/actions/scrollRunTracker';

const FUZZ_SEED = 20261204;

afterEach(() => {
	document.body.innerHTML = '';
});

function el(html: string, selector: string): Element {
	document.body.innerHTML = html;
	return document.querySelector(selector)!;
}

describe('isIgnoredScrollSource', () => {
	it('lists the ignored sources', () => {
		expect(IGNORED_SCROLL_SOURCES).toBe(
			'textarea, dialog, [role="dialog"], [role="alertdialog"], [aria-modal="true"]'
		);
	});

	it.each([
		['a textarea', '<textarea id="t"></textarea>'],
		['content in a modal', '<div aria-modal="true"><div id="t"></div></div>'],
		['content in a dialog element', '<dialog><div id="t"></div></dialog>'],
		['content in a role dialog (Popover)', '<div role="dialog"><div id="t"></div></div>'],
		['content in an alertdialog', '<div role="alertdialog"><div id="t"></div></div>']
	])('ignores %s', (_name, html) => {
		expect(isIgnoredScrollSource(el(html, '#t'))).toBe(true);
	});

	it.each([
		['a page scroll container', '<main><div id="t"></div></main>'],
		['a non-modal region', '<div aria-modal="false"><div id="t"></div></div>'],
		['an input', '<input id="t" />']
	])('follows %s', (_name, html) => {
		expect(isIgnoredScrollSource(el(html, '#t'))).toBe(false);
	});

	it('ignores content in an open popover where the engine knows :popover-open', () => {
		const t = el('<div id="p"><div id="t"></div></div>', '#t');
		const closest = t.closest.bind(t);
		t.closest = ((selector: string) =>
			selector === ':popover-open' ? document.getElementById('p') : closest(selector)) as typeof t.closest;
		expect(isIgnoredScrollSource(t)).toBe(true);
	});

	it('follows the element where the engine has no :popover-open selector', () => {
		const t = el('<div id="t"></div>', '#t');
		const closest = t.closest.bind(t);
		t.closest = ((selector: string) => {
			if (selector === ':popover-open') throw new SyntaxError('unknown pseudo-class');
			return closest(selector);
		}) as typeof t.closest;
		expect(isIgnoredScrollSource(t)).toBe(false);
	});
});

describe('ScrollRunTracker', () => {
	it('minimises after a run down of the threshold, per source', () => {
		const t = new ScrollRunTracker();
		const a = {} as EventTarget;
		const b = {} as EventTarget;
		t.start(a, 100);
		t.start(b, 1000);
		expect(t.step('onScrollDown', false, a, 110)).toBe(false);
		// b's position is not measured against a's run.
		expect(t.step('onScrollDown', false, b, 1010)).toBe(false);
		expect(t.step('onScrollDown', false, a, 124)).toBe(true);
	});

	it('starts a new source where it is first seen', () => {
		const t = new ScrollRunTracker();
		const s = {} as EventTarget;
		expect(t.step('onScrollDown', false, s, 500)).toBe(false);
		expect(t.size).toBe(1);
		expect(t.step('onScrollDown', false, s, 524)).toBe(true);
	});

	it('needs a whole new run after a restart', () => {
		const t = new ScrollRunTracker();
		const s = {} as EventTarget;
		t.start(s, 100);
		expect(t.step('onScrollDown', false, s, 200)).toBe(true);
		t.restart();
		expect(t.step('onScrollDown', false, s, 210)).toBe(false);
		expect(t.step('onScrollDown', false, s, 224)).toBe(true);
	});

	it('forgets every source on clear', () => {
		const t = new ScrollRunTracker();
		t.start({} as EventTarget, 1);
		t.start({} as EventTarget, 2);
		t.clear();
		expect(t.size).toBe(0);
	});

	it('drops element sources that left the document on the next scroll, and keeps the rest', () => {
		const t = new ScrollRunTracker();
		const gone = document.createElement('div');
		const kept = document.createElement('div');
		document.body.append(gone, kept);
		t.start(window, 0);
		t.start(gone, 0);
		t.start(kept, 0);
		gone.remove();
		expect(t.size).toBe(3);
		t.step('onScrollDown', false, window, 5);
		expect(t.size).toBe(2);
		// The detached element starts afresh if it ever scrolls again.
		document.body.append(gone);
		expect(t.step('onScrollDown', false, gone, 300)).toBe(false);
	});

	it('keeps the window, which is not a node', () => {
		const t = new ScrollRunTracker();
		t.start(window, 0);
		t.step('onScrollDown', false, {} as EventTarget, 0);
		expect(t.size).toBe(2);
	});

	it(`fuzz (fast-check seed ${FUZZ_SEED}): never keeps more sources than are connected plus non-nodes`, () => {
		fc.assert(
			fc.property(fc.array(fc.boolean(), { minLength: 1, maxLength: 30 }), (attached) => {
				document.body.innerHTML = '';
				const t = new ScrollRunTracker();
				const nodes = attached.map(() => document.createElement('div'));
				nodes.forEach((n) => document.body.append(n));
				nodes.forEach((n) => t.start(n, 0));
				nodes.forEach((n, i) => {
					if (!attached[i]) n.remove();
				});
				t.step('never', false, window, 0);
				expect(t.size).toBe(attached.filter(Boolean).length + 1);
			}),
			{ seed: FUZZ_SEED, numRuns: 200 }
		);
	});
});
