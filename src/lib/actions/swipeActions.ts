/**
 * Svelte action: swipe a row aside to reveal actions, mirroring SwiftUI's
 * `.swipeActions(edge:allowsFullSwipe:)`.
 *
 * The node is translated by the `--swipe-x` custom property and tagged with
 * `data-swipe-state`; the action strip itself is the caller's markup. When
 * `stateElement` is given (an ancestor both the content and the strip can see),
 * the same properties are mirrored onto it, together with `--swipe-reveal`, the
 * unsigned distance the content has travelled. A strip with
 * `min-width: var(--swipe-reveal)` then grows to fill exactly the revealed
 * space, so no gap opens when the row is dragged past the action width.
 *
 * A row can carry actions on both edges at once, as SwiftUI allows one
 * `.swipeActions` per edge: pass `leading` and `trailing`. The drag direction
 * picks the edge, so dragging back past the resting point closes one side and
 * then opens the other. Under `dir="rtl"` leading is on the right. The older
 * single edge form (`edge` with the top level strip options) still works.
 *
 * Usage:
 *   <div use:swipeActions={{
 *     edge: 'trailing',
 *     actionsWidth: 160,
 *     allowsFullSwipe: true,
 *     onFullSwipe: () => remove(item)
 *   }}>...</div>
 */

// The velocity helpers are axis-agnostic -- `y` is simply "position along the
// drag axis", so the x-axis gesture reuses them rather than cloning them.
import { computeVelocity, pushSample, type PointerSample } from './dragSnapMath';

export type SwipeEdge = 'leading' | 'trailing';
export type SwipeState = 'closed' | 'open' | 'fullSwipe';
/** Writing direction of the row. Leading is on the left in `ltr` and on the right in `rtl`. */
export type SwipeDirection = 'ltr' | 'rtl';

export interface SwipeGeometry {
	edge: SwipeEdge;
	/** Writing direction. Omitted means `ltr`. */
	direction?: SwipeDirection | undefined;
	/** Total width of the revealed action strip, in px. */
	actionsWidth: number;
	/** Width of the row. 0 means "not measured yet". */
	rowWidth: number;
	allowsFullSwipe: boolean;
}

/** The actions on one edge of a row. */
export interface SwipeEdgeActions {
	/** Explicit strip width. Omit to measure `actionsElement` at gesture start. */
	actionsWidth?: number | undefined;
	/** The strip. Focus inside it opens this edge, so the keyboard needs no swipe. */
	actionsElement?: HTMLElement | null | undefined;
	allowsFullSwipe?: boolean | undefined;
	/**
	 * Runs on a full swipe. The row then springs back closed, as in iOS, unless
	 * this returns `true`, for a row that is about to be removed.
	 */
	onFullSwipe?: (() => boolean | void) | undefined;
}

export interface SwipeActionsOptions {
	/** Actions revealed from the leading edge. With `trailing`, replaces the single edge options. */
	leading?: SwipeEdgeActions | undefined;
	/** Actions revealed from the trailing edge. With `leading`, replaces the single edge options. */
	trailing?: SwipeEdgeActions | undefined;
	/** Writing direction. Omit to read it from the node. */
	direction?: SwipeDirection | undefined;
	/** Single edge form: the edge the top level strip options belong to. */
	edge?: SwipeEdge | undefined;
	/** Explicit strip width. Omit to measure `actionsElement` at gesture start. */
	actionsWidth?: number | undefined;
	/** The action strip. Measured lazily, so it needs no layout on first paint. */
	actionsElement?: HTMLElement | null | undefined;
	/**
	 * Optional ancestor that also receives `--swipe-x`, `--swipe-reveal`,
	 * `data-swipe-state` and, while a drag is in progress, `data-swipe-dragging`.
	 */
	stateElement?: HTMLElement | null | undefined;
	/** Overrides the measured row width; needed where layout is unavailable. */
	rowWidth?: number | undefined;
	allowsFullSwipe?: boolean | undefined;
	disabled?: boolean | undefined;
	onStateChange?: ((state: SwipeState) => void) | undefined;
	onFullSwipe?: (() => void) | undefined;
}

/** Fraction of the row that must be crossed to arm a full swipe. */
export const DEFAULT_FULL_SWIPE_THRESHOLD = 0.5;
/** How much of an overshoot past the limit is tracked. */
export const DEFAULT_SWIPE_RUBBER_BAND = 0.35;
/** px/s past which a release counts as a flick. */
export const DEFAULT_SWIPE_VELOCITY = 500;
/** px of travel before the gesture is claimed from the scroller. */
export const SWIPE_SLOP = 4;

