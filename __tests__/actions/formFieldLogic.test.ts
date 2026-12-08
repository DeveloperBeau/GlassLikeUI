import { describe, it, expect, vi, afterEach } from 'vitest';
import fc from 'fast-check';
import {
	describedBy,
	fieldHint,
	fieldKeyAction,
	fieldLabelProblems,
	hasOption,
	pickerOptionProblems,
	readsAs,
	searchLandmarkName,
	showsClearButton,
	showsHintOverlay,
	warnFormField
} from '../../src/lib/actions/formFieldLogic';

const FUZZ_SEED = 20261207;

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe('describedBy', () => {
	it('joins the ids that are there, in order', () => {
		expect(describedBy(['a-error', 'a-help'])).toBe('a-error a-help');
	});

	it('leaves out missing ids', () => {
		expect(describedBy([undefined, 'a-help'])).toBe('a-help');
		expect(describedBy(['a-error', false, null, ''])).toBe('a-error');
	});

	it('is undefined with no ids, so the attribute is left out', () => {
		expect(describedBy([])).toBeUndefined();
		expect(describedBy([undefined, false, null, ''])).toBeUndefined();
	});
});

describe('showsClearButton', () => {
	const on = { clearable: true, disabled: false, readonly: false };

	it('shows for a clearable field with text', () => {
		expect(showsClearButton('a', on)).toBe(true);
	});

	it('hides when the field is empty', () => {
		expect(showsClearButton('', on)).toBe(false);
	});

	it('hides when the field is not clearable, disabled or read only', () => {
		expect(showsClearButton('a', { ...on, clearable: false })).toBe(false);
		expect(showsClearButton('a', { ...on, disabled: true })).toBe(false);
		expect(showsClearButton('a', { ...on, readonly: true })).toBe(false);
	});

	it('shows for text that is only spaces, which the user can still clear', () => {
		expect(showsClearButton('  ', on)).toBe(true);
	});
});

describe('fieldKeyAction', () => {
	it('submits on Enter', () => {
		expect(fieldKeyAction('Enter', 'x', false, false)).toBe('submit');
		expect(fieldKeyAction('Enter', '', false, true)).toBe('submit');
	});

	it('clears on Escape only when asked and there is text', () => {
		expect(fieldKeyAction('Escape', 'x', false, true)).toBe('clear');
		expect(fieldKeyAction('Escape', '', false, true)).toBeNull();
		expect(fieldKeyAction('Escape', 'x', false, false)).toBeNull();
	});

	it('does nothing while an input method is composing', () => {
		expect(fieldKeyAction('Enter', 'x', true, true)).toBeNull();
		expect(fieldKeyAction('Escape', 'x', true, true)).toBeNull();
	});

	it('ignores other keys', () => {
		for (const key of ['a', ' ', 'Tab', 'ArrowUp', 'Backspace']) expect(fieldKeyAction(key, 'x', false, true)).toBeNull();
	});
});

describe('hasOption', () => {
	const options = [
		{ value: 'a', label: 'A' },
		{ value: 'b', label: 'B', disabled: true }
	];

	it('finds an option with the value, disabled ones included', () => {
		expect(hasOption(options, 'a')).toBe(true);
		expect(hasOption(options, 'b')).toBe(true);
	});

	it('finds nothing for another value', () => {
		expect(hasOption(options, 'c')).toBe(false);
		expect(hasOption(options, '')).toBe(false);
		expect(hasOption([], 'a')).toBe(false);
	});
});

describe('fieldLabelProblems', () => {
	it('is happy with a label', () => {
		expect(fieldLabelProblems('Name')).toEqual([]);
	});

	it('reports an empty or blank label', () => {
		expect(fieldLabelProblems('')).toEqual(['the label is empty, so the control has no accessible name']);
		expect(fieldLabelProblems('   ')).toHaveLength(1);
	});

	it('reports a missing label from untyped code', () => {
		expect(fieldLabelProblems(undefined as unknown as string)).toHaveLength(1);
	});
});

