/**
 * Svelte action: flips a glass surface's text between dark and light to suit
 * what is behind it, as iOS 26 Liquid Glass does. Glass wires it in, so every
 * glass surface has it.
 *
 * The surface gets `data-glass-tone="light"` over a light backdrop and
 * `data-glass-tone="dark"` over a dark one. glasslikeui.css turns that into
 * `--glass-fg` and `--glass-fg-secondary`, which component text reads with the
 * theme colour as the fallback. `data-glass-tone-secondary` holds how dim
 * secondary text may go and still hold 4.5:1.
 *
 * A page cannot read the pixels behind an element, so the backdrop is
 * estimated: a few points on the surface are hit tested with
 * `document.elementsFromPoint`, and the background colours below the surface
 * are painted together, with the surface's own fill on top. Images, video and
 * canvas are not read. An author marks them, or a section holding them, with
 * `data-glass-backdrop="light|dark"`. A point with an unmarked one is skipped,
 * and a surface with no readable point keeps the theme colours.
 *
 * Work runs once per animation frame while the page scrolls or resizes, only
 * for surfaces on screen. Nothing runs while nothing moves.
 *
 * A page turns the automatic tone off for everything inside an element with
 * `data-glass-adaptive="off"`, such as `<html>`. Forced colours turn it off too.
 */
