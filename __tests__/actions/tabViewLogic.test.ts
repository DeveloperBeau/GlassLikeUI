import { describe, it, expect } from 'vitest';
import {
	collapsedTabId,
	needsTabDock,
	rovingTabIndex,
	tabGroups,
	tabKeyTarget
} from '../../src/lib/actions/tabViewLogic';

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

describe('tabGroups', () => {
	it('splits search tabs from the rest, keeping the given order in each', () => {
		const tabs = [
			{ id: 'a' },
			{ id: 's1', role: 'search' as const },
			{ id: 'b' },
			{ id: 's2', role: 'search' as const }
		];
		const { main, search } = tabGroups(tabs);
		expect(main.map((t) => t.id)).toEqual(['a', 'b']);
		expect(search.map((t) => t.id)).toEqual(['s1', 's2']);
	});

	it('puts every tab in the main group when none is a search tab', () => {
		const tabs = [{ id: 'a' }, { id: 'b' }];
		expect(tabGroups(tabs)).toEqual({ main: tabs, search: [] });
	});

	it('handles no tabs', () => {
		expect(tabGroups([])).toEqual({ main: [], search: [] });
	});
});

describe('collapsedTabId', () => {
	it('keeps the selected main tab', () => {
		expect(collapsedTabId(['a', 'b'], 'b')).toBe('b');
	});

	it('falls back to the first main tab when a search tab or nothing is selected', () => {
		expect(collapsedTabId(['a', 'b'], 'search')).toBe('a');
		expect(collapsedTabId(['a', 'b'], '')).toBe('a');
	});

	it('is null with no main tabs', () => {
		expect(collapsedTabId([], 'search')).toBeNull();
	});
});

describe('needsTabDock', () => {
	it('is false only when there is no search tab, accessory or minimise behaviour', () => {
		expect(needsTabDock(false, false, false)).toBe(false);
		expect(needsTabDock(true, false, false)).toBe(true);
		expect(needsTabDock(false, true, false)).toBe(true);
		expect(needsTabDock(false, false, true)).toBe(true);
	});
});
