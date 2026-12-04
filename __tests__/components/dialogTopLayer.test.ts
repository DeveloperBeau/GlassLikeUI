/// <reference types="vite/client" />
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import PopoverAlertWrapper from '../wrappers/PopoverAlertWrapper.svelte';
import alertSource from '../../src/lib/components/dialog/Alert.svelte?raw';
import sheetSource from '../../src/lib/components/dialog/ActionSheet.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

type Proto = { showPopover?: () => void };
const proto = HTMLElement.prototype as unknown as Proto;

describe('dialogs above a Popover', () => {
	let shown: HTMLElement[];

	beforeEach(() => {
		Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
		Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
		shown = [];
		proto.showPopover = function (this: HTMLElement) {
			shown.push(this);
		};
	});

	afterEach(() => {
		delete proto.showPopover;
	});

	// jsdom hides any [popover] element from role queries, so these look up the DOM.
	async function openPopover() {
		render(PopoverAlertWrapper);
		await fireEvent.click(screen.getByRole('button', { name: 'Board' }));
		await tick();
		await tick();
	}

	it('shows an Alert opened from a Popover in the top layer after it, so it is drawn on top', async () => {
		await openPopover();
		await fireEvent.click(document.querySelector<HTMLButtonElement>('.glass-popover-panel button')!);
		await tick();
		const backdrop = document.querySelector('.glass-alert-backdrop') as HTMLElement;
		expect(backdrop).not.toBeNull();
		expect(backdrop).toHaveAttribute('popover', 'manual');
		expect(shown).toHaveLength(2);
		expect(shown[0]).toHaveClass('glass-popover-anchor-layer');
		expect(shown[1]).toBe(backdrop);
	});

	it('shows an ActionSheet opened from a Popover in the top layer after it', async () => {
		await openPopover();
		await fireEvent.click(document.querySelectorAll<HTMLButtonElement>('.glass-popover-panel button')[1]!);
		await tick();
		const backdrop = document.querySelector('.glass-action-sheet-backdrop') as HTMLElement;
		expect(shown.at(-1)).toBe(backdrop);
		expect(backdrop).toHaveAttribute('popover', 'manual');
	});

	it('leaves the backdrops to their z-index where the browser has no popover support', async () => {
		delete proto.showPopover;
		await openPopover();
		await fireEvent.click(screen.getByRole('button', { name: 'Delete board' }));
		await tick();
		expect(document.querySelector('.glass-alert-backdrop')).not.toHaveAttribute('popover');
		expect(screen.getByRole('alertdialog', { name: 'Delete board?' })).toBeInTheDocument();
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
