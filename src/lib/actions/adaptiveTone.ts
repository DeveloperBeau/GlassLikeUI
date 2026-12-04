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
 * still hold 4.5:1.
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
 * `refreshAdaptiveTone()` is called. Only surfaces on screen do work.
 *
 * A page turns the automatic tone off for everything inside an element with
 * `data-glass-adaptive="off"`, such as `<html>`. Forced colours turn it off too.
 */
import {
	accentStep,
	backdropCandidates,
	chooseTone,
	fillVariants,
	flattenFill,
	gradientColours,
	linearGradientAt,
	paintOver,
	parseCssColor,
	parseLinearGradient,
	readBackdropHint,
	resolveGlassTone,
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
/** Set a frame after the first tone, so the text fades on later flips only. */
const READY_ATTRIBUTE = 'data-glass-tone-ready';

/** Elements whose pixels adaptiveTone does not read. */
const MEDIA_TAGS = new Set(['IMG', 'VIDEO', 'CANVAS', 'IFRAME', 'PICTURE', 'OBJECT', 'EMBED']);

/** The canvas colours browsers paint where the page paints nothing. */
const CANVAS_LIGHT: Rgb = [255, 255, 255];
const CANVAS_DARK: Rgb = [18, 18, 18];

/** Settles a theme change whose fills cross-fade, after the longest transition. */
const SETTLE_DELAY = 400;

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

interface Entry {
	visible: boolean;
	tone: BackdropTone | null;
	/** Fixed or sticky, or inside such an element, so it moves against the page. */
	floating: boolean;
}

interface Decision {
	tone: BackdropTone | null;
	secondary: number | null;
	accent: number | null;
}

const entries = new Map<HTMLElement, Entry>();
const dirty = new Set<HTMLElement>();
let frame = 0;
let settle: ReturnType<typeof setTimeout> | undefined;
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

function scheduleFloating() {
	for (const [node, entry] of entries) if (entry.floating) schedule(node);
}

/**
 * Checks every glass surface's tone again on the next frame. Call it after
 * changing what is behind glass with nothing scrolling, such as swapping a
 * route's content at the top of the page.
 */
export function refreshAdaptiveTone(): void {
	scheduleAll();
}

function onThemeChange() {
	scheduleAll();
	clearTimeout(settle);
	settle = setTimeout(scheduleAll, SETTLE_DELAY);
}

/** A transition or animation ended: re-check, unless it was on glass itself. */
function onChangeEvent(event: Event) {
	const target = event.target;
	if (!(target instanceof Node)) return;
	for (const node of entries.keys()) if (node.contains(target)) return;
	scheduleAll();
}

function flush() {
	frame = 0;
	const batch = [...dirty];
	dirty.clear();
	styleCache.clear();
	// Every read first, then every write, so the writes force no layout between reads.
	const decisions: Array<[HTMLElement, Entry, Decision]> = [];
	for (const node of batch) {
		const entry = entries.get(node)!;
		// Off screen: skipped, and measured again when the observer brings it back.
		if (!entry.visible) continue;
		const decision = measure(node, entry);
		if (decision) decisions.push([node, entry, decision]);
	}
	styleCache.clear();
	for (const [node, entry, decision] of decisions) commit(node, entry, decision);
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
		// A value the canvas cannot read leaves fillStyle as it was.
		painter.fillStyle = '#010203';
		painter.fillStyle = value;
		if (painter.fillStyle !== '#010203' || value.trim().toLowerCase() === '#010203') {
			painter.clearRect(0, 0, 1, 1);
			painter.fillRect(0, 0, 1, 1);
			const [r, g, b, a] = painter.getImageData(0, 0, 1, 1).data;
			colour = { rgb: [r!, g!, b!], alpha: a! / 255 };
		}
	}
	colourCache.set(value, colour);
	return colour;
}

interface ElementStyle {
	/** The layers the element paints, or null to work them out per point (a linear gradient). */
	layers: BackdropLayer[] | null;
	gradient: LinearGradient | null;
	colour: Rgba | null;
	opacity: number;
	box: DOMRect | null;
}

