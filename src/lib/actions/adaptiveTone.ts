/**
 * Svelte action: flips a glass surface's text between dark and light to suit
 * what is behind it, as iOS 26 Liquid Glass does. Glass wires it in, so every
 * glass surface has it.
 *
 * The surface gets `data-glass-tone="light"` over a light backdrop and
 * `data-glass-tone="dark"` over a dark one. glasslikeui.css turns that into
 * `--glass-fg`, `--glass-fg-secondary` and `--glass-fg-accent`, which component
 * text reads with the theme colour as the fallback.
 * `data-glass-tone-secondary` holds how dim secondary text may go, and
 * `data-glass-tone-accent` how much accent colour accent text may keep, and
 * still hold 4.5:1. A surface that names the capsule under its labels, as the
 * Alert does, also gets `data-glass-tone-danger`, the same for danger text on
 * the glass and on that capsule.
 *
 * A page cannot read the pixels behind an element, so the backdrop is
 * estimated: a few points on the surface are hit tested with
 * `elementsFromPoint`, open shadow roots included, and the background colours
 * below the surface are painted together, with the surface's own fill on top.
 * A linear gradient is read at the point. Images, video, canvas and inline SVG
 * are not read. An author marks them, or a section holding them, with
 * `data-glass-backdrop="light|dark"`. A point with an unmarked one is skipped,
 * and a surface with no readable point keeps the theme colours. Elements with
 * `pointer-events: none` are invisible to hit testing, so an overlay like that
 * needs the hint on the surface's own section.
 *
 * Floating surfaces (fixed or sticky, or inside a fixed or sticky element) are
 * checked again on scroll, at most once per animation frame, and every
 * 500ms while on screen, for backdrops that change by themselves. Every surface
 * is checked on resize, on its own resize, on a theme or preference change,
 * when a transition or animation ends, on history navigation, and when
 * `refreshAdaptiveTone()` is called. A surface whose own fill is in a
 * transition is checked every frame until it ends. Only surfaces on screen do
 * work.
 *
 * A page turns the automatic tone off for everything inside an element with
 * `data-glass-adaptive="off"`, such as `<html>`. Forced colours turn it off too.
 */
import {
	chooseTone,
	accentStep,
	dangerMix,
	dangerVeil,
	toneVeil,
	veilSurfaces,
	backdropCandidates,
	flattenFill,
	gradientColours,
	blurredGradientAt,
	paintOver,
	parseCssColor,
	parseLinearGradient,
	readBackdropHint,
	readBlur,
	readSaturation,
	resolveGlassTone,
	saturate,
	samplePoints,
	secondaryStep,
	type BackdropLayer,
	type BackdropTone,
	type GlassTone,
	type LinearGradient,
	type Rgb,
	type Rgba
} from './glassToneLogic';

export type { GlassTone } from './glassToneLogic';

export interface AdaptiveToneOptions {
	/** `auto` follows the backdrop. `light` and `dark` force a tone. `theme` turns it off. */
	tone?: GlassTone;
}

const TONE_ATTRIBUTE = 'data-glass-tone';
const SECONDARY_ATTRIBUTE = 'data-glass-tone-secondary';
const ACCENT_ATTRIBUTE = 'data-glass-tone-accent';
const DANGER_ATTRIBUTE = 'data-glass-tone-danger';
/**
 * The capsule a surface draws under its labels for each tone, such as the
 * Alert's button fill. Danger text is measured on it as well as on the glass.
 * A surface without it is not measured for danger text.
 */
const LABEL_FILL = { light: '--_glass-tone-label-fill-light', dark: '--_glass-tone-label-fill-dark' } as const;
/** The danger text strength the surface's labels have on each tone, as a percentage. */
const DANGER_STRENGTH = {
	light: '--_glass-tone-danger-strength-light',
	dark: '--_glass-tone-danger-strength-dark'
} as const;
/**
 * Set to 1 by a surface whose danger text sits on its glass, such as a Menu,
 * to have the glass veiled, as the Alert's is for its labels, until the danger
 * text keeps its red.
 */
const KEEP_RED = '--_glass-tone-keep-red';
/**
 * Set to 1 by a surface with danger text straight on its glass and no capsule
 * under it, such as a NavigationBar holding a destructive plain Button, to
 * have that text measured on the glass. glasslikeui.css sets it.
 */
const PLAIN_DANGER = '--_glass-tone-plain-danger';
/** The danger mix measured, written inline for glasslikeui.css to read. */
const DANGER_MIX_PROPERTY = '--_glass-tone-danger-mix';
const VEIL_ATTRIBUTE = 'data-glass-tone-veil';
/** The veil chosen, written inline as a colour for the surface's CSS to paint. */
const VEIL_PROPERTY = '--_glass-tone-veil';
/** Set a frame after the first tone, so the text fades on later flips only. */
const READY_ATTRIBUTE = 'data-glass-tone-ready';

/** Elements whose pixels adaptiveTone does not read. */
const MEDIA_TAGS = new Set(['IMG', 'VIDEO', 'CANVAS', 'IFRAME', 'PICTURE', 'OBJECT', 'EMBED']);

