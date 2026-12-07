import { describe, it, expect, vi, afterEach } from 'vitest';
import fc from 'fast-check';
import {
	swipeActions,
	edgeSign,
	edgeForOffset,
	edgeMostAction,
	readDirection,
	clampSwipeOffset,
	resolveSwipeState,
	offsetForState,
	type SwipeActionsOptions,
	type SwipeDirection
} from '../../src/lib/actions/swipeActions';

/**
 * Actions on both edges of one row, as SwiftUI allows one `.swipeActions` per
 * edge. The drag direction picks the edge, dir="rtl" swaps the sides, focus on
 * an action opens its edge, and only one row is open at a time.
 */

const FUZZ_SEED = 20261205;
const ROW = 320;
const STRIP = 120;

const cleanups: (() => void)[] = [];
afterEach(() => {
	while (cleanups.length) cleanups.pop()!();
	document.body.innerHTML = '';
});

function fire(target: HTMLElement, type: string, clientX: number, clientY = 100) {
	const ev = new Event(type, { bubbles: true, cancelable: true });
	Object.assign(ev, { pointerId: 1, button: 0, clientX, clientY });
	target.dispatchEvent(ev);
}

/** One drag from `from` to `to`, released there. */
function drag(node: HTMLElement, from: number, to: number) {
	fire(node, 'pointerdown', from);
	fire(node, 'pointermove', (from + to) / 2);
	fire(node, 'pointermove', to);
	fire(node, 'pointerup', to);
}

function strip(): HTMLElement {
	const el = document.createElement('div');
	el.innerHTML = '<button>One</button><button>Two</button>';
	document.body.appendChild(el);
	return el;
}

function row(options: Partial<SwipeActionsOptions> = {}, parent: HTMLElement = document.body) {
	const node = document.createElement('div');
	parent.appendChild(node);
	const leading = strip();
	const trailing = strip();
	const onStateChange = vi.fn();
	const full = { leading: vi.fn(), trailing: vi.fn() };
	const handle = swipeActions(node, {
		rowWidth: ROW,
		leading: { actionsWidth: STRIP, actionsElement: leading, allowsFullSwipe: true, onFullSwipe: full.leading },
		trailing: { actionsWidth: STRIP, actionsElement: trailing, allowsFullSwipe: true, onFullSwipe: full.trailing },
		onStateChange,
		...options
	});
	cleanups.push(() => handle.destroy());
	return { node, leading, trailing, onStateChange, full, handle };
}

const x = (el: HTMLElement) => parseFloat(el.style.getPropertyValue('--swipe-x'));
const reveal = (el: HTMLElement, edge: 'leading' | 'trailing') =>
	el.style.getPropertyValue(`--swipe-reveal-${edge}`);

describe('edgeSign', () => {
	it('moves the content right for leading and left for trailing in LTR', () => {
		expect(edgeSign('leading')).toBe(1);
		expect(edgeSign('trailing')).toBe(-1);
		expect(edgeSign('leading', 'ltr')).toBe(1);
	});

	it('swaps the sides in RTL', () => {
		expect(edgeSign('leading', 'rtl')).toBe(-1);
		expect(edgeSign('trailing', 'rtl')).toBe(1);
	});
});

describe('edgeForOffset', () => {
	it('is null at rest and for a position that is not a number', () => {
		expect(edgeForOffset(0)).toBeNull();
		expect(edgeForOffset(-0)).toBeNull();
		expect(edgeForOffset(Number.NaN)).toBeNull();
	});

	it('reveals leading to the right and trailing to the left in LTR', () => {
		expect(edgeForOffset(1)).toBe('leading');
		expect(edgeForOffset(-1)).toBe('trailing');
		expect(edgeForOffset(0.25, 'ltr')).toBe('leading');
	});

	it('reveals trailing to the right and leading to the left in RTL', () => {
		expect(edgeForOffset(1, 'rtl')).toBe('trailing');
		expect(edgeForOffset(-1, 'rtl')).toBe('leading');
	});

	it(`agrees with edgeSign for every offset (seed ${FUZZ_SEED})`, () => {
		fc.assert(
			fc.property(
				fc.double({ noNaN: true, noDefaultInfinity: true }).filter((v) => v !== 0),
				fc.constantFrom<SwipeDirection>('ltr', 'rtl'),
				(offset, dir) => {
					const edge = edgeForOffset(offset, dir)!;
					return Math.sign(offset) === edgeSign(edge, dir);
				}
			),
			{ seed: FUZZ_SEED }
		);
	});
});

