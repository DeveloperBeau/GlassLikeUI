/**
 * Svelte action: pull-to-refresh, mirroring SwiftUI's `.refreshable`.
 *
 * Drives `--refresh-pull` (px of travel) and `data-refresh-phase` on the node;
 * the indicator itself is the caller's markup.
 *
 * Usage:
 *   <div use:refreshable={{ onRefresh: async () => reload() }}>
 *     ... scrolling content ...
 *   </div>
 */

export type RefreshPhase = 'idle' | 'pulling' | 'ready' | 'refreshing';

export interface RefreshableOptions {
	/** Awaited if it returns a promise; the phase stays `refreshing` until it settles. */
	onRefresh: () => void | Promise<void>;
	/** Px of resisted travel needed to arm the refresh. */
	threshold?: number | undefined;
	/** Fraction of pointer travel the content follows. */
	resistance?: number | undefined;
	disabled?: boolean | undefined;
	onPhaseChange?: ((phase: RefreshPhase) => void) | undefined;
}

export const DEFAULT_REFRESH_THRESHOLD = 64;
export const DEFAULT_REFRESH_RESISTANCE = 0.5;
/** Furthest the content travels, however hard the user pulls. */
export const MAX_PULL_DISTANCE = 150;

/** Damped travel for a raw pointer delta. Upward drags do not pull. */
export function resistPull(rawDy: number, resistance = DEFAULT_REFRESH_RESISTANCE): number {
	// NaN is meaningless; an infinite drag simply hits the cap below.
	if (Number.isNaN(rawDy) || rawDy <= 0) return 0;
	// A zero or negative factor would freeze or invert the indicator.
	const factor =
		Number.isFinite(resistance) && resistance > 0 ? resistance : DEFAULT_REFRESH_RESISTANCE;
	return Math.min(rawDy * factor, MAX_PULL_DISTANCE);
}

/** Whether releasing at this distance should start a refresh. */
export function shouldTriggerRefresh(distance: number, threshold: number): boolean {
	if (!Number.isFinite(distance) || !Number.isFinite(threshold)) return false;
	if (threshold <= 0) return false;
	return distance >= threshold;
}

/** The phase to render. An in-flight refresh outranks the gesture. */
export function refreshPhase(
	distance: number,
	threshold: number,
	isRefreshing: boolean
): RefreshPhase {
	if (isRefreshing) return 'refreshing';
	if (shouldTriggerRefresh(distance, threshold)) return 'ready';
	if (Number.isFinite(distance) && distance > 0) return 'pulling';
	return 'idle';
}

/**
 * What a drag means once it has moved: 'pull' when its first move is mostly
 * down, 'pass' (leave it to the browser) when it is sideways, diagonal or up,
 * and null while it has not moved. Decided once per drag, so a pull that
 * drifts sideways stays a pull, and a carousel swipe that drifts down stays a
 * swipe.
 */
export function pullAxis(dx: number, dy: number): 'pull' | 'pass' | null {
	// A synthetic event may carry only one coordinate. The missing one did not move.
	const x = Number.isFinite(dx) ? dx : 0;
	const y = Number.isFinite(dy) ? dy : 0;
	if (x === 0 && y === 0) return null;
	// More down than sideways, which also means down at all.
	return y > Math.abs(x) ? 'pull' : 'pass';
}

/** Whether an element scrolls sideways: wider content and an overflow that scrolls. */
function scrollsSideways(el: Element): boolean {
	if (el.scrollWidth <= el.clientWidth) return false;
	const overflow = getComputedStyle(el).overflowX;
	return overflow === 'auto' || overflow === 'scroll';
}

/**
 * Whether a pull may start from `target` inside `node`. Not when the node, or
 * any scroller between the target and the node (an inner list, a text area),
 * is scrolled down: a finger there scrolls it back up. And not from inside
 * anything between them that scrolls sideways, such as a carousel, which
 * keeps every touch it may need.
 */
export function canPullFrom(target: Element | null, node: HTMLElement): boolean {
	if (node.scrollTop > 0) return false;
	for (let el = target; el && el !== node; el = el.parentElement) {
		if (el.scrollTop > 0 || scrollsSideways(el)) return false;
	}
	return true;
}

