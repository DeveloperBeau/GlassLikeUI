import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
	badgeDisplay,
	badgeSpokenText,
	DEFAULT_BADGE_MAX,
	DEFAULT_DOT_BADGE_LABEL
} from '../../src/lib/constants/badge';

const FUZZ_SEED = 20261203;

describe('badgeDisplay', () => {
	it('shows a count as its digits', () => {
		expect(badgeDisplay(1)).toEqual({ kind: 'text', text: '1' });
		expect(badgeDisplay(42)).toEqual({ kind: 'text', text: '42' });
		expect(badgeDisplay(99)).toEqual({ kind: 'text', text: '99' });
	});

	it('caps a count above 99 as 99+', () => {
		expect(DEFAULT_BADGE_MAX).toBe(99);
		expect(badgeDisplay(100)).toEqual({ kind: 'text', text: '99+' });
		expect(badgeDisplay(12345)).toEqual({ kind: 'text', text: '99+' });
	});

	it('uses a caller cap', () => {
		expect(badgeDisplay(9, 9)).toEqual({ kind: 'text', text: '9' });
		expect(badgeDisplay(10, 9)).toEqual({ kind: 'text', text: '9+' });
		expect(badgeDisplay(999, 999)).toEqual({ kind: 'text', text: '999' });
		expect(badgeDisplay(1000, 999)).toEqual({ kind: 'text', text: '999+' });
		expect(badgeDisplay(5, 1)).toEqual({ kind: 'text', text: '1+' });
		expect(badgeDisplay(1, 1)).toEqual({ kind: 'text', text: '1' });
	});

	it('rounds a fractional cap down', () => {
		expect(badgeDisplay(10, 9.9)).toEqual({ kind: 'text', text: '9+' });
	});

	it('falls back to 99 for a cap below 1 or not a number', () => {
		for (const max of [0, 0.5, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(badgeDisplay(150, max)).toEqual({ kind: 'text', text: '99+' });
			expect(badgeDisplay(50, max)).toEqual({ kind: 'text', text: '50' });
		}
	});

	it('rounds a fractional count down', () => {
		expect(badgeDisplay(3.7)).toEqual({ kind: 'text', text: '3' });
		expect(badgeDisplay(1.2)).toEqual({ kind: 'text', text: '1' });
	});

	it('hides a count below 1, as a zero badge does on iOS', () => {
		for (const n of [0, 0.99, -1, -100]) expect(badgeDisplay(n)).toEqual({ kind: 'hidden' });
	});

	it('hides a count that is not a finite number', () => {
		for (const n of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
			expect(badgeDisplay(n)).toEqual({ kind: 'hidden' });
		}
	});

	it('shows a text trimmed and hides an empty one', () => {
		expect(badgeDisplay('New')).toEqual({ kind: 'text', text: 'New' });
		expect(badgeDisplay('  Beta ')).toEqual({ kind: 'text', text: 'Beta' });
		expect(badgeDisplay('')).toEqual({ kind: 'hidden' });
		expect(badgeDisplay('   ')).toEqual({ kind: 'hidden' });
	});

	it('shows a text as given, without a cap', () => {
		expect(badgeDisplay('1000', 9)).toEqual({ kind: 'text', text: '1000' });
	});

	it('is a dot for true and hidden for false, null and undefined', () => {
		expect(badgeDisplay(true)).toEqual({ kind: 'dot' });
		expect(badgeDisplay(false)).toEqual({ kind: 'hidden' });
		expect(badgeDisplay(null)).toEqual({ kind: 'hidden' });
		expect(badgeDisplay(undefined)).toEqual({ kind: 'hidden' });
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		it('never shows a count the caller did not give, and never hides a positive one', () => {
			fc.assert(
				fc.property(fc.double({ noNaN: false }), fc.integer({ min: 1, max: 10000 }), (n, max) => {
					const d = badgeDisplay(n, max);
					if (!Number.isFinite(n) || n < 1) return d.kind === 'hidden';
					if (d.kind !== 'text') return false;
					const whole = Math.floor(n);
					return whole > max ? d.text === `${max}+` : d.text === String(whole);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('shows every non blank text and hides every blank one', () => {
			fc.assert(
				fc.property(fc.string(), (s) => {
					const d = badgeDisplay(s);
					const t = s.trim();
					return t === '' ? d.kind === 'hidden' : d.kind === 'text' && d.text === t;
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});
});

describe('badgeSpokenText', () => {
	it('reads the caller label first', () => {
		expect(badgeSpokenText({ kind: 'text', text: '3' }, '3 unread')).toBe('3 unread');
		expect(badgeSpokenText({ kind: 'dot' }, 'Updates')).toBe('Updates');
	});

	it('reads the shown text when there is no label', () => {
		expect(badgeSpokenText({ kind: 'text', text: '99+' })).toBe('99+');
		expect(badgeSpokenText({ kind: 'text', text: '7' }, '   ')).toBe('7');
	});

	it('reads New for a dot with no label', () => {
		expect(DEFAULT_DOT_BADGE_LABEL).toBe('New');
		expect(badgeSpokenText({ kind: 'dot' })).toBe('New');
		expect(badgeSpokenText({ kind: 'dot' }, '')).toBe('New');
	});

	it('trims the caller label', () => {
		expect(badgeSpokenText({ kind: 'dot' }, '  Updates  ')).toBe('Updates');
	});

	it('reads nothing for a hidden badge, even with a label', () => {
		expect(badgeSpokenText({ kind: 'hidden' })).toBe('');
		expect(badgeSpokenText({ kind: 'hidden' }, '3 unread')).toBe('');
	});
});