/** Direction the content travels to reveal this edge's actions: right is 1, left is -1. */
export function edgeSign(edge: SwipeEdge, direction: SwipeDirection = 'ltr'): number {
	// Unknown edges fall back to trailing, matching SwiftUI's default.
	const ltr = edge === 'leading' ? 1 : -1;
	return direction === 'rtl' ? -ltr : ltr;
}

/** The edge an offset reveals, or null at rest. Right of rest is leading in `ltr`. */
export function edgeForOffset(offset: number, direction: SwipeDirection = 'ltr'): SwipeEdge | null {
	if (!(offset > 0) && !(offset < 0)) return null;
	return Math.sign(offset) === edgeSign('leading', direction) ? 'leading' : 'trailing';
}

/**
 * The edge-most action of a strip, which SwiftUI lists first and a full swipe
 * triggers: the first child for leading, the last for trailing.
 */
export function edgeMostAction(strip: HTMLElement | null | undefined, edge: SwipeEdge): HTMLElement | null {
	if (!strip) return null;
	const found = edge === 'leading' ? strip.firstElementChild : strip.lastElementChild;
	return found instanceof HTMLElement ? found : null;
}

/**
 * The writing direction an element is laid out in: its computed CSS
 * `direction`, which covers both `dir` and a stylesheet that sets `direction`.
 * Where styles are not computed (some test DOMs report LTR for everything),
 * the nearest `dir` attribute still counts. Read once per gesture, not per move.
 */
export function readDirection(el: Element): SwipeDirection {
	if (el.ownerDocument.defaultView?.getComputedStyle(el).direction === 'rtl') return 'rtl';
	return String(el.closest('[dir]')?.getAttribute('dir')).trim().toLowerCase() === 'rtl' ? 'rtl' : 'ltr';
}

/** Constrain a raw pointer delta to the row's travel: one-to-one to the limit, damped beyond it, never past the row width, and zero against the configured edge. */
export function clampSwipeOffset(rawDx: number, geo: SwipeGeometry): number {
	if (!Number.isFinite(rawDx)) return 0;

	const sign = edgeSign(geo.edge, geo.direction);
	const magnitude = rawDx * sign;
	// Negative magnitude means the drag opposes this edge.
	if (magnitude <= 0) return 0;
	if (geo.actionsWidth <= 0) return 0;

	// A full swipe may travel the whole row; otherwise the strip is the limit.
	// rowWidth 0 means unmeasured, so it cannot raise the limit.
	const limit =
		geo.allowsFullSwipe && geo.rowWidth > 0
			? Math.max(geo.actionsWidth, geo.rowWidth)
			: geo.actionsWidth;

	const travel =
		magnitude <= limit ? magnitude : limit + (magnitude - limit) * DEFAULT_SWIPE_RUBBER_BAND;

	// The content cannot leave the row, however far the pointer goes. An
	// unmeasured row (0) puts no cap on it.
	const capped = geo.rowWidth > 0 ? Math.min(travel, geo.rowWidth) : travel;

	return capped * sign;
}

/** The unsigned distance a given offset has slid the content, in px. */
export function revealedWidth(offset: number): number {
	return Number.isFinite(offset) ? Math.abs(offset) : 0;
}

/** Where the row settles once the pointer is released. */
export function resolveSwipeState(
	offset: number,
	velocity: number,
	geo: SwipeGeometry
): SwipeState {
	if (geo.actionsWidth <= 0) return 'closed';

	const sign = edgeSign(geo.edge, geo.direction);
	const magnitude = offset * sign;
	if (magnitude <= 0) return 'closed';

	const flick = Number.isFinite(velocity) && Math.abs(velocity) > DEFAULT_SWIPE_VELOCITY;
	const flickingOpen = flick && Math.sign(velocity) === sign;

	// A flick back cancels a pending full swipe: dragging past the trigger and
	// pulling away is a cancel, not a confirmation.
	if (
		geo.allowsFullSwipe &&
		geo.rowWidth > 0 &&
		!(flick && !flickingOpen) &&
		magnitude >= geo.rowWidth * DEFAULT_FULL_SWIPE_THRESHOLD
	) {
		return 'fullSwipe';
	}

	if (flick) return flickingOpen ? 'open' : 'closed';

	return magnitude >= geo.actionsWidth / 2 ? 'open' : 'closed';
}

