import { describe, it, expect, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import { scaledTimeout } from '../helpers/fuzzBudget';
import { isToolbarItem, ownsArrowKeys, toolbarFocus, toolbarItems, touchesControls } from '../../src/lib/actions/toolbarFocus';

const FUZZ_SEED = 20261203;

let teardown: (() => void) | undefined;

afterEach(() => {
	teardown?.();
	teardown = undefined;
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
});

function mount(html: string, orientation: 'horizontal' | 'vertical' = 'horizontal', dir = 'ltr') {
	document.body.innerHTML = `<div dir="${dir}"><div id="bar" role="toolbar">${html}</div></div><button id="after">after</button>`;
	const bar = document.getElementById('bar')!;
	teardown = toolbarFocus(bar, orientation);
	return bar;
}

const byId = (id: string) => document.getElementById(id) as HTMLElement;
const tabIndexes = (ids: string[]) => ids.map((id) => byId(id).tabIndex);

function press(key: string, on: Element = document.activeElement!) {
	const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
	on.dispatchEvent(event);
	return event;
}

const THREE = '<button id="a">A</button><button id="b">B</button><button id="c">C</button>';

describe('toolbarItems', () => {
	it('finds buttons, links, fields and role based controls in document order', () => {
		document.body.innerHTML = `<div id="bar">
			<button id="1"></button><a id="2" href="#x"></a><a id="no-href"></a>
			<input id="3"><input id="hidden" type="hidden"><select id="4"></select><textarea id="5"></textarea>
			<div id="6" role="button"></div><span id="7" role="switch"></span><span id="8" role="link"></span>
			<span id="9" role="checkbox"></span><span id="plain"></span>
		</div>`;

		// 3, 4 and 5 are fields: they keep their own tab stop and are not roved.
		expect(toolbarItems(byId('bar')).map((el) => el.id)).toEqual(['1', '2', '6', '7', '8', '9']);
	});

	it('keeps keyless inputs, such as checkboxes, in the roving set', () => {
		document.body.innerHTML = `<div id="bar"><input id="c" type="checkbox"><input id="t" type="text"></div>`;

		expect(toolbarItems(byId('bar')).map((el) => el.id)).toEqual(['c']);
	});

	it('leaves out hidden controls, controls in a disabled fieldset and controls hidden by CSS', () => {
		document.body.innerHTML = `<div id="bar">
			<button id="hidden" hidden></button>
			<div hidden><button id="in-hidden"></button></div>
			<fieldset disabled><button id="in-fieldset"></button></fieldset>
			<button id="css"></button>
			<button id="shown"></button>
		</div>`;
		Object.defineProperty(byId('css'), 'checkVisibility', { value: () => false });
		Object.defineProperty(byId('shown'), 'checkVisibility', { value: () => true });

		expect(toolbarItems(byId('bar')).map((el) => el.id)).toEqual(['shown']);
	});

	it('leaves out disabled controls and anything inert', () => {
		document.body.innerHTML = `<div id="bar">
			<button id="on"></button><button id="off" disabled></button>
			<div inert><button id="inert"></button></div>
			<button id="aria-off" aria-disabled="true"></button>
		</div>`;

		expect(toolbarItems(byId('bar')).map((el) => el.id)).toEqual(['on', 'aria-off']);
	});
});

describe('isToolbarItem', () => {
	it('accepts an enabled control and refuses a disabled one', () => {
		const on = document.createElement('button');
		const off = document.createElement('button');
		off.disabled = true;
		expect(isToolbarItem(on)).toBe(true);
		expect(isToolbarItem(off)).toBe(false);
	});
});

describe('touchesControls', () => {
	it('counts any change to the children', () => {
		expect(touchesControls({ type: 'childList', target: document.createElement('span') })).toBe(true);
	});

	it('counts an attribute change on a control or on something holding one', () => {
		const wrap = document.createElement('div');
		const button = wrap.appendChild(document.createElement('button'));
		expect(touchesControls({ type: 'attributes', target: button })).toBe(true);
		expect(touchesControls({ type: 'attributes', target: wrap })).toBe(true);
	});

	it('counts an attribute change on a managed element that is no longer a control', () => {
		const link = document.createElement('a');
		link.setAttribute('data-toolbar-roving', '');
		expect(touchesControls({ type: 'attributes', target: link })).toBe(true);
		const wrap = document.createElement('div');
		wrap.appendChild(link);
		expect(touchesControls({ type: 'attributes', target: wrap })).toBe(true);
	});

	it('skips an attribute change on a part with no control in it', () => {
		const knob = document.createElement('span');
		knob.appendChild(document.createElement('i'));
		expect(touchesControls({ type: 'attributes', target: knob })).toBe(false);
	});
});

describe('ownsArrowKeys', () => {
	it('gives the arrow keys to text fields, sliders, selects and text areas', () => {
		for (const type of ['text', 'search', 'number', 'range', 'email', 'date']) {
			const input = document.createElement('input');
			input.type = type;
			expect(ownsArrowKeys(input)).toBe(true);
		}
		expect(ownsArrowKeys(document.createElement('textarea'))).toBe(true);
		expect(ownsArrowKeys(document.createElement('select'))).toBe(true);
	});

	it('keeps the arrow keys for the toolbar on buttons, checkboxes and the like', () => {
		for (const type of ['button', 'checkbox', 'radio', 'submit', 'reset', 'image', 'color', 'file']) {
			const input = document.createElement('input');
			input.type = type;
			expect(ownsArrowKeys(input)).toBe(false);
		}
		expect(ownsArrowKeys(document.createElement('button'))).toBe(false);
		expect(ownsArrowKeys(document.createElement('a'))).toBe(false);
	});

	it('gives the arrow keys to editable text', () => {
		const div = document.createElement('div');
		Object.defineProperty(div, 'isContentEditable', { value: true });
		expect(ownsArrowKeys(div)).toBe(true);
	});
});

describe('toolbarFocus', () => {
	describe('tab stop', () => {
		it('makes the first control the only tab stop', () => {
			mount(THREE);

			expect(tabIndexes(['a', 'b', 'c'])).toEqual([0, -1, -1]);
		});

		it('skips a disabled first control', () => {
			mount('<button id="a" disabled>A</button><button id="b">B</button>');

			expect(byId('b').tabIndex).toBe(0);
		});

		it('moves the tab stop to a control that takes focus by click', () => {
			mount(THREE);

			byId('c').focus();

			expect(tabIndexes(['a', 'b', 'c'])).toEqual([-1, -1, 0]);
		});

		it('ignores focus on something that is not a control', () => {
			mount(`${THREE}<span id="s" tabindex="0">s</span>`);
			byId('c').focus();

			byId('s').focus();

			expect(tabIndexes(['a', 'b', 'c'])).toEqual([-1, -1, 0]);
		});

		it('keeps the tab stop on its control when other content changes', async () => {
			const bar = mount(THREE);
			byId('b').focus();

			bar.appendChild(document.createElement('button'));
			await Promise.resolve();

			expect(tabIndexes(['a', 'b', 'c'])).toEqual([-1, 0, -1]);
		});

		it('hands the tab stop on when its control turns inert', async () => {
			mount(`<div id="wrap"><button id="a">A</button></div><button id="b">B</button>`);

			byId('wrap').setAttribute('inert', '');
			await Promise.resolve();

			expect(byId('b').tabIndex).toBe(0);
		});

		it('takes in a link that gains an href, off the tab order', async () => {
			mount(`<a id="a">A</a><button id="b">B</button>`);
			expect(byId('b').tabIndex).toBe(0);

			byId('a').setAttribute('href', '#x');
			await Promise.resolve();

			// A link with an href is a tab stop of its own unless the toolbar manages it.
			expect(byId('a').tabIndex).toBe(-1);
			expect(byId('b').tabIndex).toBe(0);
		});

		it('gives a control that turns into a field its own tab stop back', async () => {
			mount(`<input id="a" type="button" value="A"><button id="b">B</button>`);
			expect(byId('a').tabIndex).toBe(0);
			byId('b').focus();
			expect(byId('a').tabIndex).toBe(-1);

			byId('a').setAttribute('type', 'text');
			await Promise.resolve();

			expect(byId('a').hasAttribute('tabindex')).toBe(false);
			expect(byId('a').hasAttribute('data-toolbar-roving')).toBe(false);
			expect(byId('a').tabIndex).toBe(0);
			expect(byId('b').tabIndex).toBe(0);
		});

		it('marks the controls whose tab index it manages', () => {
			mount(THREE);

			expect(byId('a').getAttribute('data-toolbar-roving')).toBe('');
		});

		it('re-syncs when a batch mixes a skipped change with one that counts', async () => {
			mount(`${THREE}<span id="knob"></span>`);

			byId('knob').style.transform = 'translateX(4px)';
			(byId('a') as HTMLButtonElement).disabled = true;
			await Promise.resolve();

			expect(byId('b').tabIndex).toBe(0);
		});

		it('does not re-sync for a style change on a part with no control in it', async () => {
			const bar = mount(`${THREE}<span id="knob"></span>`);
			const query = vi.spyOn(bar, 'querySelectorAll');

			byId('knob').style.transform = 'translateX(4px)';
			await Promise.resolve();
			expect(query).not.toHaveBeenCalled();

			byId('a').style.color = 'red';
			await Promise.resolve();
			expect(query).toHaveBeenCalled();
		});

		it('drops the tab index from a control that is disabled', async () => {
			mount(THREE);

			(byId('c') as HTMLButtonElement).disabled = true;
			await Promise.resolve();

			expect(byId('c').hasAttribute('tabindex')).toBe(false);
			expect(byId('c').hasAttribute('data-toolbar-roving')).toBe(false);
		});

		it('moves the tab stop off a link that loses its href', async () => {
			mount('<a id="a" href="#a">A</a><button id="b">B</button><button id="c">C</button>');

			byId('a').removeAttribute('href');
			await Promise.resolve();

			expect(byId('b').tabIndex).toBe(0);
			// The bare link is no second tab stop.
			expect(byId('a').hasAttribute('tabindex')).toBe(false);
			expect(byId('a').hasAttribute('data-toolbar-roving')).toBe(false);
			byId('b').focus();
			press('ArrowRight');
			expect(byId('c')).toHaveFocus();
		});

		it('moves the tab stop off a button input turned hidden', async () => {
			mount('<input id="a" type="button" value="A" /><button id="b">B</button>');

			byId('a').setAttribute('type', 'hidden');
			await Promise.resolve();

			expect(byId('b').tabIndex).toBe(0);
			expect(byId('a').hasAttribute('tabindex')).toBe(false);
		});

		it.each([
			['an inline style', (el: HTMLElement) => (el.style.display = 'none')],
			['a class', (el: HTMLElement) => el.classList.add('gone')]
		])('drops a control hidden through %s', async (_how, hide) => {
			mount(THREE);
			const a = byId('a');
			Object.defineProperty(a, 'checkVisibility', {
				value: () => a.style.display !== 'none' && !a.classList.contains('gone')
			});

			hide(a);
			await Promise.resolve();

			expect(byId('b').tabIndex).toBe(0);
		});

		it('asks the engine to count visibility: hidden as hidden', () => {
			document.body.innerHTML = '<div id="bar"><button id="a"></button></div>';
			// Shown unless the CSS visibility check is asked for.
			Object.defineProperty(byId('a'), 'checkVisibility', {
				value: (options?: { checkVisibilityCSS?: boolean }) => options?.checkVisibilityCSS !== true
			});

			expect(toolbarItems(byId('bar'))).toEqual([]);
		});

		it('drops a control that turns hidden', async () => {
			mount(THREE);

			byId('a').hidden = true;
			await Promise.resolve();

			expect(byId('b').tabIndex).toBe(0);
		});

		it('never puts the tab stop on a hidden first control', () => {
			mount('<button id="a" hidden>A</button><button id="b">B</button>');

			expect(byId('b').tabIndex).toBe(0);
		});

		it('never puts the tab stop in a disabled fieldset', () => {
			mount('<fieldset disabled><button id="a">A</button></fieldset><button id="b">B</button>');

			expect(byId('b').tabIndex).toBe(0);
		});

		it('works, without watching for changes, where MutationObserver is missing', () => {
			vi.stubGlobal('MutationObserver', undefined);
			try {
				mount(THREE);
				byId('a').focus();
				press('ArrowRight');

				expect(byId('b')).toHaveFocus();
				expect(() => teardown!()).not.toThrow();
				teardown = undefined;
			} finally {
				vi.unstubAllGlobals();
			}
		});

		it('gives a control added later a tab index of -1', async () => {
			const bar = mount(THREE);

			const added = document.createElement('button');
			bar.appendChild(added);
			await Promise.resolve();

			expect(added.tabIndex).toBe(-1);
			expect(byId('a').tabIndex).toBe(0);
		});

		it('hands the tab stop on when its control is removed', async () => {
			mount(THREE);

			byId('a').remove();
			await Promise.resolve();

			expect(byId('b').tabIndex).toBe(0);
		});

		it('hands the tab stop on when its control is disabled', async () => {
			mount(THREE);

			(byId('a') as HTMLButtonElement).disabled = true;
			await Promise.resolve();

			expect(byId('b').tabIndex).toBe(0);
		});

		it('does nothing in an empty toolbar', () => {
			const bar = mount('');

			expect(press('ArrowRight', bar).defaultPrevented).toBe(false);
		});
	});

	describe('horizontal keys', () => {
		it('moves focus right and left', () => {
			mount(THREE);
			byId('a').focus();

			press('ArrowRight');
			expect(byId('b')).toHaveFocus();
			expect(tabIndexes(['a', 'b', 'c'])).toEqual([-1, 0, -1]);

			press('ArrowLeft');
			expect(byId('a')).toHaveFocus();
		});

		it('wraps at both ends', () => {
			mount(THREE);
			byId('c').focus();

			press('ArrowRight');
			expect(byId('a')).toHaveFocus();

			press('ArrowLeft');
			expect(byId('c')).toHaveFocus();
		});

		it('jumps to the ends with Home and End', () => {
			mount(THREE);
			byId('b').focus();

			press('End');
			expect(byId('c')).toHaveFocus();

			press('Home');
			expect(byId('a')).toHaveFocus();
		});

		it('swaps Left and Right under dir="rtl"', () => {
			mount(THREE, 'horizontal', 'rtl');
			byId('a').focus();

			press('ArrowLeft');

			expect(byId('b')).toHaveFocus();
		});

		it('leaves Up and Down alone', () => {
			mount(THREE);
			byId('a').focus();

			const event = press('ArrowDown');

			expect(event.defaultPrevented).toBe(false);
			expect(byId('a')).toHaveFocus();
		});

		it('stops the page scrolling on a key it handles', () => {
			mount(THREE);
			byId('a').focus();

			expect(press('ArrowRight').defaultPrevented).toBe(true);
		});

		it('skips disabled controls', () => {
			mount('<button id="a">A</button><button id="b" disabled>B</button><button id="c">C</button>');
			byId('a').focus();

			press('ArrowRight');

			expect(byId('c')).toHaveFocus();
		});
	});

	describe('vertical keys', () => {
		it('moves focus with Up and Down and ignores Left and Right', () => {
			mount(THREE, 'vertical');
			byId('a').focus();

			press('ArrowDown');
			expect(byId('b')).toHaveFocus();
			press('ArrowUp');
			expect(byId('a')).toHaveFocus();

			expect(press('ArrowRight').defaultPrevented).toBe(false);
			expect(byId('a')).toHaveFocus();
		});
	});

	describe('fields and nested handlers', () => {
		it('keeps a text field out of the roving order, with its own tab stop', () => {
			mount('<button id="a">A</button><input id="f"><button id="c">C</button>');

			expect(byId('f').hasAttribute('tabindex')).toBe(false);
			byId('a').focus();
			press('ArrowRight');
			expect(byId('c')).toHaveFocus();
		});

		it('never makes a focused text field the only tab stop, so Tab can leave it and come back to the controls', () => {
			mount('<button id="a">A</button><input id="f"><button id="c">C</button>');
			byId('c').focus();

			byId('f').focus();

			// The controls keep their tab stop on C: Shift+Tab out and Tab back in reaches it.
			expect(tabIndexes(['a', 'c'])).toEqual([-1, 0]);
			expect(byId('f').tabIndex).toBe(0);
		});

		it('leaves the arrow keys to a text field', () => {
			mount('<button id="a">A</button><input id="f"><button id="c">C</button>');
			byId('f').focus();

			const event = press('ArrowRight');

			expect(event.defaultPrevented).toBe(false);
			expect(byId('f')).toHaveFocus();
		});

		it('leaves a key that a control already handled alone', () => {
			mount(THREE);
			byId('a').focus();
			byId('a').addEventListener('keydown', (event) => event.preventDefault());

			press('ArrowRight');

			expect(byId('a')).toHaveFocus();
		});

		it('ignores keys from inside a control, such as a span in a button', () => {
			mount('<button id="a"><span id="inner">A</span></button><button id="b">B</button>');

			const event = press('ArrowRight', byId('inner'));

			expect(event.defaultPrevented).toBe(false);
		});
	});

	describe('focus recovery', () => {
		it('moves focus to the next control when the focused one is removed', async () => {
			mount(THREE);
			byId('b').focus();

			byId('b').remove();
			await Promise.resolve();

			expect(byId('c')).toHaveFocus();
			expect(byId('c').tabIndex).toBe(0);
		});

		it('moves focus to the one before when the focused last control is removed', async () => {
			mount(THREE);
			byId('c').focus();

			byId('c').remove();
			await Promise.resolve();

			expect(byId('b')).toHaveFocus();
		});

		it('moves focus on when the focused control is disabled', async () => {
			mount(THREE);
			byId('a').focus();

			(byId('a') as HTMLButtonElement).disabled = true;
			await Promise.resolve();

			expect(byId('b')).toHaveFocus();
		});

		it('does not pull focus back when the user had left the toolbar', async () => {
			mount(THREE);
			byId('b').focus();
			byId('after').focus();

			byId('b').remove();
			await Promise.resolve();

			expect(byId('after')).toHaveFocus();
			expect(byId('c').tabIndex).toBe(0);
		});

		it('does not pull focus back after focus left to nowhere', async () => {
			mount(THREE);
			byId('b').focus();
			byId('b').blur();
			// The leave is decided a microtask after focusout.
			await Promise.resolve();

			byId('b').remove();
			await Promise.resolve();

			expect(document.body).toHaveFocus();
		});

		it('follows focus moved between controls, then recovers it when that control goes', async () => {
			mount(THREE);
			byId('a').focus();
			byId('b').focus();

			byId('b').remove();
			await Promise.resolve();

			expect(byId('c')).toHaveFocus();
		});

		it('recovers focus when the browser blurs a control as it is disabled', async () => {
			mount(THREE);
			byId('b').focus();

			(byId('b') as HTMLButtonElement).disabled = true;
			byId('b').dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
			await Promise.resolve();

			expect(byId('c')).toHaveFocus();
		});

		it('does not take focus when a control is removed and focus was never in the toolbar', async () => {
			mount(THREE);

			byId('a').remove();
			await Promise.resolve();

			expect(document.body).toHaveFocus();
			expect(byId('b').tabIndex).toBe(0);
		});

		it('leaves focus in a field when the tab stop control is removed', async () => {
			mount('<button id="a">A</button><input id="f"><button id="c">C</button>');
			byId('f').focus();

			byId('a').remove();
			await Promise.resolve();

			expect(byId('f')).toHaveFocus();
			expect(byId('c').tabIndex).toBe(0);
		});

		it('leaves focus on the page when the only focused control is removed', async () => {
			mount('<button id="a">A</button>');
			byId('a').focus();

			expect(() => byId('a').remove()).not.toThrow();
			await Promise.resolve();

			expect(document.body).toHaveFocus();
		});

		it('moves focus to the new control in the old one\'s place when every control is replaced', async () => {
			const bar = mount(THREE);
			byId('b').focus();

			bar.innerHTML = '<button id="x">X</button><button id="y">Y</button>';
			await Promise.resolve();

			expect(byId('y')).toHaveFocus();
			expect(byId('y').tabIndex).toBe(0);
		});

		it('moves focus to the first control when every control is replaced by fewer', async () => {
			const bar = mount(THREE);
			byId('c').focus();

			bar.innerHTML = '<button id="x">X</button>';
			await Promise.resolve();

			expect(byId('x')).toHaveFocus();
		});

		it('moves focus to a Pause button swapped in for the focused Play button', async () => {
			mount('<button id="back">Back</button><button id="play">Play</button><button id="next">Next</button>');
			byId('play').focus();

			const pause = document.createElement('button');
			pause.id = 'pause';
			byId('play').replaceWith(pause);
			await Promise.resolve();

			expect(byId('pause')).toHaveFocus();
			expect(byId('pause').tabIndex).toBe(0);
		});

		it('recovers focus when the observer reports the removal after the focusout is decided', async () => {
			// jsdom runs observer callbacks ahead of microtasks queued earlier.
			// Browsers queue them in order, so the focusout decision comes first.
			const Native = MutationObserver;
			vi.stubGlobal(
				'MutationObserver',
				class extends Native {
					constructor(callback: MutationCallback) {
						super((records, observer) => queueMicrotask(() => callback(records, observer)));
					}
				}
			);
			mount(THREE);
			byId('b').focus();

			byId('b').dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
			byId('b').remove();
			for (let i = 0; i < 4; i++) await Promise.resolve();

			expect(byId('c')).toHaveFocus();
		});

		it('settles a focusout to nowhere on its own a microtask later', async () => {
			mount(THREE);
			byId('b').focus();
			byId('b').blur();
			await Promise.resolve();

			// Focus left, so a later change in the toolbar must not pull it back.
			(byId('b') as HTMLButtonElement).disabled = true;
			await Promise.resolve();

			expect(document.body).toHaveFocus();
		});

		it('forgets a pending focusout when focus comes back into the toolbar', async () => {
			mount(THREE);
			byId('b').focus();
			byId('b').dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
			byId('c').focus();
			await Promise.resolve();

			byId('c').remove();
			await Promise.resolve();

			expect(byId('b')).toHaveFocus();
		});

		it('recovers focus when the browser sends focusout while the control is still connected, then removes it', async () => {
			mount(THREE);
			byId('b').focus();

			// What Chromium does on remove(): focusout first, still connected.
			byId('b').dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
			byId('b').remove();
			await Promise.resolve();
			await Promise.resolve();

			expect(byId('c')).toHaveFocus();
		});

		// jsdom leaves relatedTarget empty on its own focus moves, so these send the
		// focusout a browser sends.
		const focusOut = (from: string, to: Element | null) =>
			byId(from).dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: to }));

		it('still recovers focus after focus moved to another control in the toolbar', async () => {
			mount(THREE);
			byId('b').focus();
			focusOut('b', byId('c'));

			byId('b').remove();
			await Promise.resolve();

			expect(byId('c')).toHaveFocus();
		});

		it('stops recovering focus once focus moved to something outside the toolbar', async () => {
			mount(THREE);
			byId('b').focus();
			focusOut('b', byId('after'));

			byId('b').remove();
			await Promise.resolve();

			expect(byId('c')).not.toHaveFocus();
		});

		it('keeps focus where it is when another control is removed', async () => {
			mount(THREE);
			byId('a').focus();

			byId('c').remove();
			await Promise.resolve();

			expect(byId('a')).toHaveFocus();
		});
	});

	describe('teardown', () => {
		it('stops answering keys after teardown', () => {
			mount(THREE);
			teardown!();
			teardown = undefined;
			byId('a').focus();

			expect(press('ArrowRight').defaultPrevented).toBe(false);
			expect(byId('a')).toHaveFocus();
		});

		it('stops watching for new controls after teardown', async () => {
			const bar = mount(THREE);
			teardown!();
			teardown = undefined;

			const added = document.createElement('button');
			bar.appendChild(added);
			await Promise.resolve();

			expect(added.hasAttribute('tabindex')).toBe(false);
		});

		it('removes every listener it added', () => {
			const bar = mount(THREE);
			const remove = vi.spyOn(bar, 'removeEventListener');

			teardown!();
			teardown = undefined;

			expect(remove.mock.calls.map(([type]) => type).sort()).toEqual(['focusin', 'focusout', 'keydown']);
		});

		it('stops following focus after teardown', () => {
			mount(THREE);
			teardown!();
			teardown = undefined;

			byId('c').focus();

			expect(byId('c').tabIndex).toBe(-1);
		});
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		// Whatever keys are pressed, focus stays on an enabled control inside the
		// toolbar, and that control is the only tab stop.
		it('keeps exactly one tab stop, on the focused control', () => {
			fc.assert(
				fc.property(
					fc.array(fc.boolean(), { minLength: 1, maxLength: 6 }),
					fc.array(fc.constantFrom('ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Tab', 'a'), {
						maxLength: 15
					}),
					fc.boolean(),
					(disabled, keys, rtl) => {
						const html = disabled
							.map((off, i) => `<button id="i${i}"${off ? ' disabled' : ''}>${i}</button>`)
							.join('');
						const bar = mount(html, 'horizontal', rtl ? 'rtl' : 'ltr');
						const enabled = toolbarItems(bar);
						enabled[0]?.focus();
						for (const key of keys) press(key);
						// A disabled button reports tabIndex 0 but is never a tab stop.
						const stops = Array.from(bar.querySelectorAll('button')).filter((b) => !b.disabled && b.tabIndex === 0);
						const ok =
							enabled.length === 0
								? stops.length === 0
								: stops.length === 1 && stops[0] === document.activeElement && !stops[0]!.disabled;
						teardown!();
						teardown = undefined;
						return ok;
					}
				),
				{ seed: FUZZ_SEED, numRuns: 100 }
			);
		}, scaledTimeout(1000));
	});
});
