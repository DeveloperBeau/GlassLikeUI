import { describe, it, expect } from 'vitest';
import { rovingTabIndex, tabKeyTarget } from '../../src/lib/actions/tabViewLogic';

describe('tabKeyTarget', () => {
	it('steps forward with ArrowRight and wraps from the last tab to the first', () => {
		expect(tabKeyTarget('ArrowRight', 0, 3)).toBe(1);
		expect(tabKeyTarget('ArrowRight', 1, 3)).toBe(2);
		expect(tabKeyTarget('ArrowRight', 2, 3)).toBe(0);
	});

	it('steps back with ArrowLeft and wraps from the first tab to the last', () => {
		expect(tabKeyTarget('ArrowLeft', 2, 3)).toBe(1);
		expect(tabKeyTarget('ArrowLeft', 1, 3)).toBe(0);
		expect(tabKeyTarget('ArrowLeft', 0, 3)).toBe(2);
	});

	it('swaps the arrows under right to left text', () => {
		expect(tabKeyTarget('ArrowLeft', 0, 3, true)).toBe(1);
		expect(tabKeyTarget('ArrowLeft', 2, 3, true)).toBe(0);
		expect(tabKeyTarget('ArrowRight', 0, 3, true)).toBe(2);
		expect(tabKeyTarget('ArrowRight', 2, 3, true)).toBe(1);
	});

	it('goes to the first tab on Home and the last on End', () => {
		expect(tabKeyTarget('Home', 2, 4)).toBe(0);
		expect(tabKeyTarget('End', 0, 4)).toBe(3);
		expect(tabKeyTarget('Home', 2, 4, true)).toBe(0);
		expect(tabKeyTarget('End', 0, 4, true)).toBe(3);
	});

	it('ignores keys the tab list does not handle', () => {
		for (const key of ['ArrowUp', 'ArrowDown', 'Enter', ' ', 'Tab', 'arrowright', 'home', '']) {
			expect(tabKeyTarget(key, 1, 3)).toBeNull();
		}
	});

	it('handles nothing when there are no tabs', () => {
		for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
			expect(tabKeyTarget(key, 0, 0)).toBeNull();
		}
	});

	it('stays on a lone tab', () => {
		expect(tabKeyTarget('ArrowRight', 0, 1)).toBe(0);
		expect(tabKeyTarget('ArrowLeft', 0, 1)).toBe(0);
		expect(tabKeyTarget('End', 0, 1)).toBe(0);
	});
});

describe('rovingTabIndex', () => {
	it('is the selected tab', () => {
		expect(rovingTabIndex(['a', 'b', 'c'], 'c')).toBe(2);
		expect(rovingTabIndex(['a', 'b', 'c'], 'a')).toBe(0);
	});

	it('falls back to the first tab when none is selected', () => {
		expect(rovingTabIndex(['a', 'b', 'c'], 'nope')).toBe(0);
		expect(rovingTabIndex([], '')).toBe(0);
	});
});
