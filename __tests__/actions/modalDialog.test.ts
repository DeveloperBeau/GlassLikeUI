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