/** The canvas colours browsers paint where the page paints nothing. */
const CANVAS_LIGHT: Rgb = [255, 255, 255];
const CANVAS_DARK: Rgb = [18, 18, 18];

/** Settles a theme change whose fills cross-fade, after the longest transition. */
const SETTLE_DELAY = 400;

/**
 * How long the page size must stay still before surfaces are checked again. A
 * page that loads content in bursts changes size many times in a row.
 */
const PAGE_RESIZE_DELAY = 100;

/** How often a floating surface on screen is checked with nothing moving. */
const POLL_INTERVAL = 500;

/** Root attributes a theme or preference switch writes. */
const ROOT_ATTRIBUTES = ['data-theme', 'class', 'style', 'data-reduced-transparency', 'data-contrast', 'data-glass-adaptive'];

const MEDIA_QUERIES = [
	'(prefers-color-scheme: dark)',
	'(prefers-reduced-transparency: reduce)',
	'(prefers-contrast: more)',
	'(forced-colors: active)'
];

/** Document events after which what is behind a surface may have changed. */
const CHANGE_EVENTS = ['transitionend', 'animationend', 'animationiteration'];

/** Properties whose transition on a surface, or its ::before or ::after, changes its fill. */
const FILL_PROPERTIES = new Set([
	'opacity',
	'background',
	'background-color',
	'background-image',
	'backdrop-filter',
	'-webkit-backdrop-filter'
]);

interface Entry {
	visible: boolean;
	tone: BackdropTone | null;
	/** Fixed or sticky, or inside such an element, so it moves against the page. */
	floating: boolean;
	/** On screen, but no sample point was yet, as when it has only just scrolled in. */
	pending: boolean;
}

interface Decision {
	tone: BackdropTone | null;
	secondary: number | null;
	accent: number | null;
	danger: number | null;
	/** How much the glass is veiled toward the tone's background, in percent. */
	veil: number | null;
}

const entries = new Map<HTMLElement, Entry>();
const dirty = new Set<HTMLElement>();
/**
 * Surfaces whose own fill is mid transition, measured again every frame until
 * the last one ends, with the transitions running on each (the property, and
 * the pseudo-element it runs on).
 */
const fading = new Map<HTMLElement, Set<string>>();
let frame = 0;
let settle: ReturnType<typeof setTimeout> | undefined;
let pageSettle: ReturnType<typeof setTimeout> | undefined;
let poll: ReturnType<typeof setInterval> | undefined;
let intersection: IntersectionObserver | undefined;
let resize: ResizeObserver | undefined;
/** Undoes what start() set up. */
let teardown: Array<() => void> = [];

function schedule(node: HTMLElement) {
	dirty.add(node);
	if (frame === 0) frame = requestAnimationFrame(flush);
}

function scheduleAll() {
	for (const node of entries.keys()) schedule(node);
}

/**
 * On scroll: floating surfaces, which the page moves under; surfaces that came
 * on screen before any sample point did; and, for a scroll inside an element,
 * every surface outside it, which may float over it.
 */
function onScroll(event: Event) {
	const scroller = event.target instanceof Element ? event.target : null;
	for (const [node, entry] of entries) {
		if (entry.floating || (entry.visible && entry.pending) || (scroller && !scroller.contains(node))) schedule(node);
	}
}

/**
 * Checks every glass surface's tone again on the next frame. Call it after
 * changing what is behind glass with nothing scrolling, such as swapping a
 * route's content at the top of the page.
 */
export function refreshAdaptiveTone(): void {
	scheduleAll();
}

/** The page changed size: re-check every surface on screen. */
function onPageResize() {
	clearTimeout(pageSettle);
	pageSettle = setTimeout(scheduleVisible, PAGE_RESIZE_DELAY);
}

function scheduleVisible() {
	for (const [node, entry] of entries) if (entry.visible) schedule(node);
}

function onThemeChange() {
	scheduleAll();
	clearTimeout(settle);
	settle = setTimeout(scheduleAll, SETTLE_DELAY);
}

/** A transition or animation ended: re-check, unless it was on glass itself. */
function onChangeEvent(event: Event) {
	const target = event.target as Node | null;
	for (const node of entries.keys()) if (node.contains(target)) return;
	scheduleAll();
}

/** The surface a fill transition runs on, or null when it is not one. */
function fadingSurface(event: Event): HTMLElement | null {
	const target = event.target as HTMLElement | null;
	if (!target || !entries.has(target)) return null;
	return FILL_PROPERTIES.has((event as TransitionEvent).propertyName) ? target : null;
}

/** Which transition an event is about: its pseudo-element and property. */
function transitionKey(event: Event): string {
	const { pseudoElement, propertyName } = event as TransitionEvent;
	return `${pseudoElement ?? ''} ${propertyName}`;
}

/**
 * A surface's own fill starts to change, as the navigation bar's scroll edge
 * fades in: measure it every frame until the change ends, so its text never
 * keeps the tone of the fill it is leaving.
 */
