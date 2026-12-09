import { describe, it, expect, vi, afterEach } from 'vitest';
import { openModalDialog } from '../../src/lib/actions/modalDialog';

afterEach(() => {
	document.body.innerHTML = '';
});

function page() {
	document.body.innerHTML = `
		<button id="opener">Open</button>
		<main id="main"><p>Behind</p></main>
		<div id="dialog" tabindex="-1"><button id="a">A</button><button id="b">B</button></div>`;
	const byId = (id: string) => document.getElementById(id) as HTMLElement;
	byId('opener').focus();
	return byId;
}

const key = (target: HTMLElement, init: KeyboardEventInit) => {
	const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
	target.dispatchEvent(event);
	return event;
};

describe('openModalDialog', () => {
	it('focuses the initial target and makes the page behind inert', () => {
		const byId = page();
		openModalDialog(byId('dialog'), { initialFocus: () => byId('b'), onEscape: () => {} });
		expect(document.activeElement).toBe(byId('b'));
		expect(byId('main').hasAttribute('inert')).toBe(true);
		expect(byId('opener').hasAttribute('inert')).toBe(true);
		expect(byId('dialog').hasAttribute('inert')).toBe(false);
	});

	it('focuses the dialog itself when there is no initial target', () => {
		const byId = page();
		openModalDialog(byId('dialog'), { initialFocus: () => null, onEscape: () => {} });
		expect(document.activeElement).toBe(byId('dialog'));
	});

	it('leaves focus alone when something inside already has it', () => {
		const byId = page();
		byId('a').focus();
		openModalDialog(byId('dialog'), { initialFocus: () => byId('b'), onEscape: () => {} });
		expect(document.activeElement).toBe(byId('a'));
	});

	it('runs onEscape once per Escape, and stops the event there', () => {
		const byId = page();
		const onEscape = vi.fn();
		const outer = vi.fn();
		document.body.addEventListener('keydown', outer);
		openModalDialog(byId('dialog'), { initialFocus: () => null, onEscape });
		const event = key(byId('a'), { key: 'Escape' });
		expect(onEscape).toHaveBeenCalledTimes(1);
		expect(event.defaultPrevented).toBe(true);
		expect(outer).not.toHaveBeenCalled();
	});

	it('ignores other keys apart from Tab', () => {
		const byId = page();
		const onEscape = vi.fn();
		openModalDialog(byId('dialog'), { initialFocus: () => null, onEscape });
		const event = key(byId('a'), { key: 'Enter' });
		expect(onEscape).not.toHaveBeenCalled();
		expect(event.defaultPrevented).toBe(false);
	});

	it('wraps Tab from the last button to the first, and Shift+Tab back', () => {
		const byId = page();
		openModalDialog(byId('dialog'), { initialFocus: () => byId('b'), onEscape: () => {} });
		expect(key(byId('b'), { key: 'Tab' }).defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(byId('a'));
		key(byId('a'), { key: 'Tab', shiftKey: true });
		expect(document.activeElement).toBe(byId('b'));
	});

	it('restores the page and focuses the opener on close, and ends only once', () => {
		const byId = page();
		const onEscape = vi.fn();
		const end = openModalDialog(byId('dialog'), { initialFocus: () => byId('a'), onEscape });
		end();
		expect(byId('main').hasAttribute('inert')).toBe(false);
		expect(document.activeElement).toBe(byId('opener'));
		key(byId('a'), { key: 'Escape' });
		expect(onEscape).not.toHaveBeenCalled();
		byId('a').focus();
		end();
		expect(document.activeElement).toBe(byId('a'));
	});

	it('does not focus an opener that has left the page', () => {
		const byId = page();
		const opener = byId('opener');
		const end = openModalDialog(byId('dialog'), { initialFocus: () => byId('a'), onEscape: () => {} });
		opener.remove();
		const focus = vi.spyOn(opener, 'focus');
		end();
		expect(focus).not.toHaveBeenCalled();
		expect(document.activeElement).toBe(byId('a'));
	});

	it('moves focus in and back without scrolling the page', () => {
		const byId = page();
		const inner = vi.spyOn(byId('a'), 'focus');
		const back = vi.spyOn(byId('opener'), 'focus');
		const end = openModalDialog(byId('dialog'), { initialFocus: () => byId('a'), onEscape: () => {} });
		expect(inner).toHaveBeenCalledWith({ preventScroll: true });
		end();
		expect(back).toHaveBeenCalledWith({ preventScroll: true });
	});

	it('does not focus the body when nothing had focus before', () => {
		const byId = page();
		(document.activeElement as HTMLElement).blur();
		const focus = vi.spyOn(document.body, 'focus');
		const end = openModalDialog(byId('dialog'), { initialFocus: () => byId('a'), onEscape: () => {} });
		end();
		expect(focus).not.toHaveBeenCalled();
	});
	it('shows the layer in the top layer before the page goes inert, where supported', () => {
		document.body.innerHTML = '<div id="layer"><div id="dialog" tabindex="-1"><button id="b">B</button></div></div><p id="behind"></p>';
		const layer = document.getElementById('layer') as HTMLElement & { showPopover?: () => void };
		const calls: string[] = [];
		layer.showPopover = () => calls.push(document.getElementById('behind')!.hasAttribute('inert') ? 'after' : 'before');
		const end = openModalDialog(document.getElementById('dialog')!, { initialFocus: () => null, onEscape: () => {}, layer });
		expect(calls).toEqual(['before']);
		expect(layer).toHaveAttribute('popover', 'manual');
		end();
	});

	it('shows nothing in the top layer without a layer', () => {
		document.body.innerHTML = '<div id="dialog" tabindex="-1"></div>';
		const dialog = document.getElementById('dialog') as HTMLElement & { showPopover?: () => void };
		const show = vi.fn();
		dialog.showPopover = show;
		openModalDialog(dialog, { initialFocus: () => null, onEscape: () => {} })();
		expect(show).not.toHaveBeenCalled();
	});
});

describe('openModalDialog with a dialog layer', () => {
	function modalPage() {
		document.body.innerHTML = `
			<button id="opener">Open</button>
			<main id="main"><p>Behind</p></main>
			<dialog id="layer"><div id="dialog" tabindex="-1"><button id="a">A</button><button id="b">B</button></div></dialog>`;
		const byId = (id: string) => document.getElementById(id) as HTMLElement;
		byId('opener').focus();
		const layer = byId('layer') as HTMLDialogElement;
		const calls: string[] = [];
		(layer as unknown as { showModal: () => void }).showModal = () => {
			calls.push(`showModal, focus on ${document.activeElement?.id}`);
			layer.setAttribute('open', '');
			// A browser moves focus into the dialog it shows.
			byId('a').focus();
		};
		(layer as unknown as { close: () => void }).close = () => {
			calls.push('close');
			layer.removeAttribute('open');
		};
		return { byId, layer, calls };
	}

	it('shows the layer as a modal once the opener is recorded, then focuses the initial target', () => {
		const { byId, layer, calls } = modalPage();
		const end = openModalDialog(byId('dialog'), { layer, initialFocus: () => byId('b'), onEscape: () => {} });
		expect(calls).toEqual(['showModal, focus on opener']);
		expect(document.activeElement).toBe(byId('b'));
		end();
		expect(document.activeElement).toBe(byId('opener'));
	});

	it('gives focus back to what had it inside, after showing moved it', () => {
		const { byId, layer } = modalPage();
		byId('b').focus();
		const initial = vi.fn(() => byId('a'));
		openModalDialog(byId('dialog'), { layer, initialFocus: initial, onEscape: () => {} });
		expect(document.activeElement).toBe(byId('b'));
		expect(initial).not.toHaveBeenCalled();
	});

	it('closes the layer before focus goes back, so the page can take it', () => {
		const { byId, layer, calls } = modalPage();
		const end = openModalDialog(byId('dialog'), { layer, initialFocus: () => null, onEscape: () => {} });
		const focus = vi.spyOn(byId('opener'), 'focus').mockImplementation(() => {
			calls.push(`focus, open: ${layer.hasAttribute('open')}, inert: ${byId('opener').hasAttribute('inert')}`);
		});
		end();
		expect(focus).toHaveBeenCalled();
		expect(calls.slice(1)).toEqual(['close', 'focus, open: false, inert: false']);
	});

	it('turns a request to close the layer into onEscape, keeping it open, until it ends', () => {
		const { byId, layer } = modalPage();
		const onEscape = vi.fn();
		const end = openModalDialog(byId('dialog'), { layer, initialFocus: () => null, onEscape });
		const cancel = new Event('cancel', { cancelable: true });
		layer.dispatchEvent(cancel);
		expect(cancel.defaultPrevented).toBe(true);
		expect(onEscape).toHaveBeenCalledTimes(1);
		end();
		const after = new Event('cancel', { cancelable: true });
		layer.dispatchEvent(after);
		expect(after.defaultPrevented).toBe(false);
		expect(onEscape).toHaveBeenCalledTimes(1);
	});

	it('shows a layer that is not a dialog in the top layer as a popover', () => {
		const byId = page();
		const layer = document.createElement('div');
		document.body.appendChild(layer);
		const show = vi.fn();
		(layer as unknown as { showPopover: () => void }).showPopover = show;
		openModalDialog(byId('dialog'), { layer, initialFocus: () => null, onEscape: () => {} });
		expect(show).toHaveBeenCalledTimes(1);
		expect(layer.getAttribute('popover')).toBe('manual');
	});
});

describe('openModalDialog when the browser closes the layer', () => {
	function layered() {
		document.body.innerHTML = `
			<button id="opener">Open</button>
			<dialog id="layer"><div id="dialog" tabindex="-1"><button id="a">A</button></div></dialog>`;
		const byId = (id: string) => document.getElementById(id) as HTMLElement;
		byId('opener').focus();
		return { byId, layer: byId('layer') as HTMLDialogElement };
	}

	it('runs onClosed when the browser closes it, such as a form with method dialog', () => {
		const { byId, layer } = layered();
		const onEscape = vi.fn();
		const onClosed = vi.fn();
		openModalDialog(byId('dialog'), { layer, initialFocus: () => null, onEscape, onClosed });
		layer.dispatchEvent(new Event('close'));
		expect(onClosed).toHaveBeenCalledTimes(1);
		expect(onEscape).not.toHaveBeenCalled();
	});

	it('runs onEscape there when there is no onClosed', () => {
		const { byId, layer } = layered();
		const onEscape = vi.fn();
		openModalDialog(byId('dialog'), { layer, initialFocus: () => null, onEscape });
		layer.dispatchEvent(new Event('close'));
		expect(onEscape).toHaveBeenCalledTimes(1);
	});

	it('does not count its own close once the component ends it', () => {
		const { byId, layer } = layered();
		const onClosed = vi.fn();
		(layer as unknown as { close: () => void }).close = () => {
			layer.removeAttribute('open');
			layer.dispatchEvent(new Event('close'));
		};
		layer.setAttribute('open', '');
		const end = openModalDialog(byId('dialog'), { layer, initialFocus: () => null, onEscape: () => {}, onClosed });
		end();
		layer.dispatchEvent(new Event('close'));
		expect(onClosed).not.toHaveBeenCalled();
	});
});