describe('geometry in RTL', () => {
	const geo = { edge: 'leading' as const, direction: 'rtl' as const, actionsWidth: 80, rowWidth: 320, allowsFullSwipe: true };

	it('clamps a leading drag to the left', () => {
		expect(clampSwipeOffset(-50, geo)).toBe(-50);
		expect(clampSwipeOffset(50, geo)).toBe(0);
	});

	it('settles and rests on the left', () => {
		expect(resolveSwipeState(-60, 0, geo)).toBe('open');
		expect(resolveSwipeState(60, 0, geo)).toBe('closed');
		expect(offsetForState('open', geo)).toBe(-80);
		expect(offsetForState('fullSwipe', geo)).toBe(-320);
	});
});

describe('edgeMostAction', () => {
	it('is the first action for leading and the last for trailing', () => {
		const el = strip();
		expect(edgeMostAction(el, 'leading')?.textContent).toBe('One');
		expect(edgeMostAction(el, 'trailing')?.textContent).toBe('Two');
	});

	it('is null for a missing or empty strip', () => {
		expect(edgeMostAction(null, 'leading')).toBeNull();
		expect(edgeMostAction(undefined, 'trailing')).toBeNull();
		expect(edgeMostAction(document.createElement('div'), 'trailing')).toBeNull();
	});

	it('is null when the edge child is not an HTML element', () => {
		const el = document.createElement('div');
		el.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
		expect(edgeMostAction(el, 'leading')).toBeNull();
	});
});

describe('readDirection', () => {
	it('is LTR with no dir attribute', () => {
		const el = document.createElement('span');
		document.body.appendChild(el);
		expect(readDirection(el)).toBe('ltr');
	});

	it('follows the nearest dir attribute', () => {
		document.body.innerHTML = '<div dir="rtl"><div dir="ltr"><span id="a"></span></div><span id="b"></span></div>';
		expect(readDirection(document.getElementById('a')!)).toBe('ltr');
		expect(readDirection(document.getElementById('b')!)).toBe('rtl');
	});

	it('reads the attribute the way HTML does, ignoring case and spaces', () => {
		document.body.innerHTML = '<div dir=" RTL "><span id="a"></span></div>';
		expect(readDirection(document.getElementById('a')!)).toBe('rtl');
	});
});

