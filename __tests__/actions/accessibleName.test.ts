import { describe, it, expect, vi, afterEach } from 'vitest';
import fc from 'fast-check';
import {
	ariaLabelFor,
	hasAccessibleName,
	isDevelopment,
	nonEmpty,
	warnIfUnnamed
} from '../../src/lib/actions/accessibleName';

/**
 * IconButton wrote aria-label="" when given no label, so the button had no
 * name. These decide the attribute and when to warn.
 */

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe('nonEmpty', () => {
	it('keeps text and trims it', () => {
		expect(nonEmpty('Share')).toBe('Share');
		expect(nonEmpty('  Share ')).toBe('Share');
	});

	it.each([undefined, null, '', '   ', '\n\t'])('drops %j', (value) => {
		expect(nonEmpty(value)).toBeUndefined();
	});
});

describe('ariaLabelFor', () => {
	it('uses the label', () => {
		expect(ariaLabelFor({ label: 'Share' })).toBe('Share');
	});

	it('prefers aria-label over the label', () => {
		expect(ariaLabelFor({ label: 'Share', ariaLabel: 'Share this post' })).toBe('Share this post');
	});

	it('falls back to the label when aria-label is blank', () => {
		expect(ariaLabelFor({ label: 'Share', ariaLabel: ' ' })).toBe('Share');
	});

	it('leaves the attribute out when both are empty, never writing an empty name', () => {
		expect(ariaLabelFor({})).toBeUndefined();
		expect(ariaLabelFor({ label: '', ariaLabel: '' })).toBeUndefined();
	});

	it('ignores aria-labelledby, which is its own attribute', () => {
		expect(ariaLabelFor({ ariaLabelledby: 'title' })).toBeUndefined();
	});
});

describe('hasAccessibleName', () => {
	it.each([
		[{ label: 'Share' }, true],
		[{ ariaLabel: 'Share' }, true],
		[{ ariaLabelledby: 'heading' }, true],
		[{}, false],
		[{ label: '', ariaLabel: '  ', ariaLabelledby: '' }, false],
		[{ label: null, ariaLabel: null, ariaLabelledby: null }, false]
	])('%j is %s', (sources, expected) => {
		expect(hasAccessibleName(sources)).toBe(expected);
	});

	describe('fuzz (seed 1101)', () => {
		const text = fc.string({ maxLength: 12 });
		const source = fc.option(text, { nil: undefined });

		// Never accepts a name made only of space.
		it('is false whenever every source is blank', () => {
			const blank = fc.option(fc.stringMatching(/^\s*$/), { nil: undefined });
			fc.assert(
				fc.property(blank, blank, blank, (label, ariaLabel, ariaLabelledby) => {
					expect(hasAccessibleName({ label, ariaLabel, ariaLabelledby })).toBe(false);
				}),
				{ seed: 1101 }
			);
		});

		// Never rejects a source with any visible character.
		it('is true whenever any source has a visible character', () => {
			fc.assert(
				fc.property(source, source, source, (label, ariaLabel, ariaLabelledby) => {
					const expected = [label, ariaLabel, ariaLabelledby].some((s) => (s ?? '').trim() !== '');
					expect(hasAccessibleName({ label, ariaLabel, ariaLabelledby })).toBe(expected);
				}),
				{ seed: 1101 }
			);
		});
	});
});

describe('isDevelopment', () => {
	it('is on with no process, as in a browser bundle that does not define it', () => {
		vi.stubGlobal('process', undefined);
		expect(isDevelopment()).toBe(true);
	});

	it('is on in development and test', () => {
		vi.stubGlobal('process', { env: { NODE_ENV: 'development' } });
		expect(isDevelopment()).toBe(true);
		vi.stubGlobal('process', { env: {} });
		expect(isDevelopment()).toBe(true);
	});

	it('is off in production', () => {
		vi.stubGlobal('process', { env: { NODE_ENV: 'production' } });
		expect(isDevelopment()).toBe(false);
	});
});

describe('warnIfUnnamed', () => {
	it('warns once, naming the component and the props that fix it', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		expect(warnIfUnnamed('IconButton', { label: '' })).toBe(true);
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn).toHaveBeenCalledWith(
			'[glasslikeui] IconButton: the button has no accessible name. Pass label, aria-label or aria-labelledby.'
		);
	});

	it.each([{ label: 'Share' }, { ariaLabel: 'Share' }, { ariaLabelledby: 'heading' }])('stays quiet for %j', (sources) => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		expect(warnIfUnnamed('IconButton', sources)).toBe(false);
		expect(warn).not.toHaveBeenCalled();
	});

	it('stays quiet in production', () => {
		vi.stubGlobal('process', { env: { NODE_ENV: 'production' } });
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		expect(warnIfUnnamed('IconButton', {})).toBe(false);
		expect(warn).not.toHaveBeenCalled();
	});
});