describe('pickerOptionProblems', () => {
	it('is happy with unique, labelled options', () => {
		expect(pickerOptionProblems([{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }])).toEqual([]);
	});

	it('reports a repeated value once', () => {
		expect(
			pickerOptionProblems([
				{ value: 'a', label: 'A' },
				{ value: 'a', label: 'Again' },
				{ value: 'a', label: 'Once more' }
			])
		).toEqual(['the value "a" is used by more than one option; only the first can be chosen']);
	});

	it('reports an option with no label', () => {
		expect(pickerOptionProblems([{ value: 'a', label: ' ' }])).toEqual(['an option has an empty label, so it has no accessible name']);
	});

	it('reports one empty label among good ones', () => {
		expect(pickerOptionProblems([{ value: 'a', label: 'A' }, { value: 'b', label: '' }])).toEqual([
			'an option has an empty label, so it has no accessible name'
		]);
	});

	it('reports an empty list', () => {
		expect(pickerOptionProblems([])).toEqual(['there are no options to choose from']);
	});
});

describe('warnFormField', () => {
	it('writes each problem, naming the component', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		warnFormField('Picker', ['one', 'two']);
		expect(warn.mock.calls).toEqual([['[glasslikeui] Picker: one.'], ['[glasslikeui] Picker: two.']]);
	});

	it('writes nothing with no problems', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		warnFormField('Picker', []);
		expect(warn).not.toHaveBeenCalled();
	});

	it('writes nothing in a production build', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		vi.stubGlobal('process', { env: { NODE_ENV: 'production' } });
		warnFormField('Picker', ['one']);
		expect(warn).not.toHaveBeenCalled();
	});
});

describe('readsAs', () => {
	it('matches text a screen reader speaks the same', () => {
		expect(readsAs('Search mail', 'Search mail')).toBe(true);
		expect(readsAs('  search   MAIL ', 'Search mail')).toBe(true);
		expect(readsAs('Search\tmail', 'Search\nmail')).toBe(true);
	});

	it('tells different words apart', () => {
		expect(readsAs('Search mail', 'Search mails')).toBe(false);
		expect(readsAs('Search mail', 'Searchmail')).toBe(false);
		expect(readsAs('Search', '')).toBe(false);
	});

	it('reads missing text from untyped code as silence', () => {
		expect(readsAs(undefined, '')).toBe(true);
		expect(readsAs(null, '  ')).toBe(true);
		expect(readsAs(undefined, 'Search')).toBe(false);
	});
});

describe('fieldHint', () => {
	it('draws a hint that repeats the label, so it is not read twice', () => {
		expect(fieldHint('Search mail', 'Search mail')).toEqual({ placeholder: undefined, overlay: 'Search mail' });
		expect(fieldHint('Search mail', ' search MAIL')).toEqual({ placeholder: undefined, overlay: ' search MAIL' });
	});

	it('keeps a distinct hint as a real placeholder', () => {
		expect(fieldHint('Search mail', 'Names, places')).toEqual({ placeholder: 'Names, places', overlay: undefined });
	});

	it('shows nothing for a missing or blank hint', () => {
		const none = { placeholder: undefined, overlay: undefined };
		expect(fieldHint('Search', undefined)).toStrictEqual(none);
		expect(fieldHint('Search', null)).toStrictEqual(none);
		expect(fieldHint('Search', '')).toStrictEqual(none);
		expect(fieldHint('Search', '   ')).toStrictEqual(none);
	});

	it('copes with a missing label from untyped code, keeping the hint', () => {
		expect(fieldHint(undefined as unknown as string, 'Find')).toEqual({ placeholder: 'Find', overlay: undefined });
	});
});

describe('showsHintOverlay', () => {
	const hint = { placeholder: undefined, overlay: 'Search' };

	it('draws the overlay only while the field is empty', () => {
		expect(showsHintOverlay(hint, { value: '' })).toBe(true);
		expect(showsHintOverlay(hint, { value: 'a' })).toBe(false);
		expect(showsHintOverlay(hint, { value: ' ' })).toBe(false);
	});

	it('draws nothing without an overlay', () => {
		expect(showsHintOverlay({ placeholder: 'Find', overlay: undefined }, { value: '' })).toBe(false);
	});

	it('hides over text a number field cannot read, which leaves the value empty', () => {
		expect(showsHintOverlay(hint, { value: '', badInput: true })).toBe(false);
		expect(showsHintOverlay(hint, { value: '', badInput: false })).toBe(true);
	});

	it('hides the hint for text a form reset puts back, before the binding has it', () => {
		expect(showsHintOverlay(hint, { value: '', resetTo: 'tea' })).toBe(false);
		expect(showsHintOverlay(hint, { value: 'typed', resetTo: undefined })).toBe(false);
	});

	it('never draws the hint for a pending reset to empty, which may yet be cancelled', () => {
		expect(showsHintOverlay(hint, { value: 'typed', resetTo: '' })).toBe(false);
		expect(showsHintOverlay(hint, { value: '', resetTo: '' })).toBe(true);
	});
});

