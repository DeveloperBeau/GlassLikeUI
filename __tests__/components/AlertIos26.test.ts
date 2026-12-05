/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import AlertWrapper from '../wrappers/AlertWrapper.svelte';
import alertSource from '../../src/lib/components/dialog/Alert.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

/**
 * iOS 26 alerts set the title in bold and lead the title and message from
 * the inline start, not the centre (WWDC25 356, "Get to know the new design
 * system"). The text field follows the capsule buttons under it.
 */

const rules = componentRules(alertSource);

describe('Alert iOS 26 text', () => {
	it('leads the title and message from the inline start, so RTL mirrors it', () => {
		expect(declarationsOf(rules, '.glass-alert-text')?.['text-align']).toBe('start');
	});

	it('sets the title in bold', () => {
		expect(Number(declarationsOf(rules, '.glass-alert-title')?.['font-weight'])).toBeGreaterThanOrEqual(700);
	});

	it('keeps the button labels centred', () => {
		expect(declarationsOf(rules, '.glass-alert-button')?.['text-align']).toBe('center');
	});

	it('renders the title and message inside the text block', () => {
		const { container } = render(AlertWrapper, {
			props: { isOpen: true, title: 'Delete photo?', message: 'It goes from every device.' }
		});
		const block = container.ownerDocument.querySelector('.glass-alert-text')!;
		expect(block).toContainElement(screen.getByRole('heading', { name: 'Delete photo?' }));
		expect(block).toContainElement(screen.getByText('It goes from every device.'));
	});
});

describe('Alert iOS 26 text field', () => {
	it('is a capsule, like the buttons under it', () => {
		expect(declarationsOf(rules, '.glass-alert-field')?.['border-radius']).toBe('var(--glass-radius-full)');
	});

	it('keeps a visible edge for forced colours and high contrast', () => {
		expect(declarationsOf(rules, '.glass-alert-field')?.border).toBe(
			'var(--glass-border-width) solid var(--glass-border)'
		);
	});
});
