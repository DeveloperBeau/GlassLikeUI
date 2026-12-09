import { describe, it, expect, vi, afterEach } from 'vitest';
import { closeTopLayerDialog, showInTopLayer, showModalInTopLayer } from '../../src/lib/actions/topLayer';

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

describe('showModalInTopLayer', () => {
	function dialog() {
		const el = document.createElement('dialog');
		document.body.appendChild(el);
		return el;
	}

	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('shows a closed dialog as a modal, where the browser can', () => {
		const el = dialog();
		const showModal = vi.fn(() => el.setAttribute('open', ''));
		(el as unknown as { showModal: () => void }).showModal = showModal;
		expect(showModalInTopLayer(el)).toBe(true);
		expect(showModal).toHaveBeenCalledTimes(1);
	});

	it('leaves an open dialog as it is, and says whether it is a modal', () => {
		const el = dialog();
		const showModal = vi.fn();
		(el as unknown as { showModal: () => void }).showModal = showModal;
		el.setAttribute('open', '');
		const matches = vi.spyOn(el, 'matches').mockImplementation((s) => s === ':modal');
		expect(showModalInTopLayer(el)).toBe(true);
		matches.mockReturnValue(false);
		expect(showModalInTopLayer(el)).toBe(false);
		matches.mockImplementation(() => {
			throw new SyntaxError('unknown pseudo-class');
		});
		expect(showModalInTopLayer(el)).toBe(false);
		expect(showModal).not.toHaveBeenCalled();
	});

	it('opens it with the open attribute where the browser has no showModal', () => {
		const el = dialog();
		expect(typeof (el as unknown as { showModal?: unknown }).showModal).not.toBe('function');
		expect(showModalInTopLayer(el)).toBe(false);
		expect(el.getAttribute('open')).toBe('');
	});

	it('opens it with the open attribute where showModal throws, such as when detached', () => {
		const el = dialog();
		(el as unknown as { showModal: () => void }).showModal = () => {
			throw new DOMException('not connected', 'InvalidStateError');
		};
		expect(showModalInTopLayer(el)).toBe(false);
		expect(el.hasAttribute('open')).toBe(true);
	});
});

describe('closeTopLayerDialog', () => {
	it('closes an open dialog through close where the browser has it', () => {
		const el = document.createElement('dialog');
		el.setAttribute('open', '');
		const close = vi.fn(() => el.removeAttribute('open'));
		(el as unknown as { close: () => void }).close = close;
		closeTopLayerDialog(el);
		expect(close).toHaveBeenCalledTimes(1);
		expect(el.hasAttribute('open')).toBe(false);
	});

	it('removes the open attribute where the browser has no close', () => {
		const el = document.createElement('dialog');
		el.setAttribute('open', '');
		closeTopLayerDialog(el);
		expect(el.hasAttribute('open')).toBe(false);
	});

	it('does nothing to a closed dialog', () => {
		const el = document.createElement('dialog');
		const close = vi.fn();
		(el as unknown as { close: () => void }).close = close;
		closeTopLayerDialog(el);
		expect(close).not.toHaveBeenCalled();
	});
});
