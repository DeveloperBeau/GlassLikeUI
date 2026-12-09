/// <reference types="vite/client" />
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { tick } from 'svelte';
import SheetWrapper from '../wrappers/SheetWrapper.svelte';
import { SHEET_EXIT_FALLBACK_MS } from '../../src/lib/actions/sheetExit';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

/**
 * A modal sheet's layer is a modal dialog, so its dim and blur are the
 * dialog's ::backdrop, which Safari also lays under its toolbar. jsdom has no
 * showModal, so it is recorded here and opens the dialog as a browser would.
 */

type DialogProto = { showModal?: () => void; close?: () => void };
const dialogProto = HTMLDialogElement.prototype as unknown as DialogProto;
let calls: string[];

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
	calls = [];
	dialogProto.showModal = function (this: HTMLDialogElement) {
		this.setAttribute('open', '');
		calls.push('showModal');
	};
	dialogProto.close = function (this: HTMLDialogElement) {
		this.removeAttribute('open');
		calls.push('close');
	};
});

afterEach(() => {
	delete dialogProto.showModal;
	delete dialogProto.close;
	vi.useRealTimers();
	vi.restoreAllMocks();
	document.body.style.overflow = '';
	document.body.innerHTML = '';
});

const root = () => document.querySelector('.sheet-root') as HTMLElement;
const finishExit = () => vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS);

describe('modal Sheet as a modal dialog', () => {
	it('shows a modal sheet as a modal dialog, a generic box around the sheet dialog', async () => {
		render(SheetWrapper, { props: { isOpen: true, title: 'Details' } });
		await tick();
		expect(root().tagName).toBe('DIALOG');
		expect(root()).toHaveAttribute('role', 'generic');
		expect(calls).toEqual(['showModal']);
		expect(document.querySelector('.sheet-container')).toHaveAttribute('role', 'dialog');
	});

	it('records the opener before showing the dialog, and focuses the sheet after', async () => {
		const opener = document.createElement('button');
		document.body.appendChild(opener);
		opener.focus();
		render(SheetWrapper, { props: { isOpen: true, title: 'Details' } });
		await tick();
		expect(document.activeElement).toBe(document.querySelector('.sheet-container'));
	});

	it('keeps a non-modal sheet out of the top layer, in a plain layer', async () => {
		render(SheetWrapper, { props: { isOpen: true, modal: false } });
		await tick();
		expect(root().tagName).toBe('DIV');
		expect(root()).not.toHaveAttribute('role');
		expect(calls).toEqual([]);
	});

	it('keeps the dialog open while the sheet slides out, and closes it before focus goes back', async () => {
		const opener = document.createElement('button');
		document.body.appendChild(opener);
		opener.focus();
		const { rerender } = render(SheetWrapper, { props: { isOpen: true, title: 'Details' } });
		await tick();
		const dialog = root();
		const focus = vi.spyOn(opener, 'focus').mockImplementation(() => {
			calls.push(`focus while open: ${dialog.hasAttribute('open')}`);
		});
		await rerender({ isOpen: false });
		await vi.advanceTimersByTimeAsync(SHEET_EXIT_FALLBACK_MS - 100);
		expect(dialog).toHaveAttribute('open');
		expect(dialog).toHaveAttribute('data-sheet-state', 'closing');
		await finishExit();
		expect(focus).toHaveBeenCalled();
		expect(calls).toEqual(['showModal', 'close', 'focus while open: false']);
	});

	it('turns the browser closing the dialog, such as a back gesture, into a close it animates', async () => {
		const onClose = vi.fn();
		render(SheetWrapper, { props: { isOpen: true, title: 'Details', onClose } });
		await tick();
		const cancel = new Event('cancel', { cancelable: true });
		root().dispatchEvent(cancel);
		expect(cancel.defaultPrevented).toBe(true);
		expect(onClose).toHaveBeenCalledTimes(1);
		// Still on screen for the slide out.
		expect(root()).toHaveAttribute('open');
	});

	it('opens with the open attribute, at its z-index, where the browser has no modal dialogs', async () => {
		delete dialogProto.showModal;
		render(SheetWrapper, { props: { isOpen: true } });
		await tick();
		expect(root()).toHaveAttribute('open');
	});
});

describe('Sheet dim CSS', () => {
	const rules = componentRules(sheetSource);

	it('dims and blurs on the ::backdrop, fading it with the slide out', () => {
		const backdrop = declarationsOf(rules, '.sheet-root::backdrop')!;
		expect(backdrop.background).toBe('rgba(0, 0, 0, 0.4)');
		expect(backdrop['backdrop-filter']).toBe('blur(var(--glass-backdrop-blur, 4px))');
		expect(backdrop['-webkit-backdrop-filter']).toBe('blur(var(--glass-backdrop-blur, 4px))');
		expect(declarationsOf(rules, ".sheet-root[data-sheet-state='closing']::backdrop")!.opacity).toBe('0');
	});

	it('leaves the backdrop element only the press as a modal, and the dim where there is no modal', () => {
		const modal = declarationsOf(rules, '.sheet-root:modal > .sheet-backdrop')!;
		expect(modal.background).toBe('transparent');
		expect(modal['backdrop-filter']).toBe('none');
		expect(declarationsOf(rules, '.sheet-backdrop')!.background).toBe('rgba(0, 0, 0, 0.4)');
	});

	it('resets the browser dialog box, so the layer is only a position', () => {
		const d = declarationsOf(rules, '.sheet-root')!;
		expect(d.display).toBe('block');
		expect(d.margin).toBe('0');
		expect(d.padding).toBe('0');
		expect(d.border).toBe('none');
		expect(d['max-width']).toBe('none');
		expect(d['max-height']).toBe('none');
		expect(d.overflow).toBe('visible');
		expect(d.background).toBe('transparent');
	});
});