describe('swipeActions with two edges', () => {
	it('opens the leading actions on a drag to the right', () => {
		const { node, onStateChange } = row();
		drag(node, 100, 220);
		expect(node).toHaveAttribute('data-swipe-state', 'open');
		expect(node).toHaveAttribute('data-swipe-open-edge', 'leading');
		expect(x(node)).toBe(STRIP);
		expect(reveal(node, 'leading')).toBe(`${STRIP}px`);
		expect(reveal(node, 'trailing')).toBe('0px');
		expect(onStateChange).toHaveBeenLastCalledWith('open');
	});

	it('opens the trailing actions on a drag to the left', () => {
		const { node } = row();
		drag(node, 300, 180);
		expect(node).toHaveAttribute('data-swipe-open-edge', 'trailing');
		expect(x(node)).toBe(-STRIP);
		expect(reveal(node, 'trailing')).toBe(`${STRIP}px`);
		expect(reveal(node, 'leading')).toBe('0px');
	});

	it('closes and then opens the other side in one drag back past rest', () => {
		const { node } = row();
		drag(node, 300, 180);
		fire(node, 'pointerdown', 100);
		fire(node, 'pointermove', 160);
		// Halfway back: still trailing, closing.
		expect(x(node)).toBe(-60);
		expect(reveal(node, 'trailing')).toBe('60px');
		fire(node, 'pointermove', 320);
		// Past rest: the leading strip takes over.
		expect(x(node)).toBe(100);
		expect(reveal(node, 'leading')).toBe('100px');
		expect(reveal(node, 'trailing')).toBe('0px');
		fire(node, 'pointerup', 320);
		expect(node).toHaveAttribute('data-swipe-open-edge', 'leading');
	});

	it('closes when released at rest', () => {
		const { node } = row();
		drag(node, 300, 180);
		drag(node, 100, 220);
		expect(node).toHaveAttribute('data-swipe-state', 'closed');
		expect(node).not.toHaveAttribute('data-swipe-open-edge');
	});

	it('swaps the sides under dir="rtl"', () => {
		const host = document.createElement('div');
		host.dir = 'rtl';
		document.body.appendChild(host);
		const { node } = row({}, host);
		drag(node, 100, 220);
		expect(node).toHaveAttribute('data-swipe-open-edge', 'trailing');
		drag(node, 220, 100);
		drag(node, 300, 180);
		expect(node).toHaveAttribute('data-swipe-open-edge', 'leading');
		expect(x(node)).toBe(-STRIP);
	});

	it('takes an explicit direction over the markup', () => {
		const { node } = row({ direction: 'rtl' });
		drag(node, 300, 180);
		expect(node).toHaveAttribute('data-swipe-open-edge', 'leading');
	});

	it('stays put when dragged toward an edge with no actions', () => {
		const { node } = row({ leading: undefined });
		drag(node, 100, 260);
		expect(x(node)).toBe(0);
		expect(node).toHaveAttribute('data-swipe-state', 'closed');
	});

	it('runs only the swiped edge on a full swipe', () => {
		const { node, full } = row();
		drag(node, 10, 300);
		expect(full.leading).toHaveBeenCalledTimes(1);
		expect(full.trailing).not.toHaveBeenCalled();
		drag(node, 300, 300 - ROW);
		expect(full.trailing).toHaveBeenCalledTimes(1);
	});

	it('respects allowsFullSwipe per edge', () => {
		const leading = strip();
		const onFullSwipe = vi.fn();
		const { node } = row({
			leading: { actionsWidth: STRIP, actionsElement: leading, allowsFullSwipe: false, onFullSwipe }
		});
		drag(node, 10, 310);
		expect(node).toHaveAttribute('data-swipe-state', 'open');
		expect(onFullSwipe).not.toHaveBeenCalled();
	});

	it('measures each strip from its element when no width is given', () => {
		const leading = strip();
		vi.spyOn(leading, 'getBoundingClientRect').mockReturnValue({ width: 90 } as DOMRect);
		cleanups.push(() => vi.restoreAllMocks());
		const { node } = row({ leading: { actionsElement: leading } });
		drag(node, 100, 200);
		expect(x(node)).toBe(90);
	});
});