/** The resting offset for a settled state. */
export function offsetForState(state: SwipeState, geo: SwipeGeometry): number {
	const sign = edgeSign(geo.edge, geo.direction);
	if (state === 'open') return geo.actionsWidth * sign;
	if (state === 'fullSwipe') return geo.rowWidth * sign;
	return 0;
}

/**
 * The strip's own width. Its `min-width` (which tracks the revealed distance)
 * is lifted for the read, otherwise a strip stretched by an earlier drag would
 * report its stretched width and raise its own limit.
 */
function measureWidth(el: HTMLElement | null | undefined): number {
	if (!el) return 0;
	const previous = el.style.minWidth;
	el.style.minWidth = '0px';
	const width = el.getBoundingClientRect().width;
	el.style.minWidth = previous;
	return width;
}

const STATE_PROPERTIES = ['--swipe-x', '--swipe-reveal', '--swipe-reveal-leading', '--swipe-reveal-trailing'];

function clearState(el: HTMLElement) {
	for (const property of STATE_PROPERTIES) el.style.removeProperty(property);
	el.removeAttribute('data-swipe-state');
	el.removeAttribute('data-swipe-direction');
	el.removeAttribute('data-swipe-open-edge');
	el.removeAttribute('data-swipe-dragging');
}

/**
 * The controls Safari's default Tab passes over: it stops only on text fields
 * and on elements with an explicit tabindex, so a row's buttons and links are
 * skipped and its actions can never be reached from the keyboard.
 */
const SKIPPED_BY_SAFARI_TAB = 'a[href], area[href], button, select, summary, input:not([type="hidden"])';

/**
 * Gives the controls in the row and every action in its strips an explicit
 * `tabindex="0"`, which Safari's default Tab stops on, so Tab from the row
 * reaches its actions and Shift+Tab comes back. A container that is such a
 * control itself, such as `use:swipeActions` on a `<button>`, is marked too,
 * and so are controls added later. Other engines already stop on them, so
 * their order is unchanged. Elements with a tabindex of their own are left
 * alone. Returns a function that removes exactly the tabindex it added.
 */
function makeSwipeRowTabbable(containers: readonly (Element | null | undefined)[]): () => void {
	const added: Element[] = [];
	const mark = (element: Element) => {
		if (!element.matches(SKIPPED_BY_SAFARI_TAB) || element.hasAttribute('tabindex')) return;
		element.setAttribute('tabindex', '0');
		added.push(element);
	};
	const markWithin = (root: Element) => {
		mark(root);
		for (const element of root.querySelectorAll(SKIPPED_BY_SAFARI_TAB)) mark(element);
	};
	const present = containers.filter((container): container is Element => !!container);
	for (const container of present) markWithin(container);
	const observer =
		typeof MutationObserver === 'function'
			? new MutationObserver((records) => {
					for (const record of records) {
						for (const node of record.addedNodes) if (node instanceof Element) markWithin(node);
					}
				})
			: null;
	for (const container of present) observer?.observe(container, { childList: true, subtree: true });
	return () => {
		observer?.disconnect();
		for (const element of added) {
			if (element.getAttribute('tabindex') === '0') element.removeAttribute('tabindex');
		}
	};
}

/** Close functions of the rows that are open now, so opening one closes the rest. */
const openRows = new Set<() => void>();

const EDGES: SwipeEdge[] = ['leading', 'trailing'];