/** Styles read this frame, so an element under several points is read once. */
const styleCache = new Map<Element, ElementStyle>();

const faded = (colour: Rgba, opacity: number): Rgba => ({ rgb: colour.rgb, alpha: colour.alpha * opacity });

function hintAbove(element: Element): BackdropLayer {
	return readBackdropHint(element.closest('[data-glass-backdrop]')?.getAttribute('data-glass-backdrop') ?? null);
}

function styleOf(element: Element): ElementStyle {
	const cached = styleCache.get(element);
	if (cached) return cached;
	const result: ElementStyle = { layers: null, gradient: null, colour: null, opacity: 1, box: null };
	const own = readBackdropHint(element.getAttribute('data-glass-backdrop'));
	if (own) {
		result.layers = [own];
	} else if (MEDIA_TAGS.has(element.tagName) || element instanceof SVGElement) {
		result.layers = [hintAbove(element)];
	} else {
		const style = getComputedStyle(element);
		const opacity = Number.parseFloat(style.opacity);
		result.opacity = Number.isFinite(opacity) ? opacity : 1;
		result.colour = readColour(style.backgroundColor);
		result.gradient = parseLinearGradient(style.backgroundImage, readColour);
		if (result.gradient) {
			result.box = element.getBoundingClientRect();
		} else {
			const stops = gradientColours(style.backgroundImage, readColour);
			if (stops === null) result.layers = [hintAbove(element)];
			else {
				result.layers = stops.length > 0 ? [stops.map((s) => faded(s, result.opacity))] : [];
				result.layers.push(result.colour && [faded(result.colour, result.opacity)]);
			}
		}
	}
	styleCache.set(element, result);
	return result;
}

/** The layers one element paints behind a glass surface at a point, front first. */
function layersAt(element: Element, x: number, y: number): BackdropLayer[] {
	const style = styleOf(element);
	if (style.layers) return style.layers;
	const at = linearGradientAt(style.gradient!, style.box!, x, y);
	return [[faded(at, style.opacity)], style.colour && [faded(style.colour, style.opacity)]];
}

/** The surface's own fill: its background, then its ::before and ::after. */
function fillOf(node: HTMLElement): Rgba {
	const layers: Rgba[] = [];
	for (const pseudo of [null, '::before', '::after']) {
		const colour = readColour(getComputedStyle(node, pseudo).backgroundColor);
		if (colour) layers.push(colour);
	}
	return flattenFill(layers);
}

/** Whether nothing under this layer can show through it. */
function covers(layer: BackdropLayer): boolean {
	return !Array.isArray(layer) || layer.every((colour) => colour.alpha >= 1);
}

/** The elements at a point, front first, with open shadow roots opened up. */
function stackAt(x: number, y: number): Element[] {
	const stack: Element[] = [];
	for (const element of document.elementsFromPoint(x, y)) {
		const root = element.shadowRoot;
		if (root) {
			for (const inner of root.elementsFromPoint(x, y)) if (root.contains(inner)) stack.push(inner);
		}
		stack.push(element);
	}
	return stack;
}

/** The opaque colours that may sit behind the surface at one point, or null. */
function backdropAt(node: HTMLElement, x: number, y: number, canvas: Rgb): Rgb[] | null {
	const stack = stackAt(x, y);
	// The surface, its content and anything in front of it are not behind it.
	let start = 0;
	stack.forEach((element, index) => {
		if (node.contains(element)) start = index + 1;
	});
	const layers: BackdropLayer[] = [];
	for (const element of stack.slice(start)) {
		const own = layersAt(element, x, y);
		layers.push(...own);
		// Nothing further down shows through, so stop reading styles.
		if (own.some(covers)) break;
	}
	return backdropCandidates(layers, canvas);
}

/** A colour custom property set on the surface, if it reads as a colour. */
function tokenColour(node: HTMLElement, name: string): Rgba | null {
	const value = getComputedStyle(node).getPropertyValue(name).trim();
	return value === '' ? null : readColour(value);
}