describe('one row open at a time', () => {
	it('closes an open row when another opens', () => {
		const a = row();
		const b = row();
		drag(a.node, 300, 180);
		drag(b.node, 100, 220);
		expect(a.node).toHaveAttribute('data-swipe-state', 'closed');
		expect(a.node.style.getPropertyValue('--swipe-x')).toBe('0px');
		expect(a.onStateChange).toHaveBeenLastCalledWith('closed');
		expect(b.node).toHaveAttribute('data-swipe-state', 'open');
	});

	it('closes the open row as soon as another starts to move', () => {
		const a = row();
		const b = row();
		drag(a.node, 300, 180);
		expect(a.node).toHaveAttribute('data-swipe-state', 'open');
		fire(b.node, 'pointerdown', 100);
		fire(b.node, 'pointermove', 140);
		expect(a.node).toHaveAttribute('data-swipe-state', 'closed');
	});

	it('leaves a closed row quiet', () => {
		const a = row();
		const b = row();
		drag(b.node, 100, 220);
		expect(a.onStateChange).not.toHaveBeenCalled();
	});

	it('forgets a destroyed row', () => {
		const a = row();
		drag(a.node, 300, 180);
		a.handle.destroy();
		const b = row();
		expect(() => drag(b.node, 100, 220)).not.toThrow();
		expect(a.onStateChange).not.toHaveBeenCalledWith('closed');
	});

	it('forgets a row that closed itself', () => {
		const a = row();
		const b = row();
		drag(a.node, 300, 180);
		drag(a.node, 100, 220);
		a.onStateChange.mockClear();
		drag(b.node, 100, 220);
		expect(a.onStateChange).not.toHaveBeenCalled();
	});
});

describe('keyboard and screen reader access', () => {
	it('opens an edge when focus lands on one of its actions', () => {
		const { node, leading, onStateChange } = row();
		leading.querySelector('button')!.focus();
		expect(node).toHaveAttribute('data-swipe-open-edge', 'leading');
		expect(x(node)).toBe(STRIP);
		expect(onStateChange).toHaveBeenLastCalledWith('open');
	});

	it('moves between the actions of one edge without closing it', () => {
		const { node, trailing, onStateChange } = row();
		const [one, two] = trailing.querySelectorAll('button');
		one!.focus();
		two!.focus();
		expect(node).toHaveAttribute('data-swipe-open-edge', 'trailing');
		expect(onStateChange).toHaveBeenCalledTimes(1);
	});

	it('closes when focus leaves the actions', () => {
		const { node, trailing } = row();
		const outside = document.createElement('button');
		document.body.appendChild(outside);
		trailing.querySelector('button')!.focus();
		expect(node).toHaveAttribute('data-swipe-state', 'open');
		outside.focus();
		expect(node).toHaveAttribute('data-swipe-state', 'closed');
	});

	it('closes when focus leaves the page', () => {
		const { node, trailing } = row();
		trailing.querySelector('button')!.focus();
		expect(node).toHaveAttribute('data-swipe-state', 'open');
		(document.activeElement as HTMLElement).blur();
		expect(node).toHaveAttribute('data-swipe-state', 'closed');
	});

	it('switches edges when focus moves from one strip to the other', () => {
		const { node, leading, trailing } = row();
		leading.querySelector('button')!.focus();
		trailing.querySelector('button')!.focus();
		expect(node).toHaveAttribute('data-swipe-open-edge', 'trailing');
	});

	it('ignores focus while disabled', () => {
		const { node, leading } = row({ disabled: true });
		leading.querySelector('button')!.focus();
		expect(node).toHaveAttribute('data-swipe-state', 'closed');
	});

	it('stops watching the strips once destroyed', () => {
		const { node, leading, handle } = row();
		handle.destroy();
		leading.querySelector('button')!.focus();
		expect(node).not.toHaveAttribute('data-swipe-state');
	});

	it('watches a strip swapped in by an update, and not the old one', () => {
		const { node, leading, handle } = row();
		const fresh = strip();
		handle.update({ rowWidth: ROW, leading: { actionsWidth: STRIP, actionsElement: fresh } });
		leading.querySelector('button')!.focus();
		expect(node).toHaveAttribute('data-swipe-state', 'closed');
		fresh.querySelector('button')!.focus();
		expect(node).toHaveAttribute('data-swipe-open-edge', 'leading');
	});

	it('closes an open edge whose actions an update removes', () => {
		const { node, handle } = row();
		drag(node, 100, 220);
		expect(node).toHaveAttribute('data-swipe-open-edge', 'leading');
		handle.update({ rowWidth: ROW, trailing: { actionsWidth: STRIP, actionsElement: strip() } });
		expect(node).toHaveAttribute('data-swipe-state', 'closed');
		expect(x(node)).toBe(0);
	});

	it('keeps an open edge that an update keeps', () => {
		const { node, handle, leading } = row();
		drag(node, 100, 220);
		handle.update({ rowWidth: ROW, leading: { actionsWidth: STRIP, actionsElement: leading } });
		expect(node).toHaveAttribute('data-swipe-open-edge', 'leading');
	});
});

