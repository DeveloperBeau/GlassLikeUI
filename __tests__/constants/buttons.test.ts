import { describe, it, expect } from 'vitest';
import {
	BUTTON_SIZES,
	BUTTON_SIZE_STYLES,
	DEFAULT_BUTTON_SIZE,
	BUTTON_SHAPES,
	DEFAULT_BUTTON_SHAPE,
	BUTTON_ROLES,
	BUTTON_ROLE_ALIASES,
	buttonBoxStyle,
	resolveButtonRole,
	buttonBlocked
} from '../../src/lib/constants/buttons';

describe('buttons', () => {
	it('lists the control sizes, with xl, md by default', () => {
		expect(BUTTON_SIZES).toEqual(['sm', 'md', 'lg', 'xl']);
		expect(DEFAULT_BUTTON_SIZE).toBe('md');
	});

	it('keeps the existing sizes and adds a larger xl', () => {
		expect(BUTTON_SIZE_STYLES).toEqual({
			sm: { paddingBlock: '8px', paddingInline: '16px', fontSize: '0.875rem' },
			md: { paddingBlock: '12px', paddingInline: '24px', fontSize: '1rem' },
			lg: { paddingBlock: '16px', paddingInline: '32px', fontSize: '1.0625rem' },
			xl: { paddingBlock: '20px', paddingInline: '40px', fontSize: '1.1875rem' }
		});
	});

	it('lists the border shapes, capsule by default', () => {
		expect(BUTTON_SHAPES).toEqual(['capsule', 'circle', 'roundedRect']);
		expect(DEFAULT_BUTTON_SHAPE).toBe('capsule');
	});

	it('lists the SwiftUI roles, with primary as an alias of confirm', () => {
		expect(BUTTON_ROLES).toEqual(['cancel', 'destructive', 'confirm']);
		expect(BUTTON_ROLE_ALIASES).toEqual({ primary: 'confirm' });
	});

	describe('buttonBoxStyle', () => {
		it('gives a capsule the old padding and a full radius', () => {
			expect(buttonBoxStyle('md', 'capsule')).toEqual({
				padding: '12px 24px',
				fontSize: '1rem',
				radius: 'var(--glass-radius-full)',
				aspectRatio: null
			});
		});

		it('gives a rounded rect the small radius token', () => {
			expect(buttonBoxStyle('lg', 'roundedRect')).toEqual({
				padding: '16px 32px',
				fontSize: '1.0625rem',
				radius: 'var(--glass-radius-sm)',
				aspectRatio: null
			});
		});

		it('makes a circle square, with the block padding all round', () => {
			expect(buttonBoxStyle('xl', 'circle')).toEqual({
				padding: '20px',
				fontSize: '1.1875rem',
				radius: '50%',
				aspectRatio: '1 / 1'
			});
		});

		it('falls back to md for an unknown size, even an inherited key', () => {
			expect(buttonBoxStyle('huge' as 'md', 'capsule').padding).toBe('12px 24px');
			expect(buttonBoxStyle('toString' as 'md', 'capsule').padding).toBe('12px 24px');
		});

		it('treats an unknown shape as a capsule', () => {
			expect(buttonBoxStyle('sm', 'blob' as 'capsule').radius).toBe('var(--glass-radius-full)');
		});
	});

	describe('resolveButtonRole', () => {
		it.each(['cancel', 'destructive', 'confirm'])('keeps %s', (r) => expect(resolveButtonRole(r)).toBe(r));
		it('resolves primary to confirm', () => expect(resolveButtonRole('primary')).toBe('confirm'));
		it.each(['', 'close', 'toString', 'hasOwnProperty', undefined, null, 1])('rejects %s', (r) =>
			expect(resolveButtonRole(r)).toBeUndefined()
		);
	});

	describe('buttonBlocked', () => {
		it.each([
			[false, false, false],
			[true, false, true],
			[false, true, true],
			[true, true, true]
		])('disabled %s, loading %s: %s', (d, l, out) => expect(buttonBlocked(d, l)).toBe(out));
	});
});