function onFillTransitionStart(event: Event) {
	const node = fadingSurface(event);
	if (!node) return;
	const running = fading.get(node) ?? new Set<string>();
	running.add(transitionKey(event));
	fading.set(node, running);
	schedule(node);
}

/** The fill change ended, or was cancelled: one last check, and no more frames. */
function onFillTransitionEnd(event: Event) {
	const node = fadingSurface(event);
	if (!node) return;
	const running = fading.get(node);
	running?.delete(transitionKey(event));
	if (!running?.size) fading.delete(node);
	schedule(node);
}

function flush() {
	frame = 0;
	const batch = [...dirty];
	dirty.clear();
	// Every read first, then every write, so the writes force no layout between reads.
	const decisions: Array<[HTMLElement, Entry, Decision]> = [];
	for (const node of batch) {
		const entry = entries.get(node)!;
		// Off screen: skipped, and measured again when the observer brings it back.
		if (!entry.visible) continue;
		const decision = measure(node, entry);
		if (decision) decisions.push([node, entry, decision]);
	}
	clearFrameCaches();
	for (const [node, entry, decision] of decisions) commit(node, entry, decision);
	for (const node of fading.keys()) schedule(node);
}

function prefers(query: string): boolean {
	return typeof matchMedia === 'function' && matchMedia(query).matches;
}

function canvasColour(): Rgb {
	const scheme = getComputedStyle(document.documentElement).colorScheme;
	const dark = /\bdark\b/.test(scheme);
	const light = /\blight\b/.test(scheme);
	return dark && (!light || prefers('(prefers-color-scheme: dark)')) ? CANVAS_DARK : CANVAS_LIGHT;
}

const colourCache = new Map<string, Rgba | null>();
let painter: CanvasRenderingContext2D | null | undefined;

/**
 * Reads any CSS colour. The sRGB forms are parsed. Others, such as oklch(),
 * are painted on a 1x1 canvas and read back, once each.
 */
function readColour(value: string): Rgba | null {
	const parsed = parseCssColor(value);
	if (parsed) return parsed;
	const cached = colourCache.get(value);
	if (cached !== undefined) return cached;
	if (painter === undefined) {
		painter = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
	}
	let colour: Rgba | null = null;
	if (painter) {
		// A value the canvas cannot read leaves fillStyle as it was, so it
		// reads back as each of two different colours set before it.
		painter.fillStyle = '#000000';
		painter.fillStyle = value;
		const first = painter.fillStyle;
		painter.fillStyle = '#ffffff';
		painter.fillStyle = value;
		if (painter.fillStyle === first) {
			painter.clearRect(0, 0, 1, 1);
			painter.fillRect(0, 0, 1, 1);
			const [r, g, b, a] = painter.getImageData(0, 0, 1, 1).data;
			colour = { rgb: [r!, g!, b!], alpha: a! / 255 };
		}
	}
	colourCache.set(value, colour);
	return colour;
}

/** What an element paints: fixed layers, or a linear gradient worked out per point. */
type ElementStyle =
	| { layers: BackdropLayer[] }
	| { gradient: LinearGradient; colour: Rgba | null; opacity: number; box: DOMRect };

/** Forgets what was read this frame, so the next frame reads afresh. */
function clearFrameCaches() {
	styleCache.clear();
	layerCache.clear();
	inertCache = null;
}

/** Styles read this frame, so an element under several points is read once. */
const styleCache = new Map<Element, ElementStyle>();

const faded = (colour: Rgba, opacity: number): Rgba => ({ rgb: colour.rgb, alpha: colour.alpha * opacity });

function hintAbove(element: Element): BackdropLayer {
	return readBackdropHint(element.closest('[data-glass-backdrop]')?.getAttribute('data-glass-backdrop') ?? null);
}

function readStyle(element: Element): ElementStyle {
	const own = readBackdropHint(element.getAttribute('data-glass-backdrop'));
	if (own) return { layers: [own] };
	if (MEDIA_TAGS.has(element.tagName) || element instanceof SVGElement) return { layers: [hintAbove(element)] };
	const style = getComputedStyle(element);
	const parsed = Number.parseFloat(style.opacity);
	const opacity = Number.isFinite(parsed) ? parsed : 1;
	const colour = readColour(style.backgroundColor);
	const gradient = parseLinearGradient(style.backgroundImage, readColour);
	if (gradient) return { gradient, colour, opacity, box: element.getBoundingClientRect() };
	const stops = gradientColours(style.backgroundImage, readColour);
	if (stops === null) return { layers: [hintAbove(element)] };
	// A custom element with no open shadow root and nothing painted of its own
	// may paint in a closed root, which cannot be read: unknown unless hinted.
	if (element.tagName.includes('-') && !element.shadowRoot && stops.length === 0 && !colour?.alpha) {
		return { layers: [hintAbove(element)] };
	}
	const layers: BackdropLayer[] = stops.length > 0 ? [stops.map((s) => faded(s, opacity))] : [];
	layers.push(colour && [faded(colour, opacity)]);
	return { layers };
}

