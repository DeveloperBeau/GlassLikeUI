import { describe, it, expect } from 'vitest';
import * as lib from '../src/lib';
import { dragSnap, type DragSnapOptions } from '../src/lib';

describe('public surface', () => {
	it('keeps the focus ring measuring internal', () => {
		const surface: Record<string, unknown> = lib;
		expect(surface.fitFocusRing).toBeUndefined();
		expect(surface.isRingClipped).toBeUndefined();
	});

	it('keeps the body drag internals off the barrel', () => {
		const surface: Record<string, unknown> = lib;
		expect(surface.bodyDragIntent).toBeUndefined();
		expect(surface.BODY_DRAG_SLOP).toBeUndefined();
		expect(surface.dragSurface).toBeUndefined();
		expect(typeof lib.dragSnap).toBe('function');
	});

	it('does not accept the body drag options on dragSnap', () => {
		const options: DragSnapOptions = {
			detents: [0.5],
			// @ts-expect-error canStartAfterSlop is internal to the Sheet
			canStartAfterSlop: () => true
		};
		expect(typeof dragSnap).toBe('function');
		expect(options.detents).toEqual([0.5]);
	});

	it('keeps the alert and modal dialog internals off the barrel', () => {
		const surface: Record<string, unknown> = lib;
		for (const name of ['alertLayout', 'escapeActionIndex', 'initialFocusIndex', 'actionSheetFocusIndex', 'actionSheetDismissal', 'openModalDialog', 'warnAlertActions']) {
			expect(surface[name], name).toBeUndefined();
		}
	});

	it('exports adaptiveTone and keeps its colour maths off the barrel', () => {
		const surface: Record<string, unknown> = lib;
		expect(typeof lib.adaptiveTone).toBe('function');
		for (const name of ['chooseTone', 'secondaryStep', 'backdropCandidates', 'parseCssColor', 'samplePoints', 'gradientColours', 'resolveGlassTone']) {
			expect(surface[name], name).toBeUndefined();
		}
	});

	it('keeps the form control logic off the barrel', () => {
		const surface: Record<string, unknown> = lib;
		for (const name of ['stepperRange', 'stepperNext', 'stepperKey', 'canStep', 'describedBy', 'fieldKeyAction', 'showsClearButton', 'pickerOptionProblems', 'warnFormField', 'onFormReset']) {
			expect(surface[name], name).toBeUndefined();
		}
	});
});
