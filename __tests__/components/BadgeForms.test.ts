/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/svelte';
import Badge from '$lib/components/interactive/Badge.svelte';
import badgeSource from '../../src/lib/components/interactive/Badge.svelte?raw';
import tabViewSource from '../../src/lib/components/interactive/TabView.svelte?raw';
import tokensCss from '../../src/lib/styles/glasslikeui.css?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';
import { resolveToken } from '../helpers/cssCascade';
import { contrast, hex } from '../helpers/contrast';

describe('Badge count and dot forms', () => {
	it('shows a count in the compact pill', () => {
		const { container } = render(Badge, { props: { count: 3 } });
		const badge = container.querySelector('.badge')!;
		expect(badge).toHaveClass('form-count');
		expect(badge).toHaveAttribute('data-badge-form', 'count');
		expect(badge).toHaveTextContent('3');
	});

	it('caps a count at 99+ and at a caller max', () => {
		const a = render(Badge, { props: { count: 150 } });
		expect(a.container.querySelector('.badge')).toHaveTextContent('99+');
		const b = render(Badge, { props: { count: 12, max: 9 } });
		expect(b.container.querySelector('.badge')).toHaveTextContent('9+');
	});

	it('renders nothing for a zero or negative count', () => {
		for (const count of [0, -2]) {
			const { container } = render(Badge, { props: { count } });
			expect(container.querySelector('.badge')).toBeNull();
		}
	});

	it('reads the label instead of the digits when one is given', () => {
		const { container } = render(Badge, { props: { count: 3, label: '3 unread' } });
		const visible = container.querySelector('.badge > [aria-hidden="true"]')!;
		expect(visible).toHaveTextContent('3');
		expect(container.querySelector('.badge-sr')).toHaveTextContent('3 unread');
	});

	it('reads the digits when there is no label', () => {
		const { container } = render(Badge, { props: { count: 3 } });
		expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
		expect(container.querySelector('.badge-sr')).toBeNull();
	});

	it('shows a dot with no visible text and reads its label', () => {
		const { container } = render(Badge, { props: { dot: true, label: 'Updates' } });
		const badge = container.querySelector('.badge')!;
		expect(badge).toHaveClass('form-dot');
		expect(badge).toHaveAttribute('data-badge-form', 'dot');
		expect(badge.querySelector('.badge-sr')).toHaveTextContent('Updates');
		expect(badge.childElementCount).toBe(1);
	});

	it('reads New for a dot without a label', () => {
		const { container } = render(Badge, { props: { dot: true } });
		expect(container.querySelector('.badge-sr')).toHaveTextContent('New');
	});

	it('lets dot win over count', () => {
		const { container } = render(Badge, { props: { dot: true, count: 5 } });
		expect(container.querySelector('.badge')).toHaveClass('form-dot');
	});

	it('keeps the plain label badge exactly as before', () => {
		const { container } = render(Badge, { props: { label: 'Beta' } });
		const badge = container.querySelector('.badge')!;
		expect(badge).toHaveClass('badge', 'variant-default', 'size-md');
		expect(badge).not.toHaveClass('form-count');
		expect(badge).not.toHaveAttribute('data-badge-form');
		expect(badge.textContent?.trim()).toBe('Beta');
		expect(badge.childElementCount).toBe(0);
	});

	it('applies the notification variant and the small size', () => {
		const { container } = render(Badge, { props: { count: 1, variant: 'notification', size: 'sm' } });
		expect(container.querySelector('.badge')).toHaveClass('variant-notification', 'size-sm');
	});
});

describe('notification red contrast', () => {
	const danger = resolveToken(tokensCss, '--color-danger', { attributes: {}, features: {} })!;
	const lightDanger = resolveToken(tokensCss, '--color-danger', {
		attributes: { 'data-theme': 'light' },
		features: {}
	})!;

	it('puts white text at 4.5:1 or more on the default danger red, in both themes', () => {
		expect(contrast(hex(danger), [255, 255, 255])).toBeGreaterThanOrEqual(4.5);
		expect(contrast(hex(lightDanger), [255, 255, 255])).toBeGreaterThanOrEqual(4.5);
	});

	it('paints the Badge notification variant and the tab badge in those colours', () => {
		const badge = declarationsOf(componentRules(badgeSource), '.badge.variant-notification');
		const tab = declarationsOf(componentRules(tabViewSource), '.tab-badge');
		for (const d of [badge, tab]) {
			expect(d?.background).toBe('var(--glass-badge-notification-bg, var(--color-danger))');
			expect(d?.color).toBe('var(--glass-badge-notification-text, #ffffff)');
		}
	});
});
