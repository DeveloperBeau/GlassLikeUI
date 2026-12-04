import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { isOutsidePress, popoverKeyAction, popoverPresentation } from '../../src/lib/actions/popoverLogic';

const FUZZ_SEED = 20261203;

describe('popoverLogic', () => {
	describe('popoverPresentation', () => {
		it('is a sheet below 600px and a popover from 600px', () => {
			expect(popoverPresentation(390)).toBe('sheet');
			expect(popoverPresentation(599)).toBe('sheet');
			expect(popoverPresentation(600)).toBe('popover');
		});

		it('keeps the popover on a compact width when asked', () => {
			expect(popoverPresentation(390, 'popover')).toBe('popover');
			expect(popoverPresentation(390, 'sheet')).toBe('sheet');
		});

		it(`fuzz (fast-check seed ${FUZZ_SEED}): a sheet only ever on a compact width with sheet adaptation`, () => {
			fc.assert(
				fc.property(fc.integer({ min: 0, max: 4000 }), fc.constantFrom('sheet' as const, 'popover' as const), (w, a) => {
					expect(popoverPresentation(w, a) === 'sheet').toBe(a === 'sheet' && w < 600);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});

	describe('popoverKeyAction', () => {
		it('closes on Escape in either presentation', () => {
			expect(popoverKeyAction('Escape', true, 'popover')).toBe('close');
			expect(popoverKeyAction('Escape', true, 'sheet')).toBe('close');
		});

		it('traps Tab only in the modal sheet', () => {
			expect(popoverKeyAction('Tab', true, 'sheet')).toBe('trap');
			expect(popoverKeyAction('Tab', true, 'popover')).toBeNull();
		});

		it('ignores a key something inside already handled', () => {
			expect(popoverKeyAction('Escape', true, 'popover', true)).toBeNull();
			expect(popoverKeyAction('Escape', true, 'sheet', true)).toBeNull();
			expect(popoverKeyAction('Tab', true, 'sheet', true)).toBeNull();
		});

		it('closes an anchored popover on Escape only with focus in the panel or on the source', () => {
			expect(popoverKeyAction('Escape', true, 'popover', false, true)).toBe('close');
			expect(popoverKeyAction('Escape', true, 'popover', false, false)).toBeNull();
		});

		it('closes the modal sheet on Escape wherever focus is', () => {
			expect(popoverKeyAction('Escape', true, 'sheet', false, false)).toBe('close');
			expect(popoverKeyAction('Tab', true, 'sheet', false, false)).toBe('trap');
		});

		it('ignores every key while closed and other keys while open', () => {
			expect(popoverKeyAction('Escape', false, 'popover')).toBeNull();
			expect(popoverKeyAction('Tab', false, 'sheet')).toBeNull();
			expect(popoverKeyAction('Enter', true, 'sheet')).toBeNull();
		});
	});

	describe('isOutsidePress', () => {
		const panel = document.createElement('div');
		const inner = document.createElement('span');
		panel.append(inner);
		const source = document.createElement('button');
		const elsewhere = document.createElement('p');

		it('is outside for a press on neither panel nor source', () => {
			expect(isOutsidePress(elsewhere, panel, source)).toBe(true);
			expect(isOutsidePress(elsewhere, undefined, null)).toBe(true);
		});

		it('is not outside for a press in the panel or on the source', () => {
			expect(isOutsidePress(inner, panel, source)).toBe(false);
			expect(isOutsidePress(source, panel, source)).toBe(false);
		});

		it('is not outside with no target', () => {
			expect(isOutsidePress(null, panel, source)).toBe(false);
		});
	});
});
