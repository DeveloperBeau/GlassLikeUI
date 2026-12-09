/// <reference types="vite/client" />
import { describe, it, expect, afterEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { tick } from 'svelte';
import SheetWrapper from '../wrappers/SheetWrapper.svelte';
import sheetSource from '../../src/lib/components/glass/Sheet.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

/**
 * The Sheet stays a layer of the page, not a modal dialog, so an overlay the
 * page adds to the body while it is open, such as a toast or a date picker,
 * stays usable. Its dim has no blur: Safari on iOS 26 and later tints the
 * strip under its toolbar to match a plain fixed dim at the bottom edge, and
 * fills it with the page background under one with a backdrop-filter.
 */

afterEach(() => {
	document.body.style.overflow = '';
	document.body.innerHTML = '';
});

describe('Sheet layer', () => {
	it.each([true, false])('is a plain layer of the page, never a dialog in the top layer (modal %s)', async (modal) => {
		render(SheetWrapper, { props: { isOpen: true, modal } });
		await tick();
		const root = document.querySelector('.sheet-root')!;
		expect(root.tagName).toBe('DIV');
		expect(root).not.toHaveAttribute('popover');
		expect(root).not.toHaveAttribute('open');
	});

	it('leaves a body-level overlay added while it is open usable', async () => {
		render(SheetWrapper, { props: { isOpen: true } });
		await tick();
		const toast = document.createElement('button');
		document.body.appendChild(toast);
		expect(toast.closest('[inert]')).toBeNull();
	});

	it('stacks at --glass-sheet-z', () => {
		expect(declarationsOf(componentRules(sheetSource), '.sheet-root')!['z-index']).toBe('var(--glass-sheet-z, 1000)');
	});
});
