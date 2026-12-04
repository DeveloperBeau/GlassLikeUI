import { describe, it, expect, vi } from 'vitest';
import { showInTopLayer } from '../../src/lib/actions/topLayer';

describe('showInTopLayer', () => {
	it('shows the element as a manual popover where the browser supports it', () => {
		const el = document.createElement('div');
		const show = vi.fn(function (this: HTMLElement) {
			// The attribute has to be set before showPopover, or the call throws.
			expect(this.getAttribute('popover')).toBe('manual');
		});
		(el as unknown as { showPopover: () => void }).showPopover = show;
		expect(showInTopLayer(el)).toBe(true);
		expect(show).toHaveBeenCalledTimes(1);
	});

	it('leaves the element alone where the browser has no popover support', () => {
		const el = document.createElement('div');
		(el as unknown as { showPopover: unknown }).showPopover = undefined;
		expect(showInTopLayer(el)).toBe(false);
		expect(el.hasAttribute('popover')).toBe(false);
	});
});
