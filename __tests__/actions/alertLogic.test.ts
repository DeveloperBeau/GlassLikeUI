import { describe, it, expect, vi, afterEach } from 'vitest';
import fc from 'fast-check';
import type { AlertAction } from '../../src/lib/constants/alertAction';
import {
	DEFAULT_ALERT_ACTIONS,
	LONG_ACTION_LABEL,
	actionSheetDismissal,
	actionSheetGroups,
	alertActionProblems,
	alertLayout,
	escapeActionIndex,
	initialFocusIndex,
	actionSheetFocusIndex,
	submitActionIndex,
	warnAlertActions
} from '../../src/lib/actions/alertLogic';

const FUZZ_SEED = 20261204;

const ok: AlertAction = { label: 'OK' };
const cancel: AlertAction = { label: 'Cancel', role: 'cancel' };
const del: AlertAction = { label: 'Delete', role: 'destructive' };
const save: AlertAction = { label: 'Save', preferred: true };

afterEach(() => vi.restoreAllMocks());

describe('alertLogic', () => {
	it('stacks labels longer than 14 characters', () => {
		expect(LONG_ACTION_LABEL).toBe(14);
	});

	it('falls back to a single frozen OK action', () => {
		expect(DEFAULT_ALERT_ACTIONS).toEqual([{ label: 'OK' }]);
		expect(Object.isFrozen(DEFAULT_ALERT_ACTIONS)).toBe(true);
	});

	describe('alertLayout', () => {
		it('puts one button in a row', () => {
			expect(alertLayout([ok])).toEqual({ axis: 'horizontal', order: [0] });
		});

		it('puts two short buttons in a row with cancel leading', () => {
			expect(alertLayout([del, cancel])).toEqual({ axis: 'horizontal', order: [1, 0] });
			expect(alertLayout([cancel, del])).toEqual({ axis: 'horizontal', order: [0, 1] });
		});

		it('keeps the given order of two buttons with no cancel', () => {
			expect(alertLayout([save, del])).toEqual({ axis: 'horizontal', order: [0, 1] });
		});

		it('stacks three buttons with cancel last', () => {
			expect(alertLayout([cancel, save, del])).toEqual({ axis: 'vertical', order: [1, 2, 0] });
		});

		it('stacks three buttons in order when none cancels', () => {
			expect(alertLayout([save, ok, del])).toEqual({ axis: 'vertical', order: [0, 1, 2] });
		});

		it('stacks two buttons when a label is too long to share the row', () => {
			const long = { label: 'Delete Everything' };
			expect(long.label.length).toBe(17);
			expect(alertLayout([cancel, long])).toEqual({ axis: 'vertical', order: [1, 0] });
		});

		it('keeps a 14 character label in the row', () => {
			expect(alertLayout([cancel, { label: 'Fourteen chars' }]).axis).toBe('horizontal');
			expect(alertLayout([cancel, { label: 'Fifteen  chars!' }]).axis).toBe('vertical');
		});

		it('stacks a single long button', () => {
			expect(alertLayout([{ label: 'A very long label here' }]).axis).toBe('vertical');
		});

		it('treats only the first cancel as cancel', () => {
			const second = { label: 'Close', role: 'cancel' as const };
			expect(alertLayout([cancel, save, second])).toEqual({ axis: 'vertical', order: [1, 2, 0] });
		});

		it('returns an empty row for no actions', () => {
			// every() over no labels is true, so no actions make a row with no buttons.
			expect(alertLayout([])).toEqual({ axis: 'horizontal', order: [] });
		});
	});

	describe('escapeActionIndex', () => {
		it('runs the cancel action', () => {
			expect(escapeActionIndex([del, cancel])).toBe(1);
		});

		it('runs the only action of a one button alert', () => {
			expect(escapeActionIndex([ok])).toBe(0);
		});

		it('does nothing when two or more actions have no cancel', () => {
			expect(escapeActionIndex([save, del])).toBeNull();
		});

		it('does nothing with no actions', () => {
			expect(escapeActionIndex([])).toBeNull();
		});

		it('never runs a disabled cancel or single action', () => {
			expect(escapeActionIndex([del, { ...cancel, disabled: true }])).toBeNull();
			expect(escapeActionIndex([{ ...ok, disabled: true }])).toBeNull();
		});
	});

	describe('initialFocusIndex', () => {
		it('prefers the cancel action', () => {
			expect(initialFocusIndex([save, del, cancel])).toBe(2);
		});

		it('takes the first non destructive action when there is no cancel', () => {
			expect(initialFocusIndex([del, save])).toBe(1);
		});

		it('takes a destructive action when it is the only enabled one', () => {
			expect(initialFocusIndex([{ ...save, disabled: true }, del])).toBe(1);
		});

		it('skips a disabled cancel', () => {
			expect(initialFocusIndex([del, save, { ...cancel, disabled: true }])).toBe(1);
		});

		it('skips a hidden cancel for the least destructive visible action', () => {
			expect(initialFocusIndex([cancel, del, save], true)).toBe(2);
			expect(initialFocusIndex([cancel, save, del], true)).toBe(1);
		});

		it('focuses the dialog itself, not a destructive action or the hidden cancel, when no visible action is safe', () => {
			// The common "Delete Photo, Cancel" sheet: one Return must not delete,
			// and the sheet opens as iOS draws it, with Cancel out of sight.
			expect(initialFocusIndex([del, cancel], true)).toBeNull();
			expect(initialFocusIndex([cancel, del, { ...del, label: 'Delete All' }], true)).toBeNull();
		});

		it('never takes a destructive action when the cancel is hidden, even with nothing else enabled', () => {
			expect(initialFocusIndex([{ ...cancel, disabled: true }, del], true)).toBeNull();
			expect(initialFocusIndex([del], true)).toBeNull();
		});

		it('never takes the hidden cancel, even when it is the only enabled action', () => {
			expect(initialFocusIndex([cancel], true)).toBeNull();
			expect(initialFocusIndex([cancel, { ...save, disabled: true }], true)).toBeNull();
		});

		it('skips a disabled safe action when the cancel is hidden', () => {
			expect(initialFocusIndex([{ ...save, disabled: true }, del, save, cancel], true)).toBe(2);
		});

		it('still prefers the cancel action when it is drawn', () => {
			expect(initialFocusIndex([del, save, cancel], false)).toBe(2);
		});

		it('returns null when nothing can take focus', () => {
			expect(initialFocusIndex([], true)).toBeNull();
			expect(initialFocusIndex([])).toBeNull();
			expect(initialFocusIndex([{ ...ok, disabled: true }])).toBeNull();
		});
	});

	describe('actionSheetFocusIndex', () => {
		it('focuses Cancel in the centred form, where it is drawn', () => {
			expect(actionSheetFocusIndex([del, save, cancel], false)).toBe(2);
		});

		it('focuses the sheet, not the only action, when that action is destructive', () => {
			// An unanchored sheet with only "Delete": one Return must not delete.
			expect(actionSheetFocusIndex([del], false)).toBeNull();
			expect(actionSheetFocusIndex([del, { ...del, label: 'Delete All' }], false)).toBeNull();
		});

		it('focuses the sheet when Cancel is disabled and every other action is destructive', () => {
			expect(actionSheetFocusIndex([{ ...cancel, disabled: true }, del], false)).toBeNull();
			expect(actionSheetFocusIndex([{ ...save, disabled: true }, del], false)).toBeNull();
		});

		it('still takes a safe action when there is no Cancel', () => {
			expect(actionSheetFocusIndex([del, save], false)).toBe(1);
		});

		it('follows the anchored rules when Cancel is hidden', () => {
			expect(actionSheetFocusIndex([cancel, del, save], true)).toBe(2);
			expect(actionSheetFocusIndex([del, cancel], true)).toBeNull();
		});

		it('returns null when nothing can take focus', () => {
			expect(actionSheetFocusIndex([], false)).toBeNull();
			expect(actionSheetFocusIndex([{ ...ok, disabled: true }], false)).toBeNull();
		});
	});

	describe('submitActionIndex', () => {
		it('returns the first enabled preferred action', () => {
			expect(submitActionIndex([cancel, save])).toBe(1);
			expect(submitActionIndex([save, cancel])).toBe(0);
			expect(submitActionIndex([{ ...save, disabled: true }, { label: 'B', preferred: true }])).toBe(1);
		});

		it('returns null with no preferred action', () => {
			expect(submitActionIndex([cancel, ok])).toBeNull();
			expect(submitActionIndex([{ ...save, disabled: true }])).toBeNull();
		});
	});

	describe('actionSheetGroups', () => {
		it('splits the cancel action from the rest', () => {
			expect(actionSheetGroups([cancel, save, del])).toEqual({ main: [1, 2], cancel: 0 });
		});

		it('has no cancel group when no action cancels', () => {
			expect(actionSheetGroups([save, del])).toEqual({ main: [0, 1], cancel: null });
		});
	});

	describe('actionSheetDismissal', () => {
		it('runs the cancel action', () => {
			expect(actionSheetDismissal([save, cancel])).toBe(1);
			expect(actionSheetDismissal([cancel])).toBe(0);
		});

		it('closes when there is no cancel action, even with one action', () => {
			expect(actionSheetDismissal([save])).toBe('close');
			expect(actionSheetDismissal([])).toBe('close');
		});

		it('does nothing while the cancel action is disabled', () => {
			expect(actionSheetDismissal([save, { ...cancel, disabled: true }])).toBeNull();
		});
	});

	describe('alertActionProblems and warnAlertActions', () => {
		it('finds nothing wrong with a well formed list', () => {
			expect(alertActionProblems([save, cancel])).toEqual([]);
			expect(alertActionProblems([])).toEqual([]);
		});

		it('flags a second cancel action', () => {
			expect(alertActionProblems([cancel, { label: 'Close', role: 'cancel' }])).toEqual([
				'more than one action has role "cancel"; only the first is treated as cancel'
			]);
		});

		it('flags an empty or blank label', () => {
			const message = 'an action has an empty label, so its button has no accessible name';
			expect(alertActionProblems([{ label: '' }])).toEqual([message]);
			expect(alertActionProblems([{ label: '   ' }])).toEqual([message]);
		});

		it('warns once per problem, naming the component, and never throws', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			expect(() => warnAlertActions('Alert', [cancel, { ...cancel }, { label: '' }])).not.toThrow();
			expect(warn.mock.calls).toEqual([
				['[glasslikeui] Alert: more than one action has role "cancel"; only the first is treated as cancel.'],
				['[glasslikeui] Alert: an action has an empty label, so its button has no accessible name.']
			]);
		});

		it('stays quiet for a good list', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			warnAlertActions('ActionSheet', [save, cancel]);
			expect(warn).not.toHaveBeenCalled();
		});
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		const action = fc.record(
			{
				label: fc.string({ minLength: 1, maxLength: 24 }),
				role: fc.constantFrom(undefined, 'cancel' as const, 'destructive' as const),
				preferred: fc.boolean(),
				disabled: fc.boolean()
			},
			{ requiredKeys: ['label'] }
		);
		const list = fc.array(action, { maxLength: 6 });

		it('lays out every action exactly once, cancel at the edge (no lost or duplicated button)', () => {
			fc.assert(
				fc.property(list, (actions) => {
					const { axis, order } = alertLayout(actions);
					expect([...order].sort((a, b) => a - b)).toEqual(actions.map((_, i) => i));
					const c = actions.findIndex((a) => a.role === 'cancel');
					if (c >= 0) expect(axis === 'horizontal' ? order[0] : order[order.length - 1]).toBe(c);
					if (actions.length > 2) expect(axis).toBe('vertical');
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('never picks a disabled action for Escape, focus, Return or dismissal (no false accept)', () => {
			fc.assert(
				fc.property(list, (actions) => {
					for (const i of [escapeActionIndex(actions), initialFocusIndex(actions), submitActionIndex(actions)]) {
						if (i !== null) expect(actions[i]?.disabled).toBeFalsy();
					}
					const d = actionSheetDismissal(actions);
					if (typeof d === 'number') expect(actions[d]?.role).toBe('cancel');
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('always gives focus to some action while one is enabled (no false reject)', () => {
			fc.assert(
				fc.property(list, (actions) => {
					fc.pre(actions.some((a) => !a.disabled));
					expect(initialFocusIndex(actions)).not.toBeNull();
					const c = actions.findIndex((a) => a.role === 'cancel');
					if (c >= 0 && !actions[c]!.disabled) expect(escapeActionIndex(actions)).toBe(c);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('never focuses a destructive action of an action sheet, and focuses a safe one when there is one', () => {
			fc.assert(
				fc.property(list, fc.boolean(), (actions, hidden) => {
					const i = actionSheetFocusIndex(actions, hidden);
					if (i !== null) {
						expect(actions[i]!.disabled).toBeFalsy();
						expect(actions[i]!.role).not.toBe('destructive');
					}
					const safe = actions.some(
						(a) => !a.disabled && a.role !== 'destructive' && !(hidden && a.role === 'cancel')
					);
					expect(i === null).toBe(!safe);
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});

		it('with a hidden cancel, focuses a visible safe action when there is one, and otherwise the dialog', () => {
			fc.assert(
				fc.property(list, (actions) => {
					const i = initialFocusIndex(actions, true);
					const safe = actions.some((a) => !a.disabled && a.role !== 'cancel' && a.role !== 'destructive');
					if (!safe) expect(i).toBeNull();
					else {
						expect(i).not.toBeNull();
						expect(actions[i!]!.disabled).toBeFalsy();
						expect(actions[i!]!.role).not.toBe('cancel');
						expect(actions[i!]!.role).not.toBe('destructive');
					}
				}),
				{ seed: FUZZ_SEED, numRuns: 1000 }
			);
		});
	});
});