describe('searchLandmarkName', () => {
	it('is unnamed by default, as the field inside names it', () => {
		expect(searchLandmarkName('Search mail', undefined)).toBeUndefined();
		expect(searchLandmarkName('Search mail', null)).toBeUndefined();
		expect(searchLandmarkName('Search mail', '')).toBeUndefined();
		expect(searchLandmarkName('Search mail', '  ')).toBeUndefined();
	});

	it('takes a distinct landmark label', () => {
		expect(searchLandmarkName('Search mail', 'Mail')).toBe('Mail');
		expect(searchLandmarkName(undefined as unknown as string, 'Mail')).toBe('Mail');
	});

	it('drops a landmark label that repeats the field name', () => {
		expect(searchLandmarkName('Search mail', 'Search mail')).toBeUndefined();
		expect(searchLandmarkName('Search mail', 'search  MAIL ')).toBeUndefined();
	});
});

describe(`form field fuzz (seed ${FUZZ_SEED})`, () => {
	const words = fc.array(fc.constantFrom('search', 'Mail', 'the', 'CONTROLS', 'a'), { minLength: 1, maxLength: 4 });
	const spacing = fc.constantFrom(' ', '  ', '\t', '\n');
	const respaced = (parts: string[], gap: string, pad: string) => pad + parts.join(gap) + pad;

	it('never lets a hint that reads as the label become a placeholder', () => {
		fc.assert(
			fc.property(words, spacing, spacing, fc.boolean(), (parts, gap, pad, upper) => {
				const label = parts.join(' ');
				const placeholder = respaced(parts, gap, pad);
				const hint = fieldHint(label, upper ? placeholder.toUpperCase() : placeholder);
				return hint.placeholder === undefined && hint.overlay !== undefined;
			}),
			{ seed: FUZZ_SEED, numRuns: 300 }
		);
	});

	it('never drops a hint with different words: it stays a real placeholder', () => {
		fc.assert(
			fc.property(words, words, (a, b) => {
				fc.pre(a.join(' ').toLowerCase() !== b.join(' ').toLowerCase());
				const hint = fieldHint(a.join(' '), b.join(' '));
				return hint.placeholder === b.join(' ') && hint.overlay === undefined;
			}),
			{ seed: FUZZ_SEED, numRuns: 300 }
		);
	});

	it('never names the landmark with the field name, and keeps any other name', () => {
		fc.assert(
			fc.property(words, words, spacing, (a, b, gap) => {
				const label = a.join(' ');
				const same = searchLandmarkName(label, respaced(a, gap, gap).toUpperCase());
				const other = b.join(' ');
				const distinct = searchLandmarkName(label, other);
				return same === undefined && (readsAs(label, other) ? distinct === undefined : distinct === other);
			}),
			{ seed: FUZZ_SEED, numRuns: 300 }
		);
	});

	it('never shows the clear button on an empty, disabled or read only field', () => {
		fc.assert(
			fc.property(fc.string(), fc.boolean(), fc.boolean(), fc.boolean(), (value, clearable, disabled, readonly) => {
				const shown = showsClearButton(value, { clearable, disabled, readonly });
				return shown === (clearable && !disabled && !readonly && value.length > 0);
			}),
			{ seed: FUZZ_SEED, numRuns: 300 }
		);
	});

	it('describes by every non-empty id and nothing else', () => {
		fc.assert(
			fc.property(fc.array(fc.option(fc.stringMatching(/^[a-z][a-z0-9-]{0,8}$/), { nil: undefined })), (ids) => {
				const present = ids.filter((id): id is string => !!id);
				const result = describedBy(ids);
				return present.length === 0 ? result === undefined : result === present.join(' ');
			}),
			{ seed: FUZZ_SEED, numRuns: 300 }
		);
	});
});