describe('the single edge form still works', () => {
	it('puts the top level strip on the named edge', () => {
		const actionsElement = strip();
		const node = document.createElement('div');
		document.body.appendChild(node);
		const handle = swipeActions(node, { edge: 'leading', actionsWidth: 80, actionsElement, rowWidth: ROW });
		cleanups.push(() => handle.destroy());
		drag(node, 100, 200);
		expect(node).toHaveAttribute('data-swipe-open-edge', 'leading');
		drag(node, 200, 100);
		drag(node, 300, 200);
		expect(x(node)).toBe(0);
		actionsElement.querySelector('button')!.focus();
		expect(node).toHaveAttribute('data-swipe-open-edge', 'leading');
	});

	it('clears the open edge from a state element on destroy', () => {
		const stateElement = document.createElement('div');
		const { node, handle } = row({ stateElement });
		drag(node, 100, 220);
		expect(stateElement).toHaveAttribute('data-swipe-open-edge', 'leading');
		handle.destroy();
		expect(stateElement).not.toHaveAttribute('data-swipe-open-edge');
		expect(stateElement.style.getPropertyValue('--swipe-reveal-leading')).toBe('');
		expect(stateElement.style.getPropertyValue('--swipe-reveal-trailing')).toBe('');
	});
});

describe('swipeActions two edge bookkeeping', () => {
	it('reports nothing when focus leaves a strip that never opened', () => {
		const { leading, onStateChange } = row({ disabled: true });
		const button = leading.querySelector('button')!;
		button.focus();
		button.blur();
		expect(onStateChange).not.toHaveBeenCalled();
	});

	it('closes another open row that has no state callback', () => {
		const a = row({ onStateChange: undefined });
		const b = row();
		drag(a.node, 300, 180);
		expect(a.node).toHaveAttribute('data-swipe-state', 'open');
		expect(() => drag(b.node, 100, 220)).not.toThrow();
		expect(a.node).toHaveAttribute('data-swipe-state', 'closed');
	});

	it('marks no open edge after a short, slow drag that springs back', () => {
		// A second between samples, so the release is no flick.
		let t = 0;
		vi.spyOn(performance, 'now').mockImplementation(() => (t += 1000));
		cleanups.push(() => vi.restoreAllMocks());
		const { node } = row();
		drag(node, 300, 280);
		expect(node).toHaveAttribute('data-swipe-state', 'closed');
		expect(node).not.toHaveAttribute('data-swipe-open-edge');
		expect(reveal(node, 'trailing')).toBe('0px');
	});

	it('leaves another open row alone when a closed row updates', () => {
		const a = row();
		const b = row();
		drag(a.node, 300, 180);
		b.handle.update({ rowWidth: ROW, trailing: { actionsWidth: STRIP, actionsElement: strip() } });
		expect(a.node).toHaveAttribute('data-swipe-state', 'open');
	});

	it('closes another open row when focus opens this one', () => {
		const a = row();
		const b = row();
		drag(a.node, 300, 180);
		expect(a.node).toHaveAttribute('data-swipe-state', 'open');
		b.trailing.querySelector('button')!.focus();
		expect(a.node).toHaveAttribute('data-swipe-state', 'closed');
	});

	it('removes the focus listeners it added', () => {
		const leading = strip();
		const add = vi.spyOn(leading, 'addEventListener');
		const remove = vi.spyOn(leading, 'removeEventListener');
		const { handle } = row({ leading: { actionsWidth: STRIP, actionsElement: leading } });
		handle.destroy();
		const added = add.mock.calls.map(([type, fn]) => [type, fn]);
		expect(added.map(([type]) => type).sort()).toEqual(['focusin', 'focusout']);
		for (const call of added) expect(remove.mock.calls.map(([t, f]) => [t, f])).toContainEqual(call);
	});

	it('removes the old strip listeners on update', () => {
		const leading = strip();
		const remove = vi.spyOn(leading, 'removeEventListener');
		const { handle } = row({ leading: { actionsWidth: STRIP, actionsElement: leading } });
		handle.update({ rowWidth: ROW, leading: { actionsWidth: STRIP, actionsElement: strip() } });
		expect(remove.mock.calls.map(([t]) => t).sort()).toEqual(['focusin', 'focusout']);
	});
});