import {
	backdropCandidates,
	chooseTone,
	flattenFill,
	gradientColours,
	paintOver,
	parseCssColor,
	readBackdropHint,
	resolveGlassTone,
	samplePoints,
	secondaryStep,
	type BackdropLayer,
	type BackdropTone,
	type GlassTone,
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

/** Elements whose pixels adaptiveTone does not read. */
const MEDIA_TAGS = new Set(['IMG', 'VIDEO', 'CANVAS', 'IFRAME', 'PICTURE', 'OBJECT', 'EMBED']);

/** The canvas colours browsers paint where the page paints nothing. */
const CANVAS_LIGHT: Rgb = [255, 255, 255];
const CANVAS_DARK: Rgb = [18, 18, 18];

/** Settles a theme change whose fills cross-fade, after the longest transition. */
const SETTLE_DELAY = 400;

/** Root attributes a theme or preference switch writes. */
const ROOT_ATTRIBUTES = ['data-theme', 'class', 'style', 'data-reduced-transparency', 'data-contrast', 'data-glass-adaptive'];

const MEDIA_QUERIES = [
	'(prefers-color-scheme: dark)',
	'(prefers-reduced-transparency: reduce)',
	'(prefers-contrast: more)',
	'(forced-colors: active)'
];

interface Entry {
	visible: boolean;
	tone: BackdropTone | null;
}

const entries = new Map<HTMLElement, Entry>();
const dirty = new Set<HTMLElement>();
let frame = 0;
let settle: ReturnType<typeof setTimeout> | undefined;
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

function onThemeChange() {
	scheduleAll();
	clearTimeout(settle);
	settle = setTimeout(scheduleAll, SETTLE_DELAY);
}

function flush() {
	frame = 0;
	const batch = [...dirty];
	dirty.clear();
	for (const node of batch) {
		const entry = entries.get(node)!;
		// Off screen: skipped, and measured again when the observer brings it back.
		if (entry.visible) evaluate(node, entry);
	}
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

/** The layers one element paints behind a glass surface, front first. */
function layersOf(element: Element): BackdropLayer[] {
	const own = readBackdropHint(element.getAttribute('data-glass-backdrop'));
	if (own) return [own];
	const style = getComputedStyle(element);
	const opacity = Number.parseFloat(style.opacity);
	const alpha = Number.isFinite(opacity) ? opacity : 1;
	const stops = gradientColours(style.backgroundImage);
	if (MEDIA_TAGS.has(element.tagName) || stops === null) {
		return [readBackdropHint(element.closest('[data-glass-backdrop]')?.getAttribute('data-glass-backdrop') ?? null)];
	}
	const colour = parseCssColor(style.backgroundColor);
	const faded = (c: Rgba): Rgba => ({ rgb: c.rgb, alpha: c.alpha * alpha });
	const layers: BackdropLayer[] = stops.length > 0 ? [stops.map(faded)] : [];
	layers.push(colour && [faded(colour)]);
	return layers;
}

/** The surface's own fill: its background, then its ::before and ::after. */
function fillOf(node: HTMLElement): Rgba {
	const layers: Rgba[] = [];
	for (const pseudo of [null, '::before', '::after']) {
		const colour = parseCssColor(getComputedStyle(node, pseudo).backgroundColor);
		if (colour) layers.push(colour);
	}
	return flattenFill(layers);
}

/** Whether nothing under this layer can show through it. */
function covers(layer: BackdropLayer): boolean {
	return !Array.isArray(layer) || layer.every((colour) => colour.alpha >= 1);
}

/** The opaque colours that may sit behind the surface at one point, or null. */
function backdropAt(node: HTMLElement, x: number, y: number, canvas: Rgb): Rgb[] | null {
	const stack = document.elementsFromPoint(x, y);
	// The surface, its content and anything in front of it are not behind it.
	let start = 0;
	stack.forEach((element, index) => {
		if (node.contains(element)) start = index + 1;
	});
	const layers: BackdropLayer[] = [];
	for (const element of stack.slice(start)) {
		const own = layersOf(element);
		layers.push(...own);
		// Nothing further down shows through, so stop reading styles.
		if (own.some(covers)) break;
	}
	return backdropCandidates(layers, canvas);
}

function write(node: HTMLElement, tone: BackdropTone | null, secondary: number | null) {
	if (tone === null) node.removeAttribute(TONE_ATTRIBUTE);
	else if (node.getAttribute(TONE_ATTRIBUTE) !== tone) node.setAttribute(TONE_ATTRIBUTE, tone);
	const step = secondary === null ? null : String(secondary);
	if (step === null) node.removeAttribute(SECONDARY_ATTRIBUTE);
	else if (node.getAttribute(SECONDARY_ATTRIBUTE) !== step) node.setAttribute(SECONDARY_ATTRIBUTE, step);
}

/** Works out and writes one surface's tone. */
function evaluate(node: HTMLElement, entry: Entry) {
	if (!node.isConnected) return;
	if (prefers('(forced-colors: active)') || node.closest('[data-glass-adaptive="off"]')) {
		entry.tone = null;
		write(node, null, null);
		return;
	}
	const box = node.getBoundingClientRect();
	const points = samplePoints(box, window.innerWidth, window.innerHeight);
	// Off screen or not laid out: keep what it has until it can be measured.
	if (points.length === 0) return;
	const fill = fillOf(node);
	const canvas = canvasColour();
	const surfaces: Rgb[] = [];
	for (const [x, y] of points) {
		for (const colour of backdropAt(node, x, y, canvas) ?? []) surfaces.push(paintOver(fill, colour));
	}
	entry.tone = chooseTone(surfaces, entry.tone);
	write(node, entry.tone, entry.tone && secondaryStep(entry.tone, surfaces));
}

function listen(target: EventTarget, type: string, handler: () => void, options?: AddEventListenerOptions) {
	target.addEventListener(type, handler, options);
	teardown.push(() => target.removeEventListener(type, handler, options));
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
				if (entries.has(record.target as HTMLElement)) schedule(record.target as HTMLElement);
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
	listen(window, 'scroll', scheduleAll, { capture: true, passive: true });
	listen(window, 'resize', scheduleAll, { passive: true });
}

function stop() {
	for (const undo of teardown) undo();
	teardown = [];
	intersection = resize = undefined;
	cancelAnimationFrame(frame);
	frame = 0;
	clearTimeout(settle);
}

function watch(node: HTMLElement) {
	if (entries.has(node)) return;
	if (entries.size === 0) start();
	// Visible until the observer says otherwise, so the first frame measures it.
	const entry: Entry = { visible: true, tone: null };
	entries.set(node, entry);
	intersection?.observe(node);
	resize?.observe(node);
	// Measured now, before the first paint, so the text does not start in the
	// theme colour and then flip.
	evaluate(node, entry);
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

function apply(node: HTMLElement, tone: GlassTone) {
	if (tone === 'auto' && supported()) {
		watch(node);
		return;
	}
	unwatch(node);
	write(node, tone === 'light' || tone === 'dark' ? tone : null, null);
}

export function adaptiveTone(node: HTMLElement, options: AdaptiveToneOptions = {}) {
	let tone = resolveGlassTone(options.tone);
	apply(node, tone);
	return {
		update(next: AdaptiveToneOptions = {}) {
			const resolved = resolveGlassTone(next.tone);
			if (resolved === tone) return;
			tone = resolved;
			apply(node, tone);
		},
		destroy() {
			unwatch(node);
			write(node, null, null);
		}
	};
}
