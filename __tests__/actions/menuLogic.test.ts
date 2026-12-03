import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
	MENU_ITEM_SELECTOR,
	MENU_SECTION_SIZES,
	activationCloses,
	menuItemState,
	menuKeyTarget,
	menuSectionSize,
	submenuKeyAction
} from '../../src/lib/actions/menuLogic';

const FUZZ_SEED = 20261203;

describe('menuLogic', () => {
	it('selects plain and checkable items', () => {
		expect(MENU_ITEM_SELECTOR).toBe('[role="menuitem"], [role="menuitemcheckbox"]');
	});

	describe('menuKeyTarget', () => {
		it('steps down and up, wrapping at either end', () => {
			expect(menuKeyTarget('ArrowDown', 0, 3)).toBe(1);
			expect(menuKeyTarget('ArrowDown', 2, 3)).toBe(0);
			expect(menuKeyTarget('ArrowUp', 1, 3)).toBe(0);
			expect(menuKeyTarget('ArrowUp', 0, 3)).toBe(2);
		});

		it('goes to the first or last item from no focused item', () => {
			expect(menuKeyTarget('ArrowDown', -1, 3)).toBe(0);
			expect(menuKeyTarget('ArrowUp', -1, 3)).toBe(2);
		});

		it('goes to the ends on Home and End', () => {
			expect(menuKeyTarget('Home', 2, 4)).toBe(0);
			expect(menuKeyTarget('End', 0, 4)).toBe(3);
		});

		it('ignores other keys and empty menus', () => {
			expect(menuKeyTarget('ArrowRight', 0, 3)).toBeNull();
			expect(menuKeyTarget('a', 0, 3)).toBeNull();
			expect(menuKeyTarget('ArrowDown', 0, 0)).toBeNull();
			expect(menuKeyTarget('Home', 0, -1)).toBeNull();
		});

		it(`fuzz (fast-check seed ${FUZZ_SEED}): every handled key lands in range, others are rejected`, () => {
			const handled = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
			fc.assert(
				fc.property(
					fc.oneof(fc.constantFrom(...handled), fc.string()),
					fc.integer({ min: 1, max: 50 }),
					fc.integer({ min: -1, max: 49 }),
					(key, count, raw) => {
						const index = Math.min(raw, count - 1);
						const next = menuKeyTarget(key, index, count);
						if (handled.includes(key)) {
							expect(next).not.toBeNull();
							expect(next).toBeGreaterThanOrEqual(0);
							expect(next).toBeLessThan(count);
						} else {
							expect(next).toBeNull();
						}
					}
				),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});

	describe('activationCloses', () => {
		it('closes for a plain enabled item', () => {
			expect(activationCloses({ disabled: null, haspopup: null })).toBe(true);
			expect(activationCloses({ disabled: 'false', haspopup: 'false' })).toBe(true);
		});

		it('stays open for a disabled item', () => {
			expect(activationCloses({ disabled: 'true', haspopup: null })).toBe(false);
		});

		it('stays open for an item that opens a submenu', () => {
			expect(activationCloses({ disabled: null, haspopup: 'menu' })).toBe(false);
			expect(activationCloses({ disabled: null, haspopup: 'true' })).toBe(false);
		});

		it('reads the state from the element attributes', () => {
			const el = document.createElement('button');
			expect(menuItemState(el)).toEqual({ disabled: null, haspopup: null });
			el.setAttribute('aria-disabled', 'true');
			el.setAttribute('aria-haspopup', 'menu');
			expect(menuItemState(el)).toEqual({ disabled: 'true', haspopup: 'menu' });
		});
	});

	describe('submenuKeyAction', () => {
		it('opens on ArrowRight and closes on ArrowLeft or Escape', () => {
			expect(submenuKeyAction('ArrowRight')).toBe('open');
			expect(submenuKeyAction('ArrowLeft')).toBe('close');
			expect(submenuKeyAction('Escape')).toBe('close');
		});

		it('swaps the arrows under right to left text', () => {
			expect(submenuKeyAction('ArrowLeft', true)).toBe('open');
			expect(submenuKeyAction('ArrowRight', true)).toBe('close');
			expect(submenuKeyAction('Escape', true)).toBe('close');
		});

		it('ignores other keys', () => {
			expect(submenuKeyAction('ArrowDown')).toBeNull();
			expect(submenuKeyAction('Enter')).toBeNull();
		});
	});

	describe('menuSectionSize', () => {
		it('lists the three sizes', () => {
			expect(MENU_SECTION_SIZES).toEqual(['small', 'medium', 'large']);
		});

		it('keeps a known size', () => {
			expect(menuSectionSize('small')).toBe('small');
			expect(menuSectionSize('medium')).toBe('medium');
			expect(menuSectionSize('large')).toBe('large');
		});

		it('falls back to large for an unknown or missing size', () => {
			expect(menuSectionSize(undefined)).toBe('large');
			expect(menuSectionSize('huge')).toBe('large');
			expect(menuSectionSize('')).toBe('large');
		});
	});
});