describe('swipeActions reads the direction when it needs it', () => {
	it('picks up a dir change made after it was attached', () => {
		const host = document.createElement('div');
		document.body.appendChild(host);
		const { node } = row({}, host);
		host.dir = 'rtl';
		drag(node, 100, 220);
		expect(node).toHaveAttribute('data-swipe-open-edge', 'trailing');
	});

	it('opens a focused leading strip on the right under dir="rtl"', () => {
		const host = document.createElement('div');
		host.dir = 'rtl';
		document.body.appendChild(host);
		const { node, leading } = row({}, host);
		leading.querySelector('button')!.focus();
		expect(x(node)).toBe(-STRIP);
	});

	it('moves an open row to the new side when an update changes the direction', () => {
		const { node, leading, handle } = row();
		drag(node, 100, 220);
		handle.update({ rowWidth: ROW, direction: 'rtl', leading: { actionsWidth: STRIP, actionsElement: leading } });
		expect(x(node)).toBe(-STRIP);
	});
});

describe('full swipe on the two edge form', () => {
	it('springs back closed after the action, as iOS does', () => {
		const { node, full, onStateChange } = row();
		drag(node, 10, 300);
		expect(full.leading).toHaveBeenCalledTimes(1);
		expect(onStateChange.mock.calls.map(([s]) => s)).toEqual(['fullSwipe', 'closed']);
		expect(node).toHaveAttribute('data-swipe-state', 'closed');
		expect(x(node)).toBe(0);
		expect(reveal(node, 'leading')).toBe('0px');
	});

	it('runs the action while the row is still swiped away', () => {
		let seen: string | null = null;
		const { node } = row({
			leading: {
				actionsWidth: STRIP,
				actionsElement: strip(),
				allowsFullSwipe: true,
				onFullSwipe: () => {
					seen = node.getAttribute('data-swipe-state');
				}
			}
		});
		drag(node, 10, 300);
		expect(seen).toBe('fullSwipe');
	});

	it('stays swiped away when the action returns true, for a row being removed', () => {
		const { node } = row({
			trailing: { actionsWidth: STRIP, actionsElement: strip(), allowsFullSwipe: true, onFullSwipe: () => true }
		});
		drag(node, 310, 10);
		expect(node).toHaveAttribute('data-swipe-state', 'fullSwipe');
		expect(x(node)).toBe(-ROW);
	});

	it('springs back for any other return value', () => {
		const { node } = row({
			trailing: {
				actionsWidth: STRIP,
				actionsElement: strip(),
				allowsFullSwipe: true,
				onFullSwipe: () => false
			}
		});
		drag(node, 310, 10);
		expect(node).toHaveAttribute('data-swipe-state', 'closed');
	});

	it('springs back with no action at all', () => {
		const { node } = row({ leading: { actionsWidth: STRIP, actionsElement: strip(), allowsFullSwipe: true } });
		drag(node, 10, 300);
		expect(node).toHaveAttribute('data-swipe-state', 'closed');
	});

	it('leaves the single edge form swiped away, as before', () => {
		const onFullSwipe = vi.fn();
		const node = document.createElement('div');
		document.body.appendChild(node);
		const handle = swipeActions(node, { edge: 'trailing', actionsWidth: 80, rowWidth: ROW, allowsFullSwipe: true, onFullSwipe });
		cleanups.push(() => handle.destroy());
		drag(node, 310, 10);
		expect(onFullSwipe).toHaveBeenCalledTimes(1);
		expect(node).toHaveAttribute('data-swipe-state', 'fullSwipe');
	});
});

