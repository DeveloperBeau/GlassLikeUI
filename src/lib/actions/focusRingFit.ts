/**
 * Moves a keyboard focus ring inside its part when a container would cut it
 * off, such as a flush full width button in a surface with no padding. CSS
 * cannot ask whether an outline is clipped, so it is measured when the part
 * takes focus, and again on a key press while it is unmarked, which can bring
 * the ring out after a click. A clipped part is marked
 * `data-focus-ring="inset"`. Internal.
 */

/** The four edges of a box, in viewport pixels. */
export interface Edges {
	top: number;
	right: number;
	bottom: number;
	left: number;
}

const ATTRIBUTE = 'data-focus-ring';

/** Layout rounding that does not show as a clipped ring, in px. */
const SLACK = 0.5;

/** Whether a ring reaching `reach` px outside `box` is cut by any of the clipping boxes. */
export function isRingClipped(box: Edges, clips: readonly Edges[], reach: number): boolean {
	const needed = reach - SLACK;
	return clips.some(
		(clip) =>
			box.top - clip.top < needed ||
			clip.right - box.right < needed ||
			box.bottom - clip.bottom > -needed ||
			box.left - clip.left < needed
	);
}

/**
 * The inner boxes of the ancestors of `element` that clip what sticks out. An
 * axis that does not clip is left unbounded. The page itself is left out.
 */
function clippingBoxes(element: Element): Edges[] {
	const boxes: Edges[] = [];
	const { body } = element.ownerDocument;
	// A fixed box slips past the overflow of its ancestors, up to one that holds it.
	let fixed = getComputedStyle(element).position === 'fixed';
	for (let node = element.parentElement; node && node !== body; node = node.parentElement) {
		const style = getComputedStyle(node);
		if (fixed && !holdsFixed(style)) continue;
		fixed = style.position === 'fixed';
		// An element with no box of its own, such as an inline one, clips nothing.
		if (node.clientWidth === 0 && node.clientHeight === 0) continue;
		const across = clips(style.overflowX);
		const down = clips(style.overflowY);
		const rect = node.getBoundingClientRect();
		const left = rect.left + node.clientLeft;
		const top = rect.top + node.clientTop;
		boxes.push({
			top: down ? top : -Infinity,
			right: across ? left + node.clientWidth : Infinity,
			bottom: down ? top + node.clientHeight : Infinity,
			left: across ? left : -Infinity
		});
	}
	return boxes;
}

/** Whether an element with this style is the containing block of fixed descendants. */
function holdsFixed(style: CSSStyleDeclaration): boolean {
	return (
		[style.transform, style.perspective, style.filter, style.backdropFilter].some(
			(value) => !!value && value !== 'none'
		) ||
		/paint|layout|strict|content/.test(style.contain) ||
		/transform|perspective|filter/.test(style.willChange)
	);
}

function clips(overflow: string | undefined): boolean {
	return !!overflow && overflow !== 'visible';
}

/** How far the outline drawn on `element` sticks out of it, in px; 0 or less if it does not. */
function ringReach(element: Element): number {
	const style = getComputedStyle(element);
	if (style.outlineStyle === 'none') return 0;
	return parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
}

/**
 * Watches `node` for focus and marks the element that draws its ring, which is
 * `node` itself unless `ringOf` names another. Returns a cleanup function.
 */
export function fitFocusRing(
	node: HTMLElement,
	ringOf: (node: HTMLElement) => Element | null = (self) => self
): () => void {
	let frame: number | undefined;

	function measure() {
		const ring = ringOf(node);
		if (!ring) return;
		const reach = ringReach(ring);
		if (reach > 0 && isRingClipped(ring.getBoundingClientRect(), clippingBoxes(ring), reach)) {
			ring.setAttribute(ATTRIBUTE, 'inset');
		}
	}

	function reset() {
		if (frame !== undefined) cancelAnimationFrame(frame);
		frame = undefined;
		ringOf(node)?.removeAttribute(ATTRIBUTE);
	}

	function schedule() {
		reset();
		// A frame later, once the browser has scrolled the part into view.
		if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(measure);
		else measure();
	}

	// :focus-visible can start matching on a key press, with no new focus event.
	function onKeyDown() {
		if (!ringOf(node)?.hasAttribute(ATTRIBUTE)) schedule();
	}

	node.addEventListener('focus', schedule);
	node.addEventListener('keydown', onKeyDown);
	node.addEventListener('blur', reset);

	return () => {
		reset();
		node.removeEventListener('focus', schedule);
		node.removeEventListener('keydown', onKeyDown);
		node.removeEventListener('blur', reset);
	};
}
