import { describe, it, expect } from 'vitest';
import {
	canCloseSheet,
	closeButtonLeads,
	grabberKeyTarget,
	initialDetentIndex,
	isAtScrollTop,
	sheetKeyAction,
	shouldReturnFocus
} from '../../src/lib/actions/sheetLogic';

describe('sheetKeyAction', () => {
	it('closes an open sheet on Escape', () => {
		expect(sheetKeyAction('Escape', true)).toBe('close');
	});

	it('keeps Tab inside an open sheet', () => {
		expect(sheetKeyAction('Tab', true)).toBe('trap');
	});

	it('ignores other keys on an open sheet', () => {
		for (const key of ['Enter', ' ', 'ArrowDown', 'Esc', 'escape', 'tab', '']) {
			expect(sheetKeyAction(key, true)).toBe('none');
		}
	});

	it('ignores every key on a closed sheet, Escape and Tab included', () => {
		for (const key of ['Escape', 'Tab', 'Enter']) expect(sheetKeyAction(key, false)).toBe('none');
	});
});

describe('canCloseSheet', () => {
	it('closes an open sheet that is not already closing', () => {
		expect(canCloseSheet(true, false)).toBe(true);
	});

	it('ignores a request while the sheet is closing', () => {
		expect(canCloseSheet(true, true)).toBe(false);
	});

	it('ignores a request on a closed sheet', () => {
		expect(canCloseSheet(false, false)).toBe(false);
		expect(canCloseSheet(false, true)).toBe(false);
	});
});

describe('initialDetentIndex', () => {
	it('opens at the initial detent', () => {
		expect(initialDetentIndex(['medium', 'large'], 'medium')).toBe(0);
		expect(initialDetentIndex(['medium', 'large'], 'large')).toBe(1);
		expect(initialDetentIndex(['small', 'medium', 'large'], 'large')).toBe(2);
	});

	it('opens at the first detent when the initial one is not offered', () => {
		expect(initialDetentIndex(['large'], 'medium')).toBe(0);
		expect(initialDetentIndex(['medium', 'large'], 'small')).toBe(0);
	});
});

describe('closeButtonLeads', () => {
	it('leads by default and for leading', () => {
		expect(closeButtonLeads(undefined)).toBe(true);
		expect(closeButtonLeads('leading')).toBe(true);
	});

	it('trails only for trailing', () => {
		expect(closeButtonLeads('trailing')).toBe(false);
	});
});

describe('isAtScrollTop', () => {
	it('is at the top at 0 and during an overscroll bounce above it', () => {
		expect(isAtScrollTop(0)).toBe(true);
		expect(isAtScrollTop(-12)).toBe(true);
	});

	it('is not at the top once scrolled, even by a fraction of a pixel', () => {
		expect(isAtScrollTop(0.5)).toBe(false);
		expect(isAtScrollTop(1)).toBe(false);
	});
});

describe('sheetKeyAction with a context', () => {
	it('keeps the modal behaviour when the context says modal', () => {
		expect(sheetKeyAction('Escape', true, { modal: true, focusInside: false })).toBe('close');
		expect(sheetKeyAction('Tab', true, { modal: true, focusInside: false })).toBe('trap');
	});

	it('defaults to modal with focus inside', () => {
		expect(sheetKeyAction('Escape', true, {})).toBe('close');
		expect(sheetKeyAction('Tab', true, {})).toBe('trap');
		expect(sheetKeyAction('Escape', true, { modal: false })).toBe('close');
	});

	it('never traps Tab in a non-modal sheet', () => {
		expect(sheetKeyAction('Tab', true, { modal: false, focusInside: true })).toBe('none');
		expect(sheetKeyAction('Tab', true, { modal: false, focusInside: false })).toBe('none');
	});

	it('closes a non-modal sheet on Escape only with focus inside it', () => {
		expect(sheetKeyAction('Escape', true, { modal: false, focusInside: true })).toBe('close');
		expect(sheetKeyAction('Escape', true, { modal: false, focusInside: false })).toBe('none');
	});

	it('ignores keys on a closed non-modal sheet', () => {
		expect(sheetKeyAction('Escape', false, { modal: false, focusInside: true })).toBe('none');
	});
});

describe('shouldReturnFocus', () => {
	it('always gives focus back from a modal sheet', () => {
		expect(shouldReturnFocus(true, true)).toBe(true);
		expect(shouldReturnFocus(true, false)).toBe(true);
	});

	it('gives focus back from a non-modal sheet only when focus is in it or nowhere', () => {
		expect(shouldReturnFocus(false, true)).toBe(true);
		expect(shouldReturnFocus(false, false)).toBe(false);
	});
});

describe('grabberKeyTarget', () => {
	it('grows one detent on ArrowUp, ArrowRight and PageUp', () => {
		for (const key of ['ArrowUp', 'ArrowRight', 'PageUp']) expect(grabberKeyTarget(key, 0, 3)).toBe(1);
	});

	it('shrinks one detent on ArrowDown, ArrowLeft and PageDown', () => {
		for (const key of ['ArrowDown', 'ArrowLeft', 'PageDown']) {
			expect(grabberKeyTarget(key, 2, 3)).toBe(1);
		}
	});

	it('stops at either end instead of wrapping', () => {
		expect(grabberKeyTarget('ArrowUp', 2, 3)).toBe(2);
		expect(grabberKeyTarget('ArrowDown', 0, 3)).toBe(0);
	});

	it('goes to the smallest on Home and the largest on End', () => {
		expect(grabberKeyTarget('Home', 2, 3)).toBe(0);
		expect(grabberKeyTarget('End', 0, 3)).toBe(2);
	});

	it('ignores other keys', () => {
		for (const key of ['Enter', ' ', 'Escape', 'Tab', 'arrowup', 'home', '']) {
			expect(grabberKeyTarget(key, 1, 3)).toBeNull();
		}
	});

	it('handles nothing when there are no detents', () => {
		for (const key of ['ArrowUp', 'ArrowDown', 'Home', 'End']) expect(grabberKeyTarget(key, 0, 0)).toBeNull();
	});
});

describe('initialDetentIndex with custom detents', () => {
	it('matches a custom detent by value', () => {
		const detents = ['medium', { fraction: 0.3 }, { height: 200 }] as const;
		expect(initialDetentIndex(detents, { fraction: 0.3 })).toBe(1);
		expect(initialDetentIndex(detents, { height: 200 })).toBe(2);
	});

	it('falls back to the first detent for a value not in the list', () => {
		expect(initialDetentIndex([{ fraction: 0.3 }, 'large'], { fraction: 0.4 })).toBe(0);
		expect(initialDetentIndex([{ height: 200 }, 'large'], { fraction: 200 })).toBe(0);
	});
});
