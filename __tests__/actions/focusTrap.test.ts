import { describe, it, expect, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import { scaledTimeout } from '../helpers/fuzzBudget';
import {
	FOCUSABLE_SELECTOR,
	isTabbable,
	nextFocusTarget,
	trapTab
} from '../../src/lib/actions/focusTrap';

const FUZZ_SEED = 20260702;

afterEach(() => {
	document.body.innerHTML = '';
});

function build(html: string): HTMLElement {
	document.body.innerHTML = html;
	return document.body.firstElementChild as HTMLElement;
}

const q = <T extends HTMLElement = HTMLElement>(selector: string) =>
	document.querySelector(selector) as T;

function tabEvent(shiftKey = false, key = 'Tab') {
	return new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
}

describe('isTabbable', () => {
	it.each([
		['a button', '<button id="t">x</button>', true],
		['a link with href', '<a id="t" href="#x">x</a>', true],
		['a text input', '<input id="t">', true],
		['a hidden input', '<input id="t" type="hidden">', false],
		['a disabled button', '<button id="t" disabled>x</button>', false],
		['a disabled input', '<input id="t" disabled>', false],
		['a div with tabindex 0', '<div id="t" tabindex="0"></div>', true],
		['a div with tabindex -1', '<div id="t" tabindex="-1"></div>', false],
		['an element with the hidden attribute', '<button id="t" hidden>x</button>', false],
		['a button inside a hidden parent', '<div hidden><button id="t">x</button></div>', false],
		['an inert button', '<button id="t" inert>x</button>', false],
		['a button inside an inert parent', '<div inert><button id="t">x</button></div>', false],
		['a display none button', '<button id="t" style="display:none">x</button>', false],
		['a button inside a display none parent', '<div style="display:none"><button id="t">x</button></div>', false],
		['a visibility hidden button', '<button id="t" style="visibility:hidden">x</button>', false],
		['a button in a disabled fieldset', '<fieldset disabled><button id="t">x</button></fieldset>', false]
	])('%s', (_name, html, expected) => {
		build(`<div>${html}</div>`);
		expect(isTabbable(q('#t'))).toBe(expected);
	});

	it('treats an element with no window as tabbable', () => {
		const detached = document.implementation.createHTMLDocument('x').createElement('button');
		const view = { defaultView: null };
		Object.defineProperty(detached, 'ownerDocument', { value: view });
		expect(isTabbable(detached)).toBe(true);
	});
});

describe('FOCUSABLE_SELECTOR', () => {
	it('finds buttons, links, fields and tabindex elements, not plain text', () => {
		const root = build(
			'<div><button></button><a href="#"></a><input><select></select><textarea></textarea><div tabindex="0"></div><p></p><span></span><a>no href</a></div>'
		);
		expect(root.querySelectorAll(FOCUSABLE_SELECTOR)).toHaveLength(6);
	});
});

describe('FOCUSABLE_SELECTOR, each kind', () => {
	it.each([
		['an area with href', '<map><area id="t" href="#x"></map>', true],
		['an iframe', '<iframe id="t"></iframe>', true],
		['a summary', '<details><summary id="t">s</summary></details>', true],
		['audio with controls', '<audio id="t" controls></audio>', true],
		['audio without controls', '<audio id="t"></audio>', false],
		['video with controls', '<video id="t" controls></video>', true],
		['video without controls', '<video id="t"></video>', false],
		['a contenteditable element', '<div id="t" contenteditable="true"></div>', true],
		['a contenteditable=false element', '<div id="t" contenteditable="false"></div>', false]
	])('%s', (_name, html, expected) => {
		build(`<div>${html}</div>`);
		expect(q('#t').matches(FOCUSABLE_SELECTOR)).toBe(expected);
	});
});

describe('nextFocusTarget', () => {
	function list(count = 3) {
		const html = Array.from({ length: count }, (_, i) => `<button id="b${i}">${i}</button>`).join('');
		const root = build(`<div id="box" tabindex="-1">${html}</div>`);
		return {
			root,
			items: Array.from(root.querySelectorAll<HTMLElement>('button'))
		};
	}

	it('wraps Tab on the last element to the first', () => {
		const { items } = list();
		expect(nextFocusTarget(items, items[2]!, 'forward')).toBe(items[0]);
	});

	it('wraps Shift+Tab on the first element to the last', () => {
		const { items } = list();
		expect(nextFocusTarget(items, items[0]!, 'backward')).toBe(items[2]);
	});

	it('leaves a step in the middle to the browser', () => {
		const { items } = list();
		expect(nextFocusTarget(items, items[1]!, 'forward')).toBeNull();
		expect(nextFocusTarget(items, items[1]!, 'backward')).toBeNull();
		expect(nextFocusTarget(items, items[0]!, 'forward')).toBeNull();
		expect(nextFocusTarget(items, items[2]!, 'backward')).toBeNull();
	});

	it('sends Tab from the container to the first and Shift+Tab to the last', () => {
		const { root, items } = list();
		expect(nextFocusTarget(items, root, 'forward')).toBe(items[0]);
		expect(nextFocusTarget(items, root, 'backward')).toBe(items[2]);
	});

	it('pulls focus in from outside the list, and from nothing', () => {
		const { items } = list();
		expect(nextFocusTarget(items, document.body, 'forward')).toBe(items[0]);
		expect(nextFocusTarget(items, document.body, 'backward')).toBe(items[2]);
		expect(nextFocusTarget(items, null, 'forward')).toBe(items[0]);
		expect(nextFocusTarget(items, null, 'backward')).toBe(items[2]);
	});

	it('sends focus from an untabbable element past the ends back to the edge', () => {
		const root = build(
			'<div><i id="pre" tabindex="-1"></i><button id="a"></button><i id="mid" tabindex="-1"></i><button id="b"></button><i id="post" tabindex="-1"></i></div>'
		);
		const items = Array.from(root.querySelectorAll<HTMLElement>('button'));
		expect(nextFocusTarget(items, q('#pre'), 'backward')).toBe(items[1]);
		expect(nextFocusTarget(items, q('#pre'), 'forward')).toBe(items[0]);
		expect(nextFocusTarget(items, q('#post'), 'forward')).toBe(items[0]);
		expect(nextFocusTarget(items, q('#post'), 'backward')).toBe(items[1]);
		expect(nextFocusTarget(items, q('#mid'), 'forward')).toBeNull();
		expect(nextFocusTarget(items, q('#mid'), 'backward')).toBeNull();
	});

	it('skips disabled, hidden and inert elements when finding the ends', () => {
		const root = build(
			'<div><button id="d" disabled></button><button id="h" hidden></button><button id="i" inert></button><button id="a"></button><button id="m"></button><button id="b"></button><button id="d2" disabled></button></div>'
		);
		const items = Array.from(root.querySelectorAll<HTMLElement>('button'));
		expect(nextFocusTarget(items, q('#b'), 'forward')).toBe(q('#a'));
		expect(nextFocusTarget(items, q('#a'), 'backward')).toBe(q('#b'));
	});

	it('returns null when nothing can take focus', () => {
		const root = build('<div><button disabled></button></div>');
		const items = Array.from(root.querySelectorAll<HTMLElement>('button'));
		expect(nextFocusTarget(items, root, 'forward')).toBeNull();
		expect(nextFocusTarget([], root, 'backward')).toBeNull();
	});

	it('wraps a single element onto itself', () => {
		const { items } = list(1);
		expect(nextFocusTarget(items, items[0]!, 'forward')).toBe(items[0]);
		expect(nextFocusTarget(items, items[0]!, 'backward')).toBe(items[0]);
	});
});

describe('trapTab', () => {
	function dialog(count: number) {
		const buttons = Array.from({ length: count }, (_, i) => `<button id="b${i}">${i}</button>`).join('');
		build(`<button id="outside-before">o</button><div id="box" tabindex="-1">${buttons}</div><button id="outside-after">o</button>`);
		return q('#box');
	}

	it('moves focus from the last to the first on Tab, and stops the browser', () => {
		const box = dialog(3);
		q('#b2').focus();
		const event = tabEvent();
		trapTab(event, box);
		expect(event.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(q('#b0'));
	});

	it('moves focus from the first to the last on Shift+Tab', () => {
		const box = dialog(3);
		q('#b0').focus();
		const event = tabEvent(true);
		trapTab(event, box);
		expect(event.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(q('#b2'));
	});

	it('moves focus from the container to the first on Tab and the last on Shift+Tab', () => {
		const box = dialog(3);
		box.focus();
		trapTab(tabEvent(), box);
		expect(document.activeElement).toBe(q('#b0'));
		box.focus();
		trapTab(tabEvent(true), box);
		expect(document.activeElement).toBe(q('#b2'));
	});

	it('leaves a step in the middle alone', () => {
		const box = dialog(3);
		q('#b1').focus();
		const event = tabEvent();
		trapTab(event, box);
		expect(event.defaultPrevented).toBe(false);
		expect(document.activeElement).toBe(q('#b1'));
	});

	it('keeps focus on the container when nothing inside can take it', () => {
		const box = dialog(0);
		box.focus();
		for (const shift of [false, true]) {
			const event = tabEvent(shift);
			trapTab(event, box);
			expect(event.defaultPrevented).toBe(true);
			expect(document.activeElement).toBe(box);
		}
	});

	it('pulls focus in from the page behind', () => {
		const box = dialog(2);
		q('#outside-after').focus();
		trapTab(tabEvent(), box);
		expect(document.activeElement).toBe(q('#b0'));
	});

	it('moves focus without scrolling the page', () => {
		const box = dialog(2);
		const focus = vi.spyOn(HTMLElement.prototype, 'focus');
		q('#b1').focus();
		focus.mockClear();
		trapTab(tabEvent(), box);
		expect(focus).toHaveBeenCalledWith({ preventScroll: true });
		focus.mockClear();
		const empty = dialog(0);
		trapTab(tabEvent(), empty);
		expect(focus).toHaveBeenCalledWith({ preventScroll: true });
		focus.mockRestore();
	});

	it('ignores other keys and events already handled', () => {
		const box = dialog(2);
		q('#b1').focus();
		const other = tabEvent(false, 'Enter');
		trapTab(other, box);
		expect(other.defaultPrevented).toBe(false);
		expect(document.activeElement).toBe(q('#b1'));

		const handled = tabEvent();
		handled.preventDefault();
		trapTab(handled, box);
		expect(document.activeElement).toBe(q('#b1'));
	});

	it(`never lets focus leave over a seeded random walk of Tab and Shift+Tab (seed ${FUZZ_SEED})`, () => {
		const item = fc.constantFrom('ok', 'ok', 'ok', 'disabled', 'hidden', 'inert', 'negative');
		// trapTab costs about a millisecond per press in jsdom: it queries every focusable
		// and checks each one's styles on every press, so cost scales with the walk. 40 runs
		// (about 235 presses) reach every class of press: empty trap, both wraps, pull in from
		// the container and from either side, and pass-through. Mutation testing shows they
		// kill every focusTrap mutant the 200 run walk did, and the planted focus bugs fail it.
		fc.assert(
			fc.property(
				fc.array(item, { minLength: 0, maxLength: 8 }),
				fc.array(fc.boolean(), { minLength: 1, maxLength: 40 }),
				fc.constantFrom('container', 'first', 'before', 'after'),
				(kinds, presses, start) => {
					const attr = { ok: '', disabled: 'disabled', hidden: 'hidden', inert: 'inert', negative: 'tabindex="-1"' };
					const buttons = kinds.map((k, i) => `<button id="b${i}" ${attr[k]}>${i}</button>`).join('');
					build(`<button id="pre">p</button><div id="box" tabindex="-1">${buttons}</div><button id="post">p</button>`);
					const box = q('#box');
					const inside = Array.from(box.children) as HTMLElement[];
					const ok = inside.filter((_, i) => kinds[i] === 'ok');
					const startOn = { container: box, first: ok[0] ?? box, before: q('#pre'), after: q('#post') }[start];
					startOn.focus();
					// Where focus should be, as an index into ok (-1: not on a tabbable button).
					let at = startOn === ok[0] ? 0 : -1;
					// The browser's own step is the next enabled button in document order.
					const order = [q('#pre'), ...ok, q('#post')];
					for (const shift of presses) {
						const event = tabEvent(shift);
						trapTab(event, box);
						if (!event.defaultPrevented) {
							const now = order.indexOf(document.activeElement as HTMLElement);
							order[now + (shift ? -1 : 1)]?.focus();
						}
						// Tab wraps from the last to the first, Shift+Tab from the first to the last,
						// and either key from the container or outside lands on the matching end.
						at = shift ? (at <= 0 ? ok.length - 1 : at - 1) : (at + 1) % ok.length;
						expect(box.contains(document.activeElement)).toBe(true);
						expect(document.activeElement).toBe(ok.length ? ok[at] : box);
					}
				}
			),
			{ seed: FUZZ_SEED, numRuns: 40 }
		);
	}, scaledTimeout(600));
});

describe('the work one Tab press costs', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		document.body.innerHTML = '';
	});

	it.each(['forward', 'backward'])('reads the style of each element at most twice going %s', (way) => {
		document.body.innerHTML =
			'<div><section><div id="box" tabindex="-1"><div><p><button>a</button><button>b</button><button>c</button><button>d</button></p></div></div></section></div>';
		const box = document.getElementById('box')!;
		const real = window.getComputedStyle.bind(window);
		const reads = new Map<Element, number>();
		vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
			reads.set(element, (reads.get(element) ?? 0) + 1);
			return real(element);
		});
		box.focus();
		trapTab(
			new KeyboardEvent('keydown', { key: 'Tab', shiftKey: way === 'backward', cancelable: true }),
			box
		);
		// A button is read for visibility and for display; an ancestor, shared by
		// all four, for display only.
		expect(Math.max(...reads.values())).toBeLessThanOrEqual(2);
		const ancestors = [...reads].filter(([element]) => element.tagName !== 'BUTTON');
		expect(ancestors.map(([, count]) => count)).toEqual(ancestors.map(() => 1));
	});
});

