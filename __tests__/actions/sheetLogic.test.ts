import { describe, it, expect } from 'vitest';
import {
	canCloseSheet,
	closeButtonLeads,
	initialDetentIndex,
	isAtScrollTop,
	sheetKeyAction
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