export function refreshable(node: HTMLElement, initialOptions: RefreshableOptions) {
	let options = { ...initialOptions };
	let pointerId: number | null = null;
	let startX = 0;
	let startY = 0;
	/** What the pointer drag turned out to be, once it has moved. */
	let pointerAxis: 'pull' | 'pass' | null = null;
	let distance = 0;
	let refreshing = false;
	let phase: RefreshPhase = 'idle';
	let destroyed = false;
	/** Where the one finger on the node started, or null when no pull can come of the touch. */
	let touchStart: { x: number; y: number } | null = null;
	/** What the touch turned out to be, once it has moved. */
	let touchAxis: 'pull' | 'pass' | null = null;

	const threshold = () => options.threshold ?? DEFAULT_REFRESH_THRESHOLD;

	function render() {
		if (destroyed) return;
		node.style.setProperty('--refresh-pull', `${distance}px`);
		const next = refreshPhase(distance, threshold(), refreshing);
		node.setAttribute('data-refresh-phase', next);
		// Report transitions only; a pointermove stream would otherwise repeat.
		if (next !== phase) {
			phase = next;
			options.onPhaseChange?.(next);
		}
	}

	function reset() {
		distance = 0;
		refreshing = false;
		render();
	}

	function onPointerDown(event: PointerEvent) {
		if (options.disabled || refreshing) return;
		if (event.button !== undefined && event.button !== 0) return;
		// Pull-to-refresh belongs to the top of the scroller, and not to a
		// scroller inside it that is scrolled down or scrolls sideways.
		if (!canPullFrom(event.target as Element | null, node)) return;

		pointerId = event.pointerId;
		startX = event.clientX;
		startY = event.clientY;
		pointerAxis = null;
	}

	function onPointerMove(event: PointerEvent) {
		if (pointerId === null || event.pointerId !== pointerId || refreshing) return;
		pointerAxis ??= pullAxis(event.clientX - startX, event.clientY - startY);
		if (pointerAxis !== 'pull') return;

		distance = resistPull(event.clientY - startY, options.resistance);
		render();
		if (distance > 0 && event.cancelable) event.preventDefault();
	}

	function onPointerUp(event: PointerEvent) {
		if (pointerId === null || event.pointerId !== pointerId) return;
		pointerId = null;
		if (refreshing) return;

		if (!shouldTriggerRefresh(distance, threshold())) {
			reset();
			return;
		}

		refreshing = true;
		distance = threshold();
		render();

		// Called synchronously so the request starts on release. Settled either
		// way -- a rejected or throwing refresh must not strand the indicator.
		try {
			const result = options.onRefresh();
			if (result && typeof result.then === 'function') {
				result.then(reset, reset);
			} else {
				reset();
			}
		} catch {
			reset();
		}
	}

	function onPointerCancel(event: PointerEvent) {
		if (pointerId === null || event.pointerId !== pointerId) return;
		pointerId = null;
		if (refreshing) return;
		reset();
	}

	/**
	 * A finger that could start a pull: one finger, at the top of the node,
	 * and not in an inner scroller that is scrolled down or scrolls sideways.
	 * Only then is the active move listener added, so every other touch keeps
	 * the browser's fast, passive scrolling.
	 */
	function onTouchStart(event: TouchEvent) {
		const finger = event.touches.length === 1 ? event.touches[0]! : null;
		const can = !!finger && !options.disabled && !refreshing && canPullFrom(event.target as Element | null, node);
		touchStart = can ? { x: finger!.clientX, y: finger!.clientY } : null;
		touchAxis = null;
		if (can) node.addEventListener('touchmove', onTouchMove, { passive: false });
		else node.removeEventListener('touchmove', onTouchMove);
	}

	/**
	 * A finger pulling down at the top would otherwise become a pan: the browser
	 * takes the touch over, sends pointercancel, and the pull never arrives.
	 * Cancelling the moves of a touch whose first move was mostly down keeps it
	 * with the pointer handlers. A first move sideways, diagonal or up is left to
	 * the browser for the whole touch. This works in every engine, Safari
	 * included, which has no directional touch-action.
	 */
	function onTouchMove(event: TouchEvent) {
		const finger = event.touches[0];
		if (!touchStart || !finger || options.disabled || refreshing) return;
		touchAxis ??= pullAxis(finger.clientX - touchStart.x, finger.clientY - touchStart.y);
		if (touchAxis === 'pull' && event.cancelable) event.preventDefault();
	}

	function onTouchEnd(event: TouchEvent) {
		if (event.touches.length > 0) return;
		touchStart = null;
		node.removeEventListener('touchmove', onTouchMove);
	}

	node.addEventListener('pointerdown', onPointerDown);
	node.addEventListener('touchstart', onTouchStart, { passive: true });
	node.addEventListener('touchend', onTouchEnd);
	node.addEventListener('touchcancel', onTouchEnd);
	node.addEventListener('pointermove', onPointerMove);
	node.addEventListener('pointerup', onPointerUp);
	node.addEventListener('pointercancel', onPointerCancel);

	render();

	return {
		update(newOptions: RefreshableOptions) {
			options = { ...newOptions };
			render();
		},
		destroy() {
			destroyed = true;
			node.removeEventListener('pointerdown', onPointerDown);
			node.removeEventListener('pointermove', onPointerMove);
			node.removeEventListener('pointerup', onPointerUp);
			node.removeEventListener('pointercancel', onPointerCancel);
			node.removeEventListener('touchstart', onTouchStart);
			node.removeEventListener('touchmove', onTouchMove);
			node.removeEventListener('touchend', onTouchEnd);
			node.removeEventListener('touchcancel', onTouchEnd);
			node.style.removeProperty('--refresh-pull');
			node.removeAttribute('data-refresh-phase');
		}
	};
}