describe('trapTab, when the browser cannot be trusted with the step', () => {
	afterEach(() => {
		document.body.innerHTML = '';
		vi.useRealTimers();
	});

	function sheet(): HTMLElement {
		build('<button id="outside">o</button><div id="box" tabindex="-1"><button id="b0">0</button><button id="b1">1</button><button id="b2">2</button></div>');
		return q('#box');
	}

	it('brings focus back to the next control when the browser step leaves, as Safari default Tab does', () => {
		vi.useFakeTimers();
		const box = sheet();
		q('#b0').focus();
		const event = tabEvent();
		trapTab(event, box);
		expect(event.defaultPrevented).toBe(false);
		// Safari skipped b1 and b2 and left the sheet.
		(document.activeElement as HTMLElement).blur();
		vi.runAllTimers();
		expect(document.activeElement).toBe(q('#b1'));
	});

	it('brings Shift+Tab back to the previous control, and wraps when nothing is ahead', () => {
		vi.useFakeTimers();
		const box = sheet();
		q('#b1').focus();
		trapTab(tabEvent(true), box);
		q('#outside').focus();
		vi.runAllTimers();
		expect(document.activeElement).toBe(q('#b0'));
	});

	it('brings Shift+Tab back to the nearest control behind, not the first', () => {
		vi.useFakeTimers();
		build('<button id="outside">o</button><div id="box" tabindex="-1"><button id="b0">0</button><button id="b1">1</button><button id="b2">2</button><button id="b3">3</button></div>');
		q('#b2').focus();
		trapTab(tabEvent(true), q('#box'));
		q('#outside').focus();
		vi.runAllTimers();
		expect(document.activeElement).toBe(q('#b1'));
	});

	it('leaves a step the browser kept inside alone', () => {
		vi.useFakeTimers();
		const box = sheet();
		q('#b0').focus();
		trapTab(tabEvent(), box);
		q('#b2').focus();
		vi.runAllTimers();
		expect(document.activeElement).toBe(q('#b2'));
	});

	it('does nothing once the container has gone', () => {
		vi.useFakeTimers();
		const box = sheet();
		q('#b0').focus();
		trapTab(tabEvent(), box);
		box.remove();
		vi.runAllTimers();
		expect(document.activeElement).toBe(document.body);
	});

	it('wraps to the next control that takes focus, and leaves the key alone when none does', () => {
		const box = sheet();
		const refuse = (el: HTMLElement) => (el.focus = () => {});
		refuse(q('#b0'));
		q('#b2').focus();
		const event = tabEvent();
		trapTab(event, box);
		expect(event.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(q('#b1'));
		// From the container itself, with no control taking focus, the key is left alone.
		refuse(q('#b1'));
		refuse(q('#b2'));
		box.focus();
		const none = tabEvent();
		trapTab(none, box);
		expect(none.defaultPrevented).toBe(false);
		expect(document.activeElement).toBe(box);
	});

	it('skips a control the browser does not draw, such as one in a closed details', () => {
		build('<div id="box" tabindex="-1"><button id="b0">0</button><button id="hid">h</button></div>');
		(q('#hid') as HTMLElement & { checkVisibility: () => boolean }).checkVisibility = () => false;
		q('#b0').focus();
		const event = tabEvent();
		trapTab(event, q('#box'));
		// b0 is now the only stop, so it is both ends: Tab wraps to it.
		expect(event.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(q('#b0'));
	});

	it('counts a named radio group as one stop, on its checked radio', () => {
		build(`<div id="box">
			<button id="first">f</button>
			<input type="radio" name="g" id="r1"><input type="radio" name="g" id="r2" checked><input type="radio" name="g" id="r3">
			<input type="radio" name="h" id="h1"><input type="radio" name="h" id="h2">
			<form id="f1"><input type="radio" name="g" id="fg"></form>
			<input type="radio" id="loose">
		</div>`);
		const all = [...q('#box').querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
		// Shift+Tab from the first goes to the last stop, the unnamed radio.
		expect(nextFocusTarget(all, q('#first'), 'backward')?.id).toBe('loose');
		q('#loose').focus();
		const event = tabEvent();
		trapTab(event, q('#box'));
		expect(document.activeElement).toBe(q('#first'));
		// Tab from the container lands on the first stop; Shift+Tab, with the
		// last stop a group, lands on its checked radio.
		build(`<div id="box" tabindex="-1"><button id="first">f</button>
			<input type="radio" name="g" id="r1"><input type="radio" name="g" id="r2" checked><input type="radio" name="g" id="r3"></div>`);
		const radios = [...q('#box').querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
		expect(nextFocusTarget(radios, q('#box'), 'backward')?.id).toBe('r2');
		build(`<div id="box" tabindex="-1"><button id="first">f</button>
			<input type="radio" name="g" id="n1"><input type="radio" name="g" id="n2"></div>`);
		const unchecked = [...q('#box').querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
		expect(nextFocusTarget(unchecked, q('#box'), 'backward')?.id).toBe('n1');
		// Another form, or no name, is another stop.
		build(`<div id="box" tabindex="-1"><input type="radio" name="g" id="a" checked>
			<form><input type="radio" name="g" id="b"></form><input type="radio" id="c"><input type="radio" id="d"></div>`);
		const mixed = [...q('#box').querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
		expect(nextFocusTarget(mixed, q('#box'), 'forward')?.id).toBe('a');
		expect(nextFocusTarget(mixed, q('#box'), 'backward')?.id).toBe('d');
		expect(nextFocusTarget(mixed, q('#b'), 'forward')).toBeNull();
		expect(nextFocusTarget(mixed, q('#c'), 'forward')).toBeNull();
		// Only radios form a group: named text inputs and checkboxes are a stop each,
		// and a text input of the same name does not stand in for the group.
		build(`<div id="box" tabindex="-1"><input name="g" id="t1"><input type="checkbox" name="g" id="k1"><input type="checkbox" name="g" id="k2">
			<input type="radio" name="g" id="q1"><input type="radio" name="g" id="q2"><input name="g" id="t2"></div>`);
		const named = [...q('#box').querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
		expect(nextFocusTarget(named, q('#t2'), 'forward')?.id).toBe('t1');
		expect(nextFocusTarget(named, q('#t1'), 'backward')?.id).toBe('t2');
		// The trap's ends are those stops: from the last it wraps to t1, and
		// Shift+Tab from the container goes to t2.
		q('#t2').focus();
		trapTab(tabEvent(), q('#box'));
		expect(document.activeElement).toBe(q('#t1'));
		q('#box').focus();
		trapTab(tabEvent(true), q('#box'));
		expect(document.activeElement).toBe(q('#t2'));
		// A group made only of unchecked radios after a same-name text input keeps its first radio.
		build(`<div id="box" tabindex="-1"><input name="g" id="u0"><input type="radio" name="g" id="u1"><input type="radio" name="g" id="u2"></div>`);
		const tail = [...q('#box').querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
		expect(nextFocusTarget(tail, q('#box'), 'backward')?.id).toBe('u1');
	});
});

describe('trapTab in Safari, which skips buttons on Tab', () => {
	const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15';
	const IOS_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
	const CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
	const EDGE_ANDROID = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 EdgA/131.0';
	const WKWEBVIEW = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
	const ANDROID_WEBVIEW = 'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36';
	const JSDOM = 'Mozilla/5.0 (darwin) AppleWebKit/537.36 (KHTML, like Gecko) jsdom/29.1.1';

	function as(userAgent: string) {
		vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
	}

	afterEach(() => {
		vi.restoreAllMocks();
		document.body.innerHTML = '';
	});

	function sheet(): HTMLElement {
		build('<button id="outside">o</button><div id="box" tabindex="-1"><div id="grab" tabindex="0">g</div><button id="b0">0</button><button id="b1">1</button><button id="b2">2</button></div>');
		return q('#box');
	}

	for (const [name, ua] of [['Safari', SAFARI], ['Chrome on iOS', IOS_CHROME], ['an app on WKWebView', WKWEBVIEW]] as const) {
		it(`${name}: takes each step between the ends itself, both ways`, () => {
			as(ua);
			const box = sheet();
			q('#grab').focus();
			for (const id of ['b0', 'b1', 'b2']) {
				const event = tabEvent();
				trapTab(event, box);
				expect(event.defaultPrevented).toBe(true);
				expect(document.activeElement).toBe(q(`#${id}`));
			}
			for (const id of ['b1', 'b0', 'grab']) {
				const event = tabEvent(true);
				trapTab(event, box);
				expect(event.defaultPrevented).toBe(true);
				expect(document.activeElement).toBe(q(`#${id}`));
			}
		});
	}

	for (const [name, ua] of [['Chrome', CHROME], ['Edge on Android', EDGE_ANDROID], ['an Android WebView', ANDROID_WEBVIEW], ['jsdom', JSDOM]] as const) {
		it(`${name}: leaves the step to the browser`, () => {
			as(ua);
			const box = sheet();
			q('#grab').focus();
			const event = tabEvent();
			trapTab(event, box);
			expect(event.defaultPrevented).toBe(false);
			expect(document.activeElement).toBe(q('#grab'));
		});
	}

	it('steps into and out of an open shadow root, and from a control that is not a stop', () => {
		as(SAFARI);
		build('<div id="box" tabindex="-1"><button id="b0">0</button><span id="host"></span><span id="plain" tabindex="-1">p</span><button id="b1">1</button></div>');
		const root = q('#host').attachShadow({ mode: 'open' });
		root.innerHTML = '<button id="s1">s1</button><button id="s2">s2</button>';
		const box = q('#box');
		q('#b0').focus();
		trapTab(tabEvent(), box);
		expect(root.activeElement?.id).toBe('s1');
		trapTab(tabEvent(), box);
		expect(root.activeElement?.id).toBe('s2');
		trapTab(tabEvent(), box);
		expect(document.activeElement).toBe(q('#b1'));
		trapTab(tabEvent(true), box);
		expect(root.activeElement?.id).toBe('s2');
		// From an element between stops, the nearest stop each way.
		q('#plain').focus();
		trapTab(tabEvent(), box);
		expect(document.activeElement).toBe(q('#b1'));
		q('#plain').focus();
		trapTab(tabEvent(true), box);
		expect(root.activeElement?.id).toBe('s2');
	});

	it('keeps one stop per radio group, and wraps back onto the control when nothing else takes focus', () => {
		as(SAFARI);
		build('<div id="box" tabindex="-1"><button id="b0">0</button><input type="radio" name="g" id="r1"><input type="radio" name="g" id="r2" checked><button id="b1">1</button><button id="b2">2</button></div>');
		const box = q('#box');
		q('#b0').focus();
		trapTab(tabEvent(), box);
		expect(document.activeElement).toBe(q('#r2'));
		trapTab(tabEvent(), box);
		expect(document.activeElement).toBe(q('#b1'));
		for (const id of ['b0', 'r2', 'b1', 'b2']) q(`#${id}`).focus = () => {};
		q('#b1').focus = HTMLElement.prototype.focus;
		q('#b1').focus();
		q('#b1').focus = () => {};
		const event = tabEvent();
		trapTab(event, box);
		// b1 is focused and is tried last, for the wrap, so the step lands back on it.
		expect(document.activeElement).toBe(q('#b1'));
		expect(event.defaultPrevented).toBe(true);
	});

	it('leaves the key to the browser when no stop takes focus', () => {
		as(SAFARI);
		build('<div id="box" tabindex="-1"><button id="b0">0</button><span id="mid" tabindex="-1">m</span><button id="b1">1</button></div>');
		q('#mid').focus();
		q('#b0').focus = () => {};
		q('#b1').focus = () => {};
		const event = tabEvent();
		trapTab(event, q('#box'));
		expect(event.defaultPrevented).toBe(false);
		expect(document.activeElement).toBe(q('#mid'));
	});
});

describe('trapTab under another modal', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('leaves the key alone when its container is inert, so the modal on top gets it', () => {
		build('<div id="under" inert tabindex="-1"><button id="u0">u</button></div><div id="top" tabindex="-1"><button id="t0">0</button><button id="t1">1</button></div>');
		q('#t1').focus();
		const event = tabEvent();
		trapTab(event, q('#under'));
		expect(event.defaultPrevented).toBe(false);
		expect(document.activeElement).toBe(q('#t1'));
		trapTab(event, q('#top'));
		expect(event.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(q('#t0'));
	});

	it('leaves it alone inside an inert ancestor too', () => {
		build('<div inert><div id="under" tabindex="-1"></div></div><button id="b">b</button>');
		q('#b').focus();
		const event = tabEvent();
		trapTab(event, q('#under'));
		expect(event.defaultPrevented).toBe(false);
	});
});
