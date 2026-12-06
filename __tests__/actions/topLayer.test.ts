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

describe('showInTopLayer on an element already shown', () => {
	it('does not show it again, which would throw', () => {
		const el = document.createElement('div');
		const show = vi.fn();
		(el as unknown as { showPopover: () => void }).showPopover = show;
		el.setAttribute('popover', 'manual');
		vi.spyOn(el, 'matches').mockImplementation((selector) => selector === ':popover-open');
		expect(showInTopLayer(el)).toBe(true);
		expect(show).not.toHaveBeenCalled();
	});

	it('shows a popover that is not open yet', () => {
		const el = document.createElement('div');
		const show = vi.fn();
		(el as unknown as { showPopover: () => void }).showPopover = show;
		el.setAttribute('popover', 'manual');
		vi.spyOn(el, 'matches').mockReturnValue(false);
		expect(showInTopLayer(el)).toBe(true);
		expect(show).toHaveBeenCalledTimes(1);
	});

	it('only trusts an open state on a manual popover', () => {
		const el = document.createElement('div');
		const show = vi.fn();
		(el as unknown as { showPopover: () => void }).showPopover = show;
		el.setAttribute('popover', 'auto');
		const matches = vi.spyOn(el, 'matches').mockReturnValue(true);
		expect(showInTopLayer(el)).toBe(true);
		expect(matches).not.toHaveBeenCalled();
		expect(show).toHaveBeenCalledTimes(1);
		expect(el.getAttribute('popover')).toBe('manual');
	});

	it('shows it where the engine cannot parse :popover-open', () => {
		const el = document.createElement('div');
		const show = vi.fn();
		(el as unknown as { showPopover: () => void }).showPopover = show;
		el.setAttribute('popover', 'manual');
		vi.spyOn(el, 'matches').mockImplementation(() => {
			throw new SyntaxError('unknown pseudo-class');
		});
		expect(showInTopLayer(el)).toBe(true);
		expect(show).toHaveBeenCalledTimes(1);
	});
});