/**
 * The surfaces accent text may sit on: the glass, and the glass under a
 * selection fill (--glass-active-bg), as the selected tab sits on.
 */
function accentSurfaces(node: HTMLElement, surfaces: readonly Rgb[]): Rgb[] {
	const selection = tokenColour(node, '--glass-active-bg');
	if (!selection || selection.alpha === 0) return [...surfaces];
	return [...surfaces, ...surfaces.map((surface) => paintOver(selection, surface))];
}

/** Works out one surface's tone without writing anything. Null keeps what it has. */
function measure(node: HTMLElement, entry: Entry): Decision | null {
	if (!node.isConnected) return null;
	if (prefers('(forced-colors: active)') || node.closest('[data-glass-adaptive="off"]')) {
		return { tone: null, secondary: null, accent: null };
	}
	const box = node.getBoundingClientRect();
	const points = samplePoints(box, window.innerWidth, window.innerHeight);
	// Off screen or not laid out: keep what it has until it can be measured.
	if (points.length === 0) return null;
	const fills = fillVariants(fillOf(node));
	const canvas = canvasColour();
	const surfaces: Rgb[] = [];
	for (const [x, y] of points) {
		for (const colour of backdropAt(node, x, y, canvas) ?? []) {
			for (const variant of fills) surfaces.push(paintOver(variant, colour));
		}
	}
	const tone = chooseTone(surfaces, entry.tone);
	if (tone === null) return { tone: null, secondary: null, accent: null };
	const accent = tokenColour(node, '--color-accent');
	return {
		tone,
		secondary: secondaryStep(tone, surfaces),
		accent: accent && accent.alpha >= 1 ? accentStep(tone, accent.rgb, accentSurfaces(node, surfaces)) : null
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
	if (document.visibilityState === 'hidden') return;
	for (const [node, entry] of entries) if (entry.floating && entry.visible) schedule(node);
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
		});
		intersection = observer;
		teardown.push(() => observer.disconnect());
	}
	if (typeof ResizeObserver === 'function') {
		const observer = new ResizeObserver((records) => {
			for (const record of records) {
				const node = record.target as HTMLElement;
				const entry = entries.get(node);
				if (!entry) continue;
				entry.floating = isFloating(node);
				schedule(node);
			}
		});
		resize = observer;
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
	listen(window, 'scroll', scheduleFloating, { capture: true, passive: true });
	listen(window, 'resize', scheduleAll, { passive: true });
	listen(window, 'popstate', scheduleAll);
	listen(window, 'hashchange', scheduleAll);
	for (const type of CHANGE_EVENTS) listen(document, type, onChangeEvent, { capture: true, passive: true });
	poll = setInterval(onPoll, POLL_INTERVAL);
}

function stop() {
	for (const undo of teardown) undo();
	teardown = [];
	intersection = resize = undefined;
	cancelAnimationFrame(frame);
	frame = 0;
	clearTimeout(settle);
	clearInterval(poll);
}

function watch(node: HTMLElement) {
	if (entries.has(node)) return;
	if (entries.size === 0) start();
	// Visible until the observer says otherwise, so the first frame measures it.
	const entry: Entry = { visible: true, tone: null, floating: isFloating(node) };
	entries.set(node, entry);
	intersection?.observe(node);
	resize?.observe(node);
	// Measured now, before the first paint, so the text does not start in the
	// theme colour and then flip. The fade waits a frame, so this does not fade.
	const decision = measure(node, entry);
	styleCache.clear();
	if (decision) commit(node, entry, decision);
}

function unwatch(node: HTMLElement) {
	entries.delete(node);
	dirty.delete(node);
	intersection?.unobserve(node);
	resize?.unobserve(node);
	if (entries.size === 0) stop();
}

function supported(): boolean {
	return typeof document.elementsFromPoint === 'function' && typeof requestAnimationFrame === 'function';
}

const NONE: Decision = { tone: null, secondary: null, accent: null };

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
