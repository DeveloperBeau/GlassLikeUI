/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import ProgressViewWrapper from '../wrappers/ProgressViewWrapper.svelte';
import source from '../../src/lib/components/interactive/ProgressView.svelte?raw';
import { componentRules, declarationsOf } from '../helpers/componentCss';

const bar = () => screen.getByRole('progressbar');

describe('ProgressView', () => {
	describe('indeterminate', () => {
		it('is a busy progressbar with no value', () => {
			render(ProgressViewWrapper, { props: { accessibilityLabel: 'Loading' } });
			const el = bar();
			expect(el).toHaveAttribute('aria-busy', 'true');
			expect(el).not.toHaveAttribute('aria-valuenow');
			expect(el).not.toHaveAttribute('aria-valuemin');
			expect(el).not.toHaveAttribute('aria-valuemax');
		});

		it('draws the eight spoke spinner by default', () => {
			const { container } = render(ProgressViewWrapper, { props: {} });
			expect(bar()).toHaveAttribute('data-progress-style', 'circular');
			expect(bar()).toHaveClass('indeterminate');
			const spokes = container.querySelectorAll('.progress-spinner line');
			expect(spokes).toHaveLength(8);
			expect(spokes[0]).toHaveAttribute('opacity', '1');
			expect(spokes[1]).toHaveAttribute('transform', 'rotate(-45 10 10)');
			expect(container.querySelector('.progress-spinner')).toHaveAttribute('aria-hidden', 'true');
		});

		it('can be a sliding bar', () => {
			const { container } = render(ProgressViewWrapper, { props: { progressViewStyle: 'linear' } });
			expect(bar()).toHaveAttribute('data-progress-style', 'linear');
			expect(container.querySelector('.progress-track .progress-fill')).toBeInTheDocument();
			expect(container.querySelector('svg')).toBeNull();
		});

		it('treats null and NaN as indeterminate', () => {
			render(ProgressViewWrapper, { props: { value: NaN } });
			expect(bar()).toHaveAttribute('aria-busy', 'true');
		});

		it('describes itself with a current value label, since there is no aria-valuetext', () => {
			render(ProgressViewWrapper, { props: { currentValueLabel: 'Connecting' } });
			const text = screen.getByText('Connecting');
			expect(text).not.toHaveAttribute('aria-hidden');
			expect(bar()).toHaveAttribute('aria-describedby', text.id);
			expect(bar()).toHaveAccessibleDescription('Connecting');
			expect(bar()).not.toHaveAttribute('aria-valuetext');
		});

		it('has no description without a current value label', () => {
			render(ProgressViewWrapper, { props: {} });
			expect(bar()).not.toHaveAttribute('aria-describedby');
		});
	});

	describe('determinate', () => {
		it('exposes its range and value', () => {
			render(ProgressViewWrapper, { props: { value: 30, total: 120, label: 'Downloading' } });
			const el = bar();
			expect(el).toHaveAttribute('aria-valuemin', '0');
			expect(el).toHaveAttribute('aria-valuemax', '120');
			expect(el).toHaveAttribute('aria-valuenow', '30');
			expect(el).not.toHaveAttribute('aria-busy');
		});

		it('is a linear bar by default, filled to its fraction', () => {
			render(ProgressViewWrapper, { props: { value: 0.25 } });
			expect(bar()).toHaveAttribute('data-progress-style', 'linear');
			expect(bar()).toHaveClass('determinate');
			expect(bar().getAttribute('style')).toContain('--progress-fraction: 0.25');
		});

		it('clamps an overflowing value', () => {
			render(ProgressViewWrapper, { props: { value: 5 } });
			expect(bar()).toHaveAttribute('aria-valuenow', '1');
			expect(bar().getAttribute('style')).toContain('--progress-fraction: 1;');
		});

		it('can be a ring', () => {
			const { container } = render(ProgressViewWrapper, {
				props: { value: 0.5, progressViewStyle: 'circular' }
			});
			const fill = container.querySelector('.ring-fill')!;
			const length = Number(fill.getAttribute('stroke-dasharray'));
			expect(length).toBeCloseTo(2 * Math.PI * 8.5);
			expect(Number(fill.getAttribute('stroke-dashoffset'))).toBeCloseTo(length / 2);
			expect(container.querySelector('.progress-spinner')).toBeNull();
		});

		it('reads the current value label as aria-valuetext, shown once', () => {
			render(ProgressViewWrapper, { props: { value: 0.4, currentValueLabel: '40%' } });
			expect(bar()).toHaveAttribute('aria-valuetext', '40%');
			expect(screen.getByText('40%')).toHaveAttribute('aria-hidden', 'true');
			expect(bar()).not.toHaveAttribute('aria-describedby');
		});
	});

	describe('layout', () => {
		const order = (el: HTMLElement) =>
			Array.from(el.children).map((c) => c.getAttribute('class')!.split(' ')[0]);

		it('puts the label above a bar, then the value label', () => {
			render(ProgressViewWrapper, { props: { value: 0.4, label: 'Copying', currentValueLabel: '40%' } });
			expect(order(bar())).toEqual(['progress-label', 'progress-track', 'progress-value-label']);
		});

		it('puts the label below a spinner, then the value label', () => {
			render(ProgressViewWrapper, { props: { label: 'Loading', currentValueLabel: 'Step 2' } });
			expect(order(bar())).toEqual(['progress-spinner', 'progress-label', 'progress-value-label']);
		});

		it('puts the label below a ring, then the value label', () => {
			render(ProgressViewWrapper, {
				props: { value: 0.6, progressViewStyle: 'circular', customLabel: 'Uploading', currentValueLabel: '60%' }
			});
			expect(order(bar())).toEqual(['progress-ring', 'progress-label', 'progress-value-label']);
			expect(screen.getByRole('progressbar', { name: 'Uploading' })).toBeInTheDocument();
		});

		it('puts the label above an indeterminate bar', () => {
			render(ProgressViewWrapper, { props: { progressViewStyle: 'linear', label: 'Syncing' } });
			expect(order(bar())).toEqual(['progress-label', 'progress-track']);
		});
	});

	describe('naming', () => {
		it('is named by its visible label', () => {
			render(ProgressViewWrapper, { props: { label: 'Syncing', accessibilityLabel: 'ignored' } });
			expect(screen.getByRole('progressbar', { name: 'Syncing' })).toBeInTheDocument();
			expect(bar()).not.toHaveAttribute('aria-label');
		});

		it('takes a custom label snippet', () => {
			render(ProgressViewWrapper, { props: { customLabel: 'Uploading photos' } });
			expect(screen.getByRole('progressbar', { name: 'Uploading photos' })).toBeInTheDocument();
		});

		it('is named Loading when given no name at all', () => {
			render(ProgressViewWrapper, { props: {} });
			expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
		});

		it('is named Loading for an empty accessibilityLabel', () => {
			render(ProgressViewWrapper, { props: { accessibilityLabel: '', value: 0.5 } });
			expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
		});

		it.each([
			['nothing', {}],
			['a determinate value', { value: 0.3 }],
			['a ring', { value: 0.3, progressViewStyle: 'circular' as const }],
			['an indeterminate bar', { progressViewStyle: 'linear' as const }],
			['only a value label', { currentValueLabel: '3 of 9' }],
			['a label', { label: 'Copying' }],
			['a label snippet', { customLabel: 'Copying' }],
			['an accessibility label', { accessibilityLabel: 'Copying' }]
		])('is never nameless, given %s', (_name, props) => {
			render(ProgressViewWrapper, { props });
			expect(bar()).toHaveAccessibleName();
		});

		it('falls back to accessibilityLabel', () => {
			render(ProgressViewWrapper, { props: { accessibilityLabel: 'Loading feed' } });
			expect(screen.getByRole('progressbar', { name: 'Loading feed' })).toBeInTheDocument();
			expect(bar()).not.toHaveAttribute('aria-labelledby');
		});
	});

	describe('appearance', () => {
		it.each([
			['sm', '16px', '3px'],
			['md', '20px', '4px'],
			['lg', '37px', '6px']
		] as const)('sizes %s', (size, diameter, track) => {
			render(ProgressViewWrapper, { props: { size } });
			const style = bar().getAttribute('style')!;
			expect(style).toContain(`--progress-diameter: ${diameter}`);
			expect(style).toContain(`--progress-track: ${track}`);
			expect(bar()).toHaveClass(`size-${size}`);
		});

		it('falls back to md for an unknown size', () => {
			render(ProgressViewWrapper, { props: { size: 'huge' as 'md' } });
			expect(bar().getAttribute('style')).toContain('--progress-diameter: 20px');
		});

		it('sits on a glass platter when asked, and only then', () => {
			const { unmount } = render(ProgressViewWrapper, { props: { glass: true, class: 'mine' } });
			expect(bar()).toHaveClass('is-glass', 'mine', 'progress-view');
			unmount();
			render(ProgressViewWrapper, { props: {} });
			expect(bar()).not.toHaveClass('is-glass');
		});
	});

	describe('styles', () => {
		const rules = componentRules(source);
		const MEDIA_MOTION = '@media (prefers-reduced-motion: reduce)';
		const MEDIA_TRANSPARENCY = '@media (prefers-reduced-transparency: reduce)';
		const ATTR = "[data-reduced-motion='true'] ";

		it('spins the spinner and slides the indeterminate bar', () => {
			expect(declarationsOf(rules, '.progress-spinner')?.['animation']).toMatch(/progress-spin .*steps\(8/);
			expect(declarationsOf(rules, '.indeterminate .progress-fill')?.['animation']).toMatch(/progress-slide/);
		});

		it('colours the spinner grey, or the secondary tone on glass, unless a parent sets --progress-spinner-color', () => {
			expect(declarationsOf(rules, '.progress-spinner')?.['color']).toBe(
				'var(--progress-spinner-color, var(--glass-fg-secondary, var(--color-text-secondary, var(--glass-text-color-default, #f5f5f7))))'
			);
		});

		// On toned glass the text follows the tone, as Label does. Off glass the
		// theme colour holds, or the library default when the page sets none.
		it.each([
			['.progress-view', '--glass-fg', '--color-text'],
			['.progress-label', '--glass-fg', '--color-text'],
			['.progress-value-label', '--glass-fg-secondary', '--color-text-secondary']
		])('reads the tone, then the theme text colour, for %s', (selector, tone, theme) => {
			expect(declarationsOf(rules, selector)?.['color']).toBe(
				`var(${tone}, var(${theme}, var(--glass-text-color-default, #f5f5f7)))`
			);
		});

		it('fills the bar with logical size, so it follows RTL', () => {
			expect(declarationsOf(rules, '.determinate .progress-fill')?.['inline-size']).toBe(
				'calc(var(--progress-fraction) * 100%)'
			);
			expect(declarationsOf(rules, '.progress-fill')?.['inset-inline-start']).toBe('0');
		});

		describe.each<[string, string | null, string]>([
			['the media query', MEDIA_MOTION, ''],
			['the data attribute', null, ATTR]
		])('under reduced motion, through %s', (_path, at, prefix) => {
			it('swaps spinning and sliding for a slow fade', () => {
				expect(declarationsOf(rules, `${prefix}.progress-spinner`, at)?.['animation']).toMatch(/-progress-pulse 2s/);
				const bar = declarationsOf(rules, `${prefix}.indeterminate .progress-fill`, at);
				expect(bar?.['animation']).toMatch(/-progress-pulse 2s/);
				expect(bar?.['inline-size']).toBe('100%');
			});

			it('stops the determinate fill animating', () => {
				const sel = prefix
					? [`${prefix}.determinate .progress-fill`, `${prefix}.ring-fill`]
					: ['.determinate .progress-fill', '.ring-fill'];
				const found = rules.filter(
					(r) => r.at === at && sel.some((s) => r.selector.replace(/\.svelte-\w+/g, '').replace(/:where\(\)/g, '').includes(s.trim()))
				);
				expect(found.length).toBeGreaterThan(0);
				for (const r of found) expect(r.declarations['transition']).toBe('none');
			});
		});

		it.each<[string, string | null, string]>([
			['the media query', MEDIA_TRANSPARENCY, '.progress-view.is-glass'],
			['the data attribute', null, ":where([data-reduced-transparency='true']) .progress-view.is-glass"]
		])('drops the blur under reduced transparency, through %s', (_path, at, selector) => {
			const d = declarationsOf(rules, selector, at);
			expect(d?.['backdrop-filter']).toBe('none');
			expect(d?.['background']).toBe('rgb(var(--glass-surface-color, 28, 28, 30))');
		});
	});
});
