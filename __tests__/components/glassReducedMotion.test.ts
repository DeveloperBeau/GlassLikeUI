/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import morphSource from '../../src/lib/components/glass/GlassMorph.svelte?raw';
import scrollViewSource from '../../src/lib/components/layout/ScrollView.svelte?raw';
import { componentRules, unscoped } from '../helpers/componentCss';

const MEDIA = '@media (prefers-reduced-motion: reduce)';
const ATTRIBUTE = ":root[data-reduced-motion='true']";

describe('GlassMorph under reduced motion', () => {
	const rules = componentRules(morphSource);
	const find = (at: string | null, selector: string) =>
		rules.find((r) => r.at === at && unscoped(r.selector) === selector)?.declarations;

	it('classes its transition so the pseudo-elements can be targeted', () => {
		expect(find(null, '.glass-morph')?.['view-transition-class']).toBe('glass-morph');
	});

	describe.each<[string, string | null, string]>([
		['the media query', MEDIA, ''],
		['the data attribute', null, ATTRIBUTE]
	])('through %s', (_path, at, prefix) => {
		it.each(['group', 'new'])('stops the %s animation, even without the helper', (part) => {
			expect(find(at, `${prefix}::view-transition-${part}(*.glass-morph)`)?.['animation']).toBe(
				'none'
			);
		});

		it('hides the old snapshot, so it cannot ghost over the new one', () => {
			expect(find(at, `${prefix}::view-transition-old(*.glass-morph)`)?.['display']).toBe('none');
		});
	});
});

describe('the ScrollView spinner under reduced motion', () => {
	it('also stops for the data attribute', () => {
		const rule = componentRules(scrollViewSource).find(
			(r) =>
				r.at === null &&
				unscoped(r.selector) ===
					"[data-reduced-motion='true'] .scroll-view[data-refresh-phase='refreshing'] .refresh-spinner"
		);
		expect(rule?.declarations['animation']).toBe('none');
	});
});
