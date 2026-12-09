/**
 * Decides where a floating panel, a Menu or an anchored Popover, is drawn: in
 * place, `position: fixed` with a z-index, or in the browser's top layer.
 *
 * Safari on iOS 26 and later stops drawing the page under its toolbar while
 * anything but a modal dialog is in the top layer, and fills that strip with
 * the page background, a solid bar. So the top layer is used only where a
 * panel fixed in place would not show whole: where an ancestor of it would
 * clip it, move it, or let later content paint over it. Checked on each
 * open, since the page around the trigger can change. Internal.
 *
 * `overflow` alone is not counted. It clips a fixed panel only through an
 * ancestor that holds fixed descendants (a transform, filter and the like),
 * and that ancestor is counted itself. The root and body are only read for
 * what would move a fixed panel: their stacking and overflow cover the whole
 * page, so they cannot cut a panel off from it.
 */

import { layoutParent, needsOwnGroup, type CardReader } from './cardIsolation';
import { showInTopLayer } from './topLayer';

/**
 * Whether a floating panel has to go in the top layer to show whole. Pass the
 * panel, or the layer around it, where it sits in the page: its ancestors are
 * read, not its own style.
 */
export function needsTopLayer(panel: Element): boolean {
	const doc = panel.ownerDocument;
	const view = doc.defaultView;
	if (!view) return false;
	for (let el = parentOf(panel); el; el = parentOf(el)) {
		const style = view.getComputedStyle(el);
		if (holdsFixed(style) || clips(style)) return true;
		if (el === doc.body || el === doc.documentElement) continue;
		// A modal dialog or open popover is drawn above the page already, so
		// nothing outside it can paint over a panel inside it.
		if (inTopLayer(el)) continue;
		if (stacksApart(style, el, view, panel)) return true;
	}
	return false;
}

/**
 * Watches the Glass cards around a panel floating in place (data-layer
 * "page") while it is open. When a change inside a card, or a new style
 * sheet, means the card needs its isolation back (see needsOwnGroup), the
 * panel moves to the top layer, still open and with focus where it was, so
 * the card paints as at rest. The check runs before the change is painted.
 * Returns a function that stops watching.
 */
export function watchInPlace(panel: HTMLElement): () => void {
	const doc = panel.ownerDocument;
	const view = doc.defaultView;
	if (panel.getAttribute('data-layer') !== 'page' || typeof view?.MutationObserver !== 'function') return () => {};
	const cards: Element[] = [];
	for (let el = parentOf(panel); el; el = parentOf(el)) {
		if (el.classList.contains('glass-surface') && el.classList.contains('has-rim')) cards.push(el);
	}
	if (cards.length === 0) return () => {};
	const observer = new view.MutationObserver((records) => {
		if (!panel.isConnected || panel.getAttribute('data-layer') !== 'page') {
			observer.disconnect();
			return;
		}
		// The panel's own changes, such as its position as the page scrolls.
		if (records.every((record) => panel.contains(record.target))) return;
		if (!needsTopLayer(panel)) return;
		observer.disconnect();
		if (showInTopLayer(panel)) panel.setAttribute('data-layer', 'top');
	});
	const all = { subtree: true, childList: true, attributes: true, characterData: true };
	for (const card of cards) observer.observe(card, all);
	observer.observe(doc.head, all);
	return () => observer.disconnect();
}

function inTopLayer(el: Element): boolean {
	for (const selector of [':modal', ':popover-open']) {
		try {
			if (el.matches(selector)) return true;
		} catch {
			// An engine that cannot parse the selector has no such element.
		}
	}
	return false;
}

/**
 * The parent in the flattened tree: the slot a slotted element is shown in,
 * else the parent element, else the host of the shadow root it sits in.
 */
function parentOf(el: Element): Element | null {
	if (el.assignedSlot) return el.assignedSlot;
	if (el.parentElement) return el.parentElement;
	const root = el.parentNode;
	return root && 'host' in root ? (root as ShadowRoot).host : null;
}

function isSet(value: string | undefined | null): boolean {
	return !!value && value !== 'none';
}

function words(value: string | undefined | null): string[] {
	return (value ?? '').split(/[\s,]+/).filter(Boolean);
}

/** Properties whose will-change makes the element hold fixed descendants. */
const FIXED_WILL_CHANGE = new Set([
	'transform',
	'translate',
	'rotate',
	'scale',
	'perspective',
	'filter',
	'backdrop-filter',
	'-webkit-backdrop-filter',
	'contain'
]);

const FIXED_CONTAIN = new Set(['layout', 'paint', 'strict', 'content']);

/** Properties whose will-change makes the element a stacking context. */
const STACK_WILL_CHANGE = new Set(['opacity', 'isolation', 'mix-blend-mode']);

/**
 * Whether the element is the containing block of a fixed descendant, which
 * would then be placed against it rather than the viewport, and clipped by
 * it or by anything above it that clips.
 */
