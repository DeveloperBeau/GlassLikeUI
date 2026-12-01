import { describe, it, expect, vi, afterEach } from 'vitest';
import { findScrollableAncestor } from '../../src/lib/actions/dragSnapMath';

/**
 * Every drag asks which ancestor scrolls. Reading an element's computed style
 * is far dearer than reading its scroll height, so it is asked only of the
 * elements that have something to scroll.
 */

afterEach(() => {
	vi.restoreAllMocks();
	document.body.innerHTML = '';
});

/** outer > middle > inner > leaf, with the named elements taller than their box. */
function nest(overflowing: Record<string, string>) {
	document.body.innerHTML =
		'<div id="stop"><div id="outer"><div id="middle"><div id="inner"><span id="leaf"></span></div></div></div></div>';
	for (const [id, overflowY] of Object.entries(overflowing)) {
		const element = document.getElementById(id)!;
		element.style.overflowY = overflowY;
		Object.defineProperty(element, 'scrollHeight', { value: 500, configurable: true });
		Object.defineProperty(element, 'clientHeight', { value: 100, configurable: true });
	}
	const read = vi.spyOn(window, 'getComputedStyle');
	const find = () =>
		findScrollableAncestor(document.getElementById('leaf'), document.getElementById('stop')!);
	return { read, find, asked: () => read.mock.calls.map(([element]) => (element as Element).id) };
}

describe('findScrollableAncestor', () => {
	it('reads no computed style when nothing has anything to scroll', () => {
		const { find, asked } = nest({});
		expect(find()).toBeNull();
		expect(asked()).toEqual([]);
	});

	it.each(['auto', 'scroll'])('finds an overflowing ancestor set to %s', (overflowY) => {
		const { find, asked } = nest({ middle: overflowY });
		expect(find()?.id).toBe('middle');
		expect(asked()).toEqual(['middle']);
	});

	it('passes an overflowing ancestor that does not scroll', () => {
		const { find, asked } = nest({ inner: 'hidden', outer: 'auto' });
		expect(find()?.id).toBe('outer');
		expect(asked()).toEqual(['inner', 'outer']);
	});

	it('passes a scroller whose content only just fits', () => {
		const { find } = nest({ middle: 'auto' });
		Object.defineProperty(document.getElementById('middle')!, 'scrollHeight', { value: 100 });
		expect(find()).toBeNull();
	});
});