export function swipeActions(node: HTMLElement, initialOptions: SwipeActionsOptions) {
	let options = { ...initialOptions };
	let state: SwipeState = 'closed';
	let openEdge: SwipeEdge | null = null;

	let pointerId: number | null = null;
	let startX = 0;
	let startY = 0;
	let claimed = false;
	let abandoned = false;
	let samples: PointerSample[] = [];
	// Each strip's natural width, read once per gesture. Re-reading it on every
	// move would let a strip that grows with the drag raise its own limit.
	let naturalWidths = new Map<SwipeEdge, number>();
	let unwatchStrips: () => void = () => {};

	/** The actions on an edge, from the two edge form or the single edge one. */
	function edgeActions(edge: SwipeEdge): SwipeEdgeActions | undefined {
		if (usesEdgeForm()) return options[edge];
		if (edge !== (options.edge ?? 'trailing')) return undefined;
		return {
			actionsWidth: options.actionsWidth,
			actionsElement: options.actionsElement,
			allowsFullSwipe: options.allowsFullSwipe,
			onFullSwipe: options.onFullSwipe
		};
	}

	function actionsWidth(edge: SwipeEdge): number {
		const actions = edgeActions(edge);
		if (!actions) return 0;
		if (actions.actionsWidth !== undefined) return actions.actionsWidth;
		const remembered = naturalWidths.get(edge);
		if (remembered !== undefined) return remembered;
		const measured = measureWidth(actions.actionsElement);
		// 0 means "not laid out yet": do not remember it.
		if (measured > 0) naturalWidths.set(edge, measured);
		return measured;
	}

	// Read once per gesture: computed style is too slow to read on every move.
	let currentDirection: SwipeDirection = 'ltr';
	// The direction is published too, so the strips' clips can follow a
	// direction set from CSS, which no selector can see.
	function refreshDirection() {
		currentDirection = options.direction ?? readDirection(node);
		for (const el of targets()) el.setAttribute('data-swipe-direction', currentDirection);
	}
	function direction(): SwipeDirection {
		return currentDirection;
	}

	function geometry(edge: SwipeEdge): SwipeGeometry {
		return {
			edge,
			direction: direction(),
			actionsWidth: actionsWidth(edge),
			rowWidth: options.rowWidth ?? node.getBoundingClientRect().width,
			allowsFullSwipe: edgeActions(edge)?.allowsFullSwipe ?? false
		};
	}

	/** Where a raw offset lands: the edge it reveals and the clamped travel. */
	function travel(raw: number): { edge: SwipeEdge | null; offset: number } {
		// An edge with no actions measures 0 wide, so it clamps to 0.
		const edge = edgeForOffset(raw, direction());
		return { edge, offset: edge ? clampSwipeOffset(raw, geometry(edge)) : 0 };
	}

	function restingOffset(): number {
		return openEdge ? offsetForState(state, geometry(openEdge)) : 0;
	}

	/** Every element the gesture reports to: the node, plus the optional ancestor. */
	function targets(): HTMLElement[] {
		return options.stateElement ? [node, options.stateElement] : [node];
	}

	function applyOffset(offset: number, edge: SwipeEdge | null) {
		const reveal = revealedWidth(offset);
		for (const el of targets()) {
			el.style.setProperty('--swipe-x', `${offset}px`);
			el.style.setProperty('--swipe-reveal', `${reveal}px`);
			for (const side of EDGES) {
				el.style.setProperty(`--swipe-reveal-${side}`, `${side === edge ? reveal : 0}px`);
			}
		}
	}

	function setDragging(on: boolean) {
		for (const el of targets()) {
			if (on) el.setAttribute('data-swipe-dragging', 'true');
			else el.removeAttribute('data-swipe-dragging');
		}
	}

	function close() {
		if (state === 'closed') return;
		settle('closed', null);
		options.onStateChange?.('closed');
	}

	function settle(next: SwipeState, edge: SwipeEdge | null) {
		state = next;
		openEdge = next === 'closed' ? null : edge;
		setDragging(false);
		for (const el of targets()) {
			el.setAttribute('data-swipe-state', next);
			if (openEdge) el.setAttribute('data-swipe-open-edge', openEdge);
			else el.removeAttribute('data-swipe-open-edge');
		}
		applyOffset(restingOffset(), openEdge);
		if (openEdge) claimOpen();
		else openRows.delete(close);
	}

	/** Only one row is open at a time, as in an iOS list. */
	function claimOpen() {
		for (const other of [...openRows]) if (other !== close) other();
		openRows.add(close);
	}

	function onPointerDown(event: PointerEvent) {
		if (options.disabled) return;
		if (event.button !== undefined && event.button !== 0) return;

		pointerId = event.pointerId;
		startX = event.clientX;
		startY = event.clientY;
		claimed = false;
		abandoned = false;
		refreshDirection();
		// Measure the strips once, now, before the drag can stretch them.
		naturalWidths = new Map();
		for (const edge of EDGES) actionsWidth(edge);
		samples = [{ y: event.clientX, t: performance.now() }];
	}

	function onPointerMove(event: PointerEvent) {
		if (pointerId === null || event.pointerId !== pointerId || abandoned) return;

		const dx = event.clientX - startX;
		const dy = event.clientY - startY;

		if (!claimed) {
			// Let a vertical drag belong to the scroller.
			if (Math.abs(dy) > Math.abs(dx)) {
				abandoned = true;
				return;
			}
			if (Math.abs(dx) < SWIPE_SLOP) return;
			claimed = true;
			setDragging(true);
			// Keep the pointer even if it leaves the row, so the release lands here.
			try {
				node.setPointerCapture(event.pointerId);
			} catch {
				// A synthetic or already released pointer cannot be captured, and
				// some DOMs have no pointer capture at all.
			}
			claimOpen();
		}

		const { edge, offset } = travel(restingOffset() + dx);
		applyOffset(offset, edge);
		samples = pushSample(samples, { y: event.clientX, t: performance.now() });
		if (event.cancelable) event.preventDefault();
	}

	/**
	 * Swallows the click a browser sends after a pointer is released, so a
	 * swipe or a tap that closes the row does not also activate the row. Left
	 * in place for one task at most, in case no click follows.
	 */
	function swallowNextClick() {
		const swallow = (event: Event) => {
			event.stopPropagation();
			event.preventDefault();
		};
		node.addEventListener('click', swallow, { capture: true, once: true });
		setTimeout(() => node.removeEventListener('click', swallow, { capture: true }), 0);
	}

	function onPointerUp(event: PointerEvent) {
		if (pointerId === null || event.pointerId !== pointerId) return;
		const wasClaimed = claimed;
		pointerId = null;
		claimed = false;
		if (abandoned) return;
		if (!wasClaimed) {
			// A tap on an open row closes it, as in iOS, and does nothing else.
			if (state === 'closed') return;
			swallowNextClick();
			close();
			return;
		}
		swallowNextClick();

		const { edge, offset } = travel(restingOffset() + (event.clientX - startX));
		const next = edge ? resolveSwipeState(offset, computeVelocity(samples), geometry(edge)) : 'closed';

		settle(next, edge);
		options.onStateChange?.(next);
		if (next !== 'fullSwipe' || !edge) return;
		const keep = edgeActions(edge)?.onFullSwipe?.();
		// The two edge form springs back after the action, as iOS does. The
		// single edge form stays where it was, as it always has.
		if (usesEdgeForm() && keep !== true) close();
	}

	function usesEdgeForm(): boolean {
		return !!(options.leading || options.trailing);
	}

	function onPointerCancel(event: PointerEvent) {
		if (pointerId === null || event.pointerId !== pointerId) return;
		pointerId = null;
		claimed = false;
		settle(state, openEdge);
	}

	// Focus on an action opens its edge, so a keyboard or screen reader user
	// reaches every action, and sees it, with no swipe. Focus moving between
	// the two strips leaves one (closing it) before it enters the other.
	function openFromFocus(edge: SwipeEdge) {
		if (options.disabled || openEdge === edge) return;
		naturalWidths = new Map();
		refreshDirection();
		settle('open', edge);
		options.onStateChange?.('open');
	}

	function watchStrips() {
		unwatchStrips();
		const untabbable = makeSwipeRowTabbable([
			...EDGES.map((edge) => edgeActions(edge)?.actionsElement),
			node
		]);
		const stops = EDGES.flatMap((edge) => {
			const strip = edgeActions(edge)?.actionsElement;
			if (!strip) return [];
			const onFocusIn = () => openFromFocus(edge);
			const onFocusOut = (event: FocusEvent) => {
				const next = event.relatedTarget;
				if (!(next instanceof Node && strip.contains(next))) close();
			};
			strip.addEventListener('focusin', onFocusIn);
			strip.addEventListener('focusout', onFocusOut);
			return [
				() => {
					strip.removeEventListener('focusin', onFocusIn);
					strip.removeEventListener('focusout', onFocusOut);
				}
			];
		});
		unwatchStrips = () => {
			for (const stop of stops) stop();
			untabbable();
		};
	}

	node.addEventListener('pointerdown', onPointerDown);
	node.addEventListener('pointermove', onPointerMove);
	node.addEventListener('pointerup', onPointerUp);
	node.addEventListener('pointercancel', onPointerCancel);
	watchStrips();

	// Every gesture and focus reads the direction again first. It is read now
	// too, so the closed strips are moved out past the right edge of the row.
	refreshDirection();
	settle('closed', null);

	return {
		update(newOptions: SwipeActionsOptions) {
			const previous = options.stateElement;
			options = { ...newOptions };
			naturalWidths = new Map();
			// A swapped-out ancestor must not keep stale state.
			if (previous && previous !== options.stateElement) clearState(previous);
			watchStrips();
			refreshDirection();
			// An edge that lost its actions cannot stay open.
			if (openEdge && !edgeActions(openEdge)) settle('closed', null);
			else settle(state, openEdge);
		},
		destroy() {
			node.removeEventListener('pointerdown', onPointerDown);
			node.removeEventListener('pointermove', onPointerMove);
			node.removeEventListener('pointerup', onPointerUp);
			node.removeEventListener('pointercancel', onPointerCancel);
			unwatchStrips();
			openRows.delete(close);
			for (const el of targets()) clearState(el);
		}
	};
}