function holdsFixed(style: CSSStyleDeclaration): boolean {
	const s = style as CSSStyleDeclaration & Record<string, string | undefined>;
	if (
		isSet(s.transform) ||
		isSet(s.translate) ||
		isSet(s.rotate) ||
		isSet(s.scale) ||
		isSet(s.perspective) ||
		isSet(s.filter) ||
		isSet(s.backdropFilter) ||
		isSet(s.webkitBackdropFilter) ||
		isSet(style.getPropertyValue('-webkit-backdrop-filter'))
	) {
		return true;
	}
	if (words(s.willChange).some((w) => FIXED_WILL_CHANGE.has(w))) return true;
	if (words(s.contain).some((w) => FIXED_CONTAIN.has(w))) return true;
	const container = s.containerType;
	if (container && container !== 'normal') return true;
	const visibility = s.contentVisibility;
	return visibility === 'auto' || visibility === 'hidden';
}

/** Whether the element clips everything painted inside it, fixed descendants too. */
function clips(style: CSSStyleDeclaration): boolean {
	const s = style as CSSStyleDeclaration & Record<string, string | undefined>;
	return (
		isSet(s.clipPath) ||
		isSet(s.maskImage) ||
		isSet(s.webkitMaskImage) ||
		isSet(style.getPropertyValue('-webkit-mask-image'))
	);
}

/**
 * Whether the element is a Glass surface or its content, which isolate only
 * until a panel floats in place inside them: Glass, with its rim element
 * (.has-rim), drops that isolation while a descendant carries
 * data-layer="page" (see Glass.svelte and lens.css), so the panel's z-index
 * then counts against the page. The release is a :has() rule, so an engine
 * without :has() keeps the isolation, and the panel goes in the top layer
 * there, as it does in an interactive card.
 *
 * The content lets go only when nothing else in it needs the isolation (see
 * needsOwnGroup in cardIsolation.ts), so the card paints the same while the
 * panel is open. watchInPlace keeps checking while it is.
 */
/** Whether the element is a Glass surface with a rim element, or its content. */
function isGlassLayer(el: Element): boolean {
	const surface = el.classList.contains('glass-content') ? el.parentElement : el;
	return !!surface?.classList.contains('glass-surface') && surface.classList.contains('has-rim');
}

function letsGo(el: Element, view: Window, panel: Element): boolean {
	const css = (view as Window & { CSS?: { supports?: (query: string) => boolean } }).CSS;
	if (!css?.supports?.('selector(:has(*))')) return false;
	// Content added while the panel is open can need the card's isolation
	// back, and the panel then moves to the top layer (see watchInPlace),
	// which needs popover.
	const element = (view as Window & { HTMLElement?: typeof HTMLElement }).HTMLElement;
	if (typeof element?.prototype?.showPopover !== 'function') return false;
	const isContent = el.classList.contains('glass-content');
	const surface = (isContent ? el.parentElement : el)!;
	// An interactive surface scales on hover, and a transform would then hold
	// the open panel: clip it to the card and move it with the card.
	if (surface.classList.contains('is-interactive')) return false;
	return !(isContent && needsOwnGroup(el, panel, readerFor(view)));
}

function readerFor(view: Window): CardReader {
	return {
		view,
		parentOf,
		// With display: contents there is no box, so nothing is held.
		holds: (style, el) =>
			style.display !== 'contents' && (holdsFixed(style) || clips(style) || stacksApart(style, el, view, null)),
		now: () => view.performance?.now?.() ?? Date.now()
	};
}

/**
 * Whether the element is a stacking context of its own. A panel inside one
 * is stacked within it, so content painted after it, such as the next card,
 * can cover the panel whatever the panel's z-index. With no panel, a Glass
 * card's isolation counts too.
 */
function stacksApart(style: CSSStyleDeclaration, el: Element, view: Window, panel: Element | null): boolean {
	const opacity = Number.parseFloat(style.opacity);
	if (Number.isFinite(opacity) && opacity < 1) return true;
	// A Glass card on the panel's way out lets go of its isolation while the
	// panel is open, so whether it may is read whatever its isolation is now.
	if (panel && isGlassLayer(el)) {
		if (!letsGo(el, view, panel)) return true;
	} else if (style.isolation === 'isolate') return true;
	const blend = style.mixBlendMode;
	if (blend && blend !== 'normal') return true;
	if (words(style.willChange).some((w) => STACK_WILL_CHANGE.has(w))) return true;
	const transition = (style as CSSStyleDeclaration & { viewTransitionName?: string }).viewTransitionName;
	if (isSet(transition) || isSet(style.getPropertyValue('view-transition-name'))) return true;
	const position = style.position;
	if (position === 'fixed' || position === 'sticky') return true;
	if (!style.zIndex || style.zIndex === 'auto') return false;
	if (position && position !== 'static') return true;
	// A flex or grid item with a z-index stacks apart without being positioned.
	// Its layout parent is found past display: contents, such as a slot.
	const parent = layoutParent(el, false, readerFor(view));
	return !parent || /flex|grid/.test(view.getComputedStyle(parent).display);
}
