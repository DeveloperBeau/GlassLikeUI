/// <reference types="vite/client" />
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import PopoverAlertWrapper from '../wrappers/PopoverAlertWrapper.svelte';
import alertSource from '../../src/lib/components/dialog/Alert.svelte?raw';
import sheetSource from '../../src/lib/components/dialog/ActionSheet.svelte?raw';
import popoverSource from '../../src/lib/components/glass/Popover.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

// The Popover here is lifted into the top layer, as it is inside a clipping
// card, so the order the two are shown in can be read.
vi.mock('../../src/lib/actions/floatingLayer', () => ({ needsTopLayer: () => true, watchInPlace: () => () => {} }));

type Proto = { showPopover?: () => void };
type DialogProto = { showModal?: () => void };
const proto = HTMLElement.prototype as unknown as Proto;
const dialogProto = HTMLDialogElement.prototype as unknown as DialogProto;

describe('dialogs above a Popover', () => {
	let shown: HTMLElement[];
	let modal: HTMLElement[];

	beforeEach(() => {
		Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
		Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
		shown = [];
		modal = [];
		proto.showPopover = function (this: HTMLElement) {
			shown.push(this);
		};
		// jsdom has no showModal: record the call and open the dialog as a browser would.
		dialogProto.showModal = function (this: HTMLDialogElement) {
			this.setAttribute('open', '');
			shown.push(this);
			modal.push(this);
		};
	});

	afterEach(() => {
		delete proto.showPopover;
		delete dialogProto.showModal;
	});

	// jsdom hides any [popover] element from role queries, so these look up the DOM.
	async function openPopover() {
		render(PopoverAlertWrapper);
		await fireEvent.click(screen.getByRole('button', { name: 'Board' }));
		await tick();
		await tick();
	}

	it('shows an Alert opened from a Popover as a modal dialog after it, so it is drawn on top', async () => {
		await openPopover();
		await fireEvent.click(document.querySelector<HTMLButtonElement>('.glass-popover-panel button')!);
		await tick();
		const backdrop = document.querySelector('.glass-alert-backdrop') as HTMLElement;
		expect(backdrop.tagName).toBe('DIALOG');
		expect(backdrop).not.toHaveAttribute('popover');
		expect(shown).toHaveLength(2);
		expect(shown[0]).toHaveClass('glass-popover-anchor-layer');
		expect(shown[1]).toBe(backdrop);
		expect(modal).toEqual([backdrop]);
	});

	it('shows an ActionSheet opened from a Popover as a modal dialog after it', async () => {
		await openPopover();
		await fireEvent.click(document.querySelectorAll<HTMLButtonElement>('.glass-popover-panel button')[1]!);
		await tick();
		const backdrop = document.querySelector('.glass-action-sheet-backdrop') as HTMLElement;
		expect(backdrop.tagName).toBe('DIALOG');
		expect(shown.at(-1)).toBe(backdrop);
		expect(modal).toEqual([backdrop]);
	});

	it('closes the modal dialog before focus goes back, so the page behind can take it', async () => {
		await openPopover();
		await fireEvent.click(document.querySelector<HTMLButtonElement>('.glass-popover-panel button')!);
		await tick();
		const backdrop = document.querySelector('.glass-alert-backdrop') as HTMLDialogElement;
		const close = vi.fn(function (this: HTMLDialogElement) {
			this.removeAttribute('open');
		});
		(backdrop as unknown as { close: () => void }).close = close;
		await fireEvent.click(document.querySelector<HTMLButtonElement>('.glass-alert-button.cancel')!);
		await tick();
		expect(close).toHaveBeenCalledTimes(1);
	});

	it('opens the backdrop with the open attribute, at its z-index, where the browser has no modal dialogs', async () => {
		delete proto.showPopover;
		delete dialogProto.showModal;
		await openPopover();
		await fireEvent.click(screen.getByRole('button', { name: 'Delete board' }));
		await tick();
		const backdrop = document.querySelector('.glass-alert-backdrop')!;
		expect(backdrop).not.toHaveAttribute('popover');
		expect(backdrop).toHaveAttribute('open');
		expect(screen.getByRole('alertdialog', { name: 'Delete board?' })).toBeInTheDocument();
	});

	it.each([
		['runs the cancel action of an Alert', 0, 'Delete board?'],
		['closes an ActionSheet', 1, 'More']
	])('%s when the browser closes its dialog itself', async (_n, index) => {
		await openPopover();
		await fireEvent.click(document.querySelectorAll<HTMLButtonElement>('.glass-popover-panel button')[index]!);
		await tick();
		const layer = modal.at(-1)!;
		layer.removeAttribute('open');
		layer.dispatchEvent(new Event('close'));
		await tick();
		expect(document.querySelector('.glass-alert-backdrop, .glass-action-sheet-backdrop')).toBeNull();
	});

	it('turns the browser closing the dialog, such as a back gesture, into Escape', async () => {
		await openPopover();
		await fireEvent.click(document.querySelector<HTMLButtonElement>('.glass-popover-panel button')!);
		await tick();
		const backdrop = document.querySelector('.glass-alert-backdrop')!;
		const cancel = new Event('cancel', { cancelable: true });
		backdrop.dispatchEvent(cancel);
		await tick();
		expect(cancel.defaultPrevented).toBe(true);
		// Escape runs the cancel action, which closes the alert.
		expect(document.querySelector('.glass-alert-backdrop')).toBeNull();
	});
});

describe('dialog backdrop CSS in the top layer', () => {
	it.each([
		['Alert', alertSource, '.glass-alert-backdrop'],
		['ActionSheet', sheetSource, '.glass-action-sheet-backdrop']
	])('%s resets the browser popover box and keeps the z-index fallback', (_n, source, selector) => {
		const d = declarationsOf(componentRules(source), selector)!;
		expect(d.margin).toBe('0');
		expect(d.border).toBe('none');
		expect(d.width).toBe('auto');
		expect(d.height).toBe('auto');
		expect(d['max-width']).toBe('none');
		expect(d['max-height']).toBe('none');
		expect(d.inset).toBe('0');
		expect(d['z-index']).toBe('1100');
	});
});

describe('dialog dim on the ::backdrop', () => {
	it.each([
		['Alert', alertSource, '.glass-alert-backdrop', 'rgba(0, 0, 0, 0.4)'],
		['ActionSheet', sheetSource, '.glass-action-sheet-backdrop', 'rgba(0, 0, 0, 0.4)'],
		['Popover sheet', popoverSource, '.glass-popover-layer', 'rgba(0, 0, 0, 0.3)']
	])('%s dims on its ::backdrop as a modal, and on its own box elsewhere', (_n, source, selector, dim) => {
		const rules = componentRules(source);
		expect(declarationsOf(rules, `${selector}::backdrop`)?.background).toBe(dim);
		expect(declarationsOf(rules, `${selector}:modal`)?.background).toBe('transparent');
		// The fallback where the dialog cannot be a modal.
		expect(declarationsOf(rules, selector)?.background).toBe(dim);
	});

	it('keeps an anchored ActionSheet undimmed, in rules an engine without ::backdrop still reads', () => {
		const rules = componentRules(sheetSource);
		expect(declarationsOf(rules, '.glass-action-sheet-backdrop.anchored')?.background).toBe('transparent');
		expect(declarationsOf(rules, '.glass-action-sheet-backdrop.anchored::backdrop')?.background).toBe('transparent');
	});
});