function styleOf(element: Element): ElementStyle {
	let style = styleCache.get(element);
	if (!style) {
		style = readStyle(element);
		styleCache.set(element, style);
	}
	return style;
}

/** The layers one element paints behind a glass surface at a point, front first. */
function layersAt(element: Element, x: number, y: number, blur: number): BackdropLayer[] {
	const style = styleOf(element);
	if ('layers' in style) return style.layers;
	// Under a blur, as the glass paints it: fine stripes paint as their mix.
	const at = blurredGradientAt(style.gradient, style.box, x, y, blur);
	return [[faded(at, style.opacity)], style.colour && [faded(style.colour, style.opacity)]];
}

/**
 * The surface's own fill (its background, then its ::before and ::after), and
 * the saturation its backdrop-filter gives the fill and the page under it. A
 * pseudo-element that draws nothing (no content, display none, visibility
 * hidden or opacity 0) is left out. One that is faded, such as the navigation
 * bar's scroll edge while it fades in, draws its fill at its opacity and
 * saturates that much of the way.
 *
 * Its blur, scaled the same way, is how far a gradient under the glass is
 * mixed (see blurredGradientAt).
 *
 * The surface's own opacity, and its ancestors', are not read: they fade the
 * text on the surface with it, so the contrast between the two is the one at
 * full strength, which is the state a fading surface settles in.
 */
function surfaceOf(node: HTMLElement): { fill: Rgba; saturation: number; blur: number } {
	const layers: Rgba[] = [];
	let saturation = 1;
	let blur = 0;
	for (const pseudo of [null, '::before', '::after']) {
		const style = getComputedStyle(node, pseudo);
		let opacity = 1;
		if (pseudo) {
			if (style.content === 'none' || style.display === 'none' || style.visibility === 'hidden') continue;
			const parsed = Number.parseFloat(style.opacity);
			opacity = Number.isFinite(parsed) ? parsed : 1;
			if (opacity <= 0) continue;
		}
		const colour = readColour(style.backgroundColor);
		if (colour) layers.push(faded(colour, opacity));
		const filter = style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter');
		const amount = readSaturation(filter);
		saturation *= 1 + (amount - 1) * opacity;
		// A faded layer blurs only as far as it shows.
		blur = Math.max(blur, readBlur(filter) * opacity);
	}
	return { fill: flattenFill(layers), saturation, blur };
}

/** Whether nothing under this layer can show through it. */
function covers(layer: BackdropLayer): boolean {
	return !Array.isArray(layer) || layer.every((colour) => colour.alpha >= 1);
}

/** The elements at a point, front first, with open shadow roots opened up. */
function stackAt(x: number, y: number, inert: readonly InertPart[], layer: number, host: Element | null): Element[] {
	const stack: Element[] = [];
	for (const element of document.elementsFromPoint(x, y)) {
		const root = element.shadowRoot;
		if (root) {
			for (const inner of root.elementsFromPoint(x, y)) if (root.contains(inner)) stack.push(inner);
		}
		stack.push(element);
	}
	return inert.length === 0 && !host ? stack : withInert(stack, x, y, inert, layer, host);
}

function contains(box: DOMRect, x: number, y: number): boolean {
	return x >= box.left && x < box.right && y >= box.top && y < box.bottom;
}