describe('clicks after a swipe', () => {
	function clickable() {
		const r = row();
		const inner = document.createElement('button');
		r.node.appendChild(inner);
		const onClick = vi.fn();
		document.body.addEventListener('click', onClick);
		cleanups.push(() => document.body.removeEventListener('click', onClick));
		return { ...r, inner, onClick };
	}

	it('swallows the click that follows a swipe', () => {
		const { node, inner, onClick } = clickable();
		drag(node, 300, 180);
		const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
		inner.dispatchEvent(ev);
		expect(onClick).not.toHaveBeenCalled();
		expect(ev.defaultPrevented).toBe(true);
	});

	it('swallows only that one click', () => {
		const { node, inner, onClick } = clickable();
		drag(node, 300, 180);
		inner.click();
		inner.click();
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it('lets a later click through when the browser sends none after the swipe', async () => {
		const { node, inner, onClick } = clickable();
		drag(node, 300, 180);
		await new Promise((r) => setTimeout(r, 5));
		inner.click();
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it('leaves a tap on a closed row alone', () => {
		const { node, inner, onClick, onStateChange } = clickable();
		fire(node, 'pointerdown', 100);
		fire(node, 'pointerup', 100);
		inner.click();
		expect(onClick).toHaveBeenCalledTimes(1);
		expect(onStateChange).not.toHaveBeenCalled();
	});

	it('closes an open row on a tap, and does not activate it', () => {
		const { node, inner, onClick, onStateChange } = clickable();
		drag(node, 300, 180);
		expect(node).toHaveAttribute('data-swipe-state', 'open');
		inner.click();
		onClick.mockClear();
		fire(node, 'pointerdown', 100);
		fire(node, 'pointerup', 100);
		inner.click();
		expect(node).toHaveAttribute('data-swipe-state', 'closed');
		expect(onStateChange).toHaveBeenLastCalledWith('closed');
		expect(onClick).not.toHaveBeenCalled();
	});

	it('captures the pointer once it claims the drag', () => {
		const { node } = row();
		const capture = vi.fn();
		(node as unknown as { setPointerCapture: typeof capture }).setPointerCapture = capture;
		fire(node, 'pointerdown', 300);
		fire(node, 'pointermove', 302);
		expect(capture).not.toHaveBeenCalled();
		fire(node, 'pointermove', 250);
		expect(capture).toHaveBeenCalledWith(1);
	});

	it('keeps going when the pointer cannot be captured', () => {
		const { node } = row();
		(node as unknown as { setPointerCapture: () => void }).setPointerCapture = () => {
			throw new DOMException('gone', 'NotFoundError');
		};
		expect(() => drag(node, 300, 180)).not.toThrow();
		expect(node).toHaveAttribute('data-swipe-state', 'open');
	});
});

describe('direction from CSS', () => {
	it('falls back to dir in a document with no window', () => {
		const doc = document.implementation.createHTMLDocument('');
		doc.body.setAttribute('dir', 'rtl');
		const el = doc.createElement('div');
		doc.body.appendChild(el);
		expect(readDirection(el)).toBe('rtl');
		doc.body.removeAttribute('dir');
		expect(readDirection(el)).toBe('ltr');
	});

	it('reads the direction again when focus opens an edge', () => {
		const host = document.createElement('div');
		document.body.appendChild(host);
		const { node, leading } = row({}, host);
		host.setAttribute('dir', 'rtl');
		leading.querySelector('button')!.focus();
		expect(node).toHaveAttribute('data-swipe-open-edge', 'leading');
		expect(x(node)).toBe(-STRIP);
	});

	it('reads a stylesheet direction with no dir attribute', () => {
		const el = document.createElement('div');
		el.style.direction = 'rtl';
		document.body.appendChild(el);
		expect(readDirection(el)).toBe('rtl');
	});

	it('swipes the RTL way under CSS direction alone, and says so for the clips', () => {
		const host = document.createElement('div');
		host.style.direction = 'rtl';
		document.body.appendChild(host);
		const stateElement = document.createElement('div');
		const { node } = row({ stateElement }, host);
		(node.style as CSSStyleDeclaration).direction = 'rtl';
		drag(node, 100, 220);
		expect(node).toHaveAttribute('data-swipe-open-edge', 'trailing');
		expect(stateElement).toHaveAttribute('data-swipe-direction', 'rtl');
	});

	it('publishes the direction from the start, before any gesture, so the closed strips are moved the right way', () => {
		const host = document.createElement('div');
		host.setAttribute('dir', 'rtl');
		document.body.appendChild(host);
		const stateElement = document.createElement('div');
		const { node } = row({ stateElement }, host);
		expect(node).toHaveAttribute('data-swipe-direction', 'rtl');
		expect(stateElement).toHaveAttribute('data-swipe-direction', 'rtl');
		const ltr = row({});
		expect(ltr.node).toHaveAttribute('data-swipe-direction', 'ltr');
	});

	it('publishes LTR once a gesture reads it, and clears it on destroy', () => {
		const stateElement = document.createElement('div');
		const { node, handle } = row({ stateElement });
		fire(node, 'pointerdown', 100);
		expect(stateElement).toHaveAttribute('data-swipe-direction', 'ltr');
		handle.destroy();
		expect(stateElement).not.toHaveAttribute('data-swipe-direction');
	});
});

describe('pointer bookkeeping', () => {
	it('leaves an open row open, and its click alone, when a drag on it turns into a scroll', () => {
		const { node, onStateChange } = row();
		drag(node, 300, 180);
		onStateChange.mockClear();
		fire(node, 'pointerdown', 150, 100);
		fire(node, 'pointermove', 152, 140);
		fire(node, 'pointerup', 152, 140);
		expect(node).toHaveAttribute('data-swipe-state', 'open');
		expect(onStateChange).not.toHaveBeenCalled();
	});

	it('stays with the scroller when a drag starts vertical and then turns sideways', () => {
		const { node, onStateChange } = row();
		fire(node, 'pointerdown', 200, 100);
		fire(node, 'pointermove', 202, 140);
		fire(node, 'pointermove', 60, 140);
		fire(node, 'pointerup', 60, 140);
		expect(x(node)).toBe(0);
		expect(onStateChange).not.toHaveBeenCalled();
	});

	it('ignores a release from another pointer', () => {
		const { node } = row();
		fire(node, 'pointerdown', 300);
		fire(node, 'pointermove', 180);
		const other = new Event('pointerup', { bubbles: true, cancelable: true });
		Object.assign(other, { pointerId: 2, button: 0, clientX: 180, clientY: 100 });
		node.dispatchEvent(other);
		expect(node).toHaveAttribute('data-swipe-dragging', 'true');
		fire(node, 'pointerup', 180);
		expect(node).toHaveAttribute('data-swipe-state', 'open');
	});

	it('ignores a cancel from another pointer', () => {
		const { node } = row();
		fire(node, 'pointerdown', 300);
		fire(node, 'pointermove', 180);
		const other = new Event('pointercancel', { bubbles: true, cancelable: true });
		Object.assign(other, { pointerId: 2, button: 0, clientX: 180, clientY: 100 });
		node.dispatchEvent(other);
		expect(x(node)).toBe(-120);
		expect(node).toHaveAttribute('data-swipe-dragging', 'true');
	});
});
