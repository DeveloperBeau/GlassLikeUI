import { describe, it, expect, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import { isToolbarItem, ownsArrowKeys, toolbarFocus, toolbarItems } from '../../src/lib/actions/toolbarFocus';

const FUZZ_SEED = 20261203;

let teardown: (() => void) | undefined;

afterEach(() => {
	teardown?.();
	teardown = undefined;
	document.body.innerHTML = '';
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

		expect(toolbarItems(byId('bar')).map((el) => el.id)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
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

		it('drops a field whose type turns hidden', async () => {
			mount(`<input id="a"><button id="b">B</button>`);
			expect(byId('a').tabIndex).toBe(0);

			byId('a').setAttribute('type', 'hidden');
			await Promise.resolve();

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
		});
	});
});