function overlaps(a: DOMRect, b: DOMRect): boolean {
	return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** A top-level inert part of the page and its box. */
interface InertPart {
	root: Element;
	box: DOMRect;
}

/** The inert parts of the page, found once a frame. */
let inertCache: InertPart[] | null = null;

function inertParts(): InertPart[] {
	if (!inertCache) {
		inertCache = [];
		for (const root of document.querySelectorAll('[inert]')) {
			// Each inert part once: its own inert descendants are walked with it.
			if (root.parentElement?.closest('[inert]')) continue;
			inertCache.push({ root, box: root.getBoundingClientRect() });
		}
	}
	return inertCache;
}

/** The stacking layers read this frame. */
const layerCache = new Map<Element, number>();

/**
 * Roughly where an element paints among the page's stacking contexts: the
 * z-index of its outermost positioned ancestor that sets one, 0 where none
 * does, and above everything in the top layer (an open popover or a modal
 * dialog).
 */
function paintLayer(element: Element): number {
	const cached = layerCache.get(element);
	if (cached !== undefined) return cached;
	let layer = 0;
	for (let el: Element | null = element; el && el !== document.documentElement; el = el.parentElement) {
		if (inTopLayer(el)) {
			layer = Infinity;
			break;
		}
		const style = getComputedStyle(el);
		const z = Number.parseInt(style.zIndex, 10);
		if (style.position !== 'static' && Number.isFinite(z)) layer = z;
	}
	layerCache.set(element, layer);
	return layer;
}

function inTopLayer(element: Element): boolean {
	for (const selector of [':popover-open', ':modal']) {
		try {
			if (element.matches(selector)) return true;
		} catch {
			// An engine without the selector has no such top layer element.
		}
	}
	return false;
}

/**
 * The elements under a point in an inert part of the page. Hit testing skips
 * inert elements, and a modal Sheet or Alert makes the page behind it inert,
 * so without these the glass would read the canvas there. Children are taken
 * as painted over their parent and later siblings over earlier ones. A
 * `display: contents` wrapper, which has no box, is looked through. A child
 * outside its parent's box is not looked for.
 */
function inertAt(root: Element, x: number, y: number, found: Element[]) {
	const box = root.getBoundingClientRect();
	const inside = contains(box, x, y);
	if (!inside && !(box.width === 0 && box.height === 0 && getComputedStyle(root).display === 'contents')) return;
	const children = [...root.children];
	for (let i = children.length - 1; i >= 0; i--) inertAt(children[i]!, x, y, found);
	if (inside) found.push(root);
}

/**
 * The elements under a point that a modal dialog blocks: everything outside
 * it, its own ancestors included, which hit testing skips but which carry no
 * inert attribute. The dialog is drawn in front, and an inert part is walked
 * on its own (see inertAt), so neither is walked here. The rest is walked as
 * inertAt walks.
 */
function blockedAt(root: Element, x: number, y: number, found: Element[], host: Element) {
	if (root === host || root.hasAttribute('inert')) return;
	const box = root.getBoundingClientRect();
	const inside = contains(box, x, y);
	if (!inside && !(box.width === 0 && box.height === 0 && getComputedStyle(root).display === 'contents')) {
		if (!root.contains(host)) return;
	}
	const children = [...root.children];
	for (let i = children.length - 1; i >= 0; i--) blockedAt(children[i]!, x, y, found, host);
	if (inside) found.push(root);
}

/**
 * The stack with what is inert under the point added below everything hit
 * testing found but the body and the root, where the page behind a modal is.
 * The inert elements go in order of their stacking layer, highest first. One
 * on a layer above the surface paints over it, not behind it, so it is left
 * out. Within a layer the order is the document's, which is approximate for
 * positioned and floated content.
 */
function withInert(
	stack: Element[],
	x: number,
	y: number,
	inert: readonly InertPart[],
	layer: number,
	host: Element | null
): Element[] {
	const found: Element[] = [];
	for (const part of inert) inertAt(part.root, x, y, found);
	if (host) for (const child of [...document.body.children].reverse()) blockedAt(child, x, y, found, host);
	const behind = found
		.map((element, order) => ({ element, order, layer: paintLayer(element) }))
		.filter((entry) => entry.layer <= layer && !stack.includes(entry.element))
		.sort((a, b) => b.layer - a.layer || a.order - b.order)
		.map((entry) => entry.element);
	let at = stack.findIndex((element) => element === document.body || element === document.documentElement);
	if (at < 0) at = stack.length;
	return [...stack.slice(0, at), ...behind, ...stack.slice(at)];
}

function backdropAt(node: HTMLElement, x: number, y: number, canvas: Rgb, blur: number, inert: readonly InertPart[]): Rgb[] | null {
	// A modal dialog's ::backdrop paints under the dialog and over everything
	// outside it. Hit testing never finds a pseudo-element, nor the page the
	// dialog blocks, so both are added here.
	const host = modalHost(node);
	const stack = stackAt(x, y, inert, inert.length === 0 && !host ? 0 : paintLayer(node), host);
	// The surface, its content and anything in front of it are not behind it.
	let start = 0;
	stack.forEach((element, index) => {
		if (node.contains(element)) start = index + 1;
	});
	const layers: BackdropLayer[] = [];
	// The dim goes in before the first element outside the dialog.
	let dim = host ? modalBackdrop(host) : null;
	for (const element of stack.slice(start)) {
		if (dim && host && !host.contains(element)) {
			layers.push(dim);
			if (covers(dim)) return backdropCandidates(layers, canvas);
			dim = null;
		}
		const own = layersAt(element, x, y, blur);
		layers.push(...own);
		// Nothing further down shows through, so stop reading styles.
		if (own.some(covers)) return backdropCandidates(layers, canvas);
	}
	if (dim) layers.push(dim);
	return backdropCandidates(layers, canvas);
}

/** The modal dialog the surface is shown in, if any. */
function modalHost(node: HTMLElement): Element | null {
	let host: Element | null = null;
	try {
		host = node.closest(':modal');
	} catch {
		// An engine that cannot parse the selector has no modal dialogs.
	}
	return host;
}

/** The fill a modal dialog's ::backdrop draws, or null when it draws none. */
function modalBackdrop(dialog: Element): BackdropLayer {
	const colour = readColour(getComputedStyle(dialog, '::backdrop').backgroundColor);
	return colour && colour.alpha > 0 ? [colour] : null;
}

/** A colour custom property set on the surface, if it reads as a colour. */
function tokenColour(node: HTMLElement, name: string): Rgba | null {
	return readColour(getComputedStyle(node).getPropertyValue(name));
}

/**
 * The surfaces accent text may sit on: the glass, and the glass under a
 * selection fill (--glass-active-bg), as the selected tab sits on.
 */
function accentSurfaces(node: HTMLElement, surfaces: readonly Rgb[]): Rgb[] {
	const selection = tokenColour(node, '--glass-active-bg');
	if (!selection) return [...surfaces];
	return [...surfaces, ...surfaces.map((surface) => paintOver(selection, surface))];
}

/** Each tone's capsule under the surface's labels, painted over every surface, or none. */
/** Each tone's capsule under the surface's labels, or none where it names none. */
function capsuleColours(node: HTMLElement): Partial<Record<BackdropTone, Rgba>> {
	const found: Partial<Record<BackdropTone, Rgba>> = {};
	for (const tone of ['light', 'dark'] as const) {
		const capsule = tokenColour(node, LABEL_FILL[tone]);
		if (capsule) found[tone] = capsule;
	}
	return found;
}

/** Each tone's capsule painted over every surface. */
function capsuleSurfaces(colours: Partial<Record<BackdropTone, Rgba>>, surfaces: readonly Rgb[]): Partial<Record<BackdropTone, Rgb[]>> {
	const found: Partial<Record<BackdropTone, Rgb[]>> = {};
	for (const tone of ['light', 'dark'] as const) {
		const capsule = colours[tone];
		if (capsule) found[tone] = surfaces.map((surface) => paintOver(capsule, surface));
	}
	return found;
}

/**
 * For a surface that draws capsules under its labels: the tone, and how much
 * to veil the glass toward that tone's background, so the labels hold 4.5:1
 * on the glass and on their capsule. The chosen tone keeps a veil it can hold
 * with; the other tone is taken only where it holds with less veil.
 */
function veilFor(
	tone: BackdropTone,
	surfaces: readonly Rgb[],
	colours: Partial<Record<BackdropTone, Rgba>>
): { tone: BackdropTone; veil: number } {
	const own = toneVeil(tone, surfaces, colours[tone] ?? null);
	if (own === 0) return { tone, veil: 0 };
	const other: BackdropTone = tone === 'light' ? 'dark' : 'light';
	const theirs = toneVeil(other, surfaces, colours[other] ?? null);
	if (theirs !== null && (own === null || theirs < own)) return { tone: other, veil: theirs };
	return { tone, veil: own ?? 0 };
}

/** A percentage custom property on the surface, or null when it is not one. */
function tokenPercent(node: HTMLElement, name: string): number | null {
	const match = /^\s*([\d.]+)%\s*$/.exec(getComputedStyle(node).getPropertyValue(name));
	return match ? Number(match[1]) : null;
}

/**
 * How much danger colour danger text keeps, in percent: the strength the
 * surface gives it for this tone where that holds 4.5:1 on the tone's label
 * capsule, the only thing behind the label, else the most below it that
 * does. Mixed toward black or white, the label keeps its hue, so it stays red
 * wherever a red can hold. A surface that asks for it (PLAIN_DANGER) and
 * names no capsule for the tone has its danger text measured on the glass.
 * Null where it does neither or the danger colour is not opaque.
 */
function dangerStepOf(
	node: HTMLElement,
	tone: BackdropTone,
	capsules: Partial<Record<BackdropTone, Rgb[]>>,
	glass: readonly Rgb[]
): number | null {
	const onCapsule = capsules[tone] ?? (asksPlainDanger(node) ? glass : undefined);
	if (!onCapsule) return null;
	const danger = tokenColour(node, '--color-danger');
	if (!danger || danger.alpha < 1) return null;
	return dangerMix(tone, danger.rgb, onCapsule, tokenPercent(node, DANGER_STRENGTH[tone]) ?? 100);
}

/**
 * Whether the surface asks for danger text measured on its glass. A
 * destructive Button added after the surface was measured asks for a new
 * measure itself (refreshAdaptiveTone), so it is not missed.
 */
function asksPlainDanger(node: HTMLElement): boolean {
	return getComputedStyle(node).getPropertyValue(PLAIN_DANGER).trim() === '1';
}

/**
 * For a surface that keeps its danger text red: the tone and veil under which
 * the labels hold and the danger text keeps its red (see dangerVeil), or the
 * given ones where it does not ask, its danger colour is not opaque, or no
 * veil does.
 */
function keepRed(
	node: HTMLElement,
	surfaces: readonly Rgb[],
	colours: Partial<Record<BackdropTone, Rgba>>,
	chosen: { tone: BackdropTone; veil: number }
): { tone: BackdropTone; veil: number } {
	if (getComputedStyle(node).getPropertyValue(KEEP_RED).trim() !== '1') return chosen;
	const danger = tokenColour(node, '--color-danger');
	if (!danger || danger.alpha < 1) return chosen;
	const strengths = {
		light: tokenPercent(node, DANGER_STRENGTH.light) ?? 100,
		dark: tokenPercent(node, DANGER_STRENGTH.dark) ?? 100
	};
	return dangerVeil(surfaces, colours, danger.rgb, strengths, chosen) ?? chosen;
}

/** Works out one surface's tone without writing anything. Null keeps what it has. */
function measure(node: HTMLElement, entry: Entry): Decision | null {
	if (!node.isConnected) return null;
	if (prefers('(forced-colors: active)') || node.closest('[data-glass-adaptive="off"]')) {
		return { tone: null, secondary: null, accent: null, danger: null, veil: null };
	}
	const box = node.getBoundingClientRect();
	const points = samplePoints(box, window.innerWidth, window.innerHeight);
	// Off screen or not laid out: keep what it has until it can be measured.
	entry.pending = points.length === 0;
	if (entry.pending) return null;
	const { fill, saturation, blur } = surfaceOf(node);
	// Only the inert parts of the page that the surface lies over are walked.
	const inert = inertParts().filter((part) => overlaps(part.box, box));
	const canvas = canvasColour();
	// An engine that paints backdrop-filter saturates the fill and the page
	// under it together. One that does not shows the page with the fill over it.
	const filtered = paintsBackdropFilter();
	const surfaces: Rgb[] = [];
	for (const [x, y] of points) {
		// Only an engine that paints the blur mixes what is under the glass.
		for (const colour of backdropAt(node, x, y, canvas, filtered ? blur : 0, inert) ?? []) {
			const painted = paintOver(fill, colour);
			surfaces.push(filtered ? saturate(painted, saturation) : painted);
		}
	}
	const colours = capsuleColours(node);
	let tone = chooseTone(surfaces, entry.tone, capsuleSurfaces(colours, surfaces));
	if (tone === null) return { tone: null, secondary: null, accent: null, danger: null, veil: null };
	// A surface that names its label capsules may veil its glass so its labels
	// hold on both. The rest is measured on the veiled glass.
	let veil: number | null = null;
	if (colours.light || colours.dark) {
		({ tone, veil } = veilFor(tone, surfaces, colours));
		({ tone, veil } = keepRed(node, surfaces, colours, { tone, veil }));
	}
	const glass = veilSurfaces(tone, surfaces, veil ?? 0);
	const accent = tokenColour(node, '--color-accent');
	return {
		tone,
		secondary: secondaryStep(tone, glass),
		accent: accent && accent.alpha >= 1 ? accentStep(tone, accent.rgb, accentSurfaces(node, glass)) : null,
		danger: dangerStepOf(node, tone, capsuleSurfaces(colours, glass), glass),
		veil
	};
}

function setAttribute(node: HTMLElement, name: string, value: string | null) {
	if (value === null) node.removeAttribute(name);
	else if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

function write(node: HTMLElement, decision: Decision) {
	setAttribute(node, TONE_ATTRIBUTE, decision.tone);
	setAttribute(node, SECONDARY_ATTRIBUTE, decision.secondary === null ? null : String(decision.secondary));
	setAttribute(node, ACCENT_ATTRIBUTE, decision.accent === null ? null : String(decision.accent));
	setAttribute(node, DANGER_ATTRIBUTE, decision.danger === null ? null : String(decision.danger));
	if (decision.danger === null) node.style.removeProperty(DANGER_MIX_PROPERTY);
	else node.style.setProperty(DANGER_MIX_PROPERTY, `${decision.danger}%`);
	setAttribute(node, VEIL_ATTRIBUTE, decision.veil === null ? null : String(decision.veil));
	if (!decision.veil || !decision.tone) node.style.removeProperty(VEIL_PROPERTY);
	else node.style.setProperty(VEIL_PROPERTY, `rgba(${decision.tone === 'dark' ? '0, 0, 0' : '255, 255, 255'}, ${decision.veil / 100})`);
}

function commit(node: HTMLElement, entry: Entry, decision: Decision) {
	entry.tone = decision.tone;
	write(node, decision);
}

/** Whether the surface moves against the page as it scrolls. */
function isFloating(node: HTMLElement): boolean {
	for (let el: Element | null = node; el; el = el.parentElement) {
		const position = getComputedStyle(el).position;
		if (position === 'fixed' || position === 'sticky') return true;
	}
	return false;
}

function listen(target: EventTarget, type: string, handler: (event: Event) => void, options?: AddEventListenerOptions) {
	target.addEventListener(type, handler, options);
	teardown.push(() => target.removeEventListener(type, handler, options));
}

function onPoll() {
	for (const [node, entry] of entries) if (entry.floating && entry.visible) schedule(node);
}

/** Runs the 500ms check only while a floating surface is on screen and the page is shown. */
function updatePoll() {
	let needed = false;
	if (document.visibilityState !== 'hidden') {
		for (const entry of entries.values()) if (entry.floating && entry.visible) needed = true;
	}
	if (needed && poll === undefined) poll = setInterval(onPoll, POLL_INTERVAL);
	if (!needed && poll !== undefined) {
		clearInterval(poll);
		poll = undefined;
	}
}

function start() {
	if (typeof IntersectionObserver === 'function') {
		const observer = new IntersectionObserver((records) => {
			for (const record of records) {
				const entry = entries.get(record.target as HTMLElement);
				if (!entry) continue;
				entry.visible = record.isIntersecting;
				schedule(record.target as HTMLElement);
			}
			updatePoll();
		}, { threshold: [0, 0.25, 0.5, 0.75, 1] });
		intersection = observer;
		teardown.push(() => observer.disconnect());
	}
	if (typeof ResizeObserver === 'function') {
		const observer = new ResizeObserver((records) => {
			for (const record of records) {
				const node = record.target as HTMLElement;
				// The page changed size: content loaded or moved, so what is under a
				// surface in the page flow may have changed with nothing scrolling.
				if (node === document.documentElement) {
					onPageResize();
					continue;
				}
				const entry = entries.get(node);
				if (!entry) continue;
				entry.floating = isFloating(node);
				schedule(node);
			}
			updatePoll();
		});
		resize = observer;
		observer.observe(document.documentElement);
		teardown.push(() => observer.disconnect());
	}
	if (typeof MutationObserver === 'function') {
		const observer = new MutationObserver(onThemeChange);
		for (const root of [document.documentElement, document.body]) {
			if (root) observer.observe(root, { attributes: true, attributeFilter: ROOT_ATTRIBUTES });
		}
		teardown.push(() => observer.disconnect());
	}
	if (typeof matchMedia === 'function') {
		for (const query of MEDIA_QUERIES) listen(matchMedia(query), 'change', onThemeChange);
	}
	// Capture, so a scroll in any scroller reaches it. Passive: it never blocks.
	listen(window, 'scroll', onScroll, { capture: true, passive: true });
	listen(window, 'resize', scheduleAll, { passive: true });
	listen(window, 'popstate', scheduleAll);
	listen(window, 'hashchange', scheduleAll);
	for (const type of CHANGE_EVENTS) listen(document, type, onChangeEvent, { capture: true, passive: true });
	listen(document, 'transitionrun', onFillTransitionStart, { capture: true, passive: true });
	listen(document, 'transitionend', onFillTransitionEnd, { capture: true, passive: true });
	listen(document, 'transitioncancel', onFillTransitionEnd, { capture: true, passive: true });
	listen(document, 'visibilitychange', updatePoll);
}

function stop() {
	for (const undo of teardown) undo();
	teardown = [];
	intersection = resize = undefined;
	cancelAnimationFrame(frame);
	frame = 0;
	clearTimeout(settle);
	clearTimeout(pageSettle);
	clearInterval(poll);
	poll = undefined;
}

function watch(node: HTMLElement) {
	if (entries.has(node)) return;
	if (entries.size === 0) start();
	// Visible until the observer says otherwise, so the first frame measures it.
	const entry: Entry = { visible: true, tone: null, floating: isFloating(node), pending: false };
	entries.set(node, entry);
	intersection?.observe(node);
	resize?.observe(node);
	// Measured now, before the first paint, so the text does not start in the
	// theme colour and then flip. The fade waits a frame, so this does not fade.
	const decision = measure(node, entry);
	clearFrameCaches();
	if (decision) commit(node, entry, decision);
	updatePoll();
}

function unwatch(node: HTMLElement) {
	entries.delete(node);
	dirty.delete(node);
	fading.delete(node);
	intersection?.unobserve(node);
	resize?.unobserve(node);
	if (entries.size === 0) stop();
	else updatePoll();
}

/** Whether this engine paints `backdrop-filter`, so the glass saturation shows. */
function paintsBackdropFilter(): boolean {
	if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return false;
	return CSS.supports('backdrop-filter', 'saturate(2)') || CSS.supports('-webkit-backdrop-filter', 'saturate(2)');
}

function supported(): boolean {
	return typeof document.elementsFromPoint === 'function' && typeof requestAnimationFrame === 'function';
}

const NONE: Decision = { tone: null, secondary: null, accent: null, danger: null, veil: null };

function apply(node: HTMLElement, tone: GlassTone) {
	if (tone === 'auto' && supported()) {
		watch(node);
		return;
	}
	unwatch(node);
	write(node, { ...NONE, tone: tone === 'light' || tone === 'dark' ? tone : null });
}

export function adaptiveTone(node: HTMLElement, options: AdaptiveToneOptions = {}) {
	let tone = resolveGlassTone(options.tone);
	let alive = true;
	apply(node, tone);
	// Whatever the tone, transitions on the surface wait for the frame after the
	// first one, so the text does not fade from the theme colour into it.
	const ready = () => {
		if (alive) node.setAttribute(READY_ATTRIBUTE, '');
	};
	if (typeof requestAnimationFrame === 'function') requestAnimationFrame(ready);
	else ready();
	return {
		update(next: AdaptiveToneOptions = {}) {
			const resolved = resolveGlassTone(next.tone);
			if (resolved === tone) return;
			tone = resolved;
			apply(node, tone);
			// The framework may drop a ready mark it wrote for a forced tone.
			if (typeof requestAnimationFrame === 'function') requestAnimationFrame(ready);
			else ready();
			// A forced tone was in the markup, which the framework may clear after
			// this runs, so check again on the next frame.
			if (entries.has(node)) schedule(node);
		},
		destroy() {
			alive = false;
			unwatch(node);
			write(node, NONE);
			node.removeAttribute(READY_ATTRIBUTE);
		}
	};
}
