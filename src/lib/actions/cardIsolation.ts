/**
 * Whether a Glass card's content needs its own isolated group to paint as it
 * does, so the card cannot let go of its isolation for a panel floating in
 * place inside it (see floatingLayer.ts). Every case this cannot read counts
 * as needing the group: the panel then goes in the top layer, as in 1.15.0,
 * and the worst that happens is Safari's bar under its toolbar, never a card
 * painted differently. Internal.
 */

/** How many elements the walk reads before it gives up and keeps the group. */
export const WALK_LIMIT = 1500;

/** How long, in milliseconds, the walk runs before it gives up and keeps the group. */
export const WALK_MS = 4;

/** What the walk needs from floatingLayer.ts, passed in to keep the two apart. */
export interface CardReader {
	view: Window;
	/** The parent in the flattened tree, through slots and shadow hosts. */
	parentOf(el: Element): Element | null;
	/** Whether the element is a stacking context, which keeps what paints inside it to itself. */
	holds(style: CSSStyleDeclaration, el: Element): boolean;
	/** The current time in milliseconds. */
	now(): number;
}

/**
 * Whether anything in the content, beside the panel, relies on the content's
 * isolation: a z-index other than 0, which would stack against the page (a
 * negative one drops behind the card), or a blend mode, which would blend
 * with the glass and the page. Elements and their ::before and ::after are
 * read down to the first stacking context, and so are the style rules that
 * apply only in a state, such as :hover, which the computed style at the
 * time of the read cannot show.
 */
export function needsOwnGroup(content: Element, panel: Element, reader: CardReader): boolean {
	const { view } = reader;
	const end = reader.now() + WALK_MS;
	const scopes: ShadowRoot[] = [];
	const animations = new Set<string>();
	const queue = childrenOf(content, scopes);
	let seen = 0;
	while (queue.length > 0) {
		seen += 1;
		if (seen > WALK_LIMIT || reader.now() > end) return true;
		const el = queue.pop()!;
		if (el === panel) continue;
		// A custom element with no open shadow root may draw a closed one,
		// which cannot be read.
		if (el.localName.includes('-') && !el.shadowRoot) return true;
		const style = view.getComputedStyle(el);
		// Paints nothing. What would show it is a rule in a state, read below.
		if (style.display === 'none') continue;
		addNames(animations, style.animationName);
		if (leavesGroup(style, el, false, reader)) return true;
		// Inside a stacking context of its own, nothing can leave the group, and
		// one around the panel sends the panel to the top layer anyway.
		if (!el.contains(panel) && reader.holds(style, el)) continue;
		for (const pseudo of ['::before', '::after']) {
			const layer = view.getComputedStyle(el, pseudo);
			if (!draws(layer)) continue;
			addNames(animations, layer.animationName);
			if (leavesGroup(layer, el, true, reader)) return true;
		}
		queue.push(...childrenOf(el, scopes));
	}
	return stateRulesReach(content, panel, scopes, animations, reader);
}

function childrenOf(el: Element, scopes: ShadowRoot[]): Element[] {
	const shadow = el.shadowRoot;
	if (shadow) scopes.push(shadow);
	return [...Array.from(el.children), ...Array.from(shadow?.children ?? [])];
}

function draws(style: CSSStyleDeclaration): boolean {
	return !!style.content && style.content !== 'none' && style.content !== 'normal';
}

function addNames(names: Set<string>, value: string | undefined): void {
	for (const name of (value ?? '').split(',')) {
		const trimmed = name.trim();
		if (trimmed && trimmed !== 'none') names.add(trimmed);
	}
}

/**
 * The element whose box lays out the element's own box: its parent, or past a
 * parent with display: contents, such as a slot, the next one up that has a
 * box. A pseudo-element's box sits in its own element's box.
 */
export function layoutParent(el: Element, pseudo: boolean, reader: CardReader): Element | null {
	let parent: Element | null = pseudo ? el : reader.parentOf(el);
	while (parent && reader.view.getComputedStyle(parent).display === 'contents') parent = reader.parentOf(parent);
	return parent;
}

/** Whether an element or pseudo-element stacks or blends with the nearest group around it. */
export function leavesGroup(style: CSSStyleDeclaration, el: Element, pseudo: boolean, reader: CardReader): boolean {
	// An element with display: contents has no box, so neither applies to it.
	if (!pseudo && style.display === 'contents') return false;
	const blend = style.mixBlendMode;
	if (blend && blend !== 'normal') return true;
	const z = style.zIndex;
	if (!z || z === 'auto' || Number.parseFloat(z) === 0) return false;
	if (style.position && style.position !== 'static') return true;
	// A flex or grid item with a z-index stacks without being positioned. With
	// no box to lay it out in, it is counted.
	const parent = layoutParent(el, pseudo, reader);
	if (!parent) return true;
	return /flex|grid/.test(reader.view.getComputedStyle(parent).display);
}

/** Pseudo-classes that hold whatever state the page is in: the walk already read their result. */
const STRUCTURAL = new Set([
	'root',
	'first-child',
	'last-child',
	'only-child',
	'nth-child',
	'nth-last-child',
	'first-of-type',
	'last-of-type',
	'only-of-type',
	'nth-of-type',
	'nth-last-of-type',
	'empty',
	'not',
	'is',
	'where',
	'has',
	'lang',
	'dir',
	'scope',
	'host',
	'host-context',
	'defined'
]);

/** Structural pseudo-classes whose argument is a selector, which may hold a state. */
const SELECTOR_ARGUMENTS = new Set(['not', 'is', 'where', 'has', 'host', 'host-context']);

/** Pseudo-elements written with one colon. */
const LEGACY_PSEUDO_ELEMENTS = new Set(['before', 'after', 'first-line', 'first-letter']);

/** A selector with every state taken out, and whether it styles a pseudo-element. */
export interface PlainSelector {
	selector: string;
	pseudo: boolean;
}

/**
 * The selector with each pseudo-class that depends on a state (:hover,
 * :focus, :checked and any other not in STRUCTURAL) matching whatever the
 * state, and its pseudo-elements dropped. A :not() with a state inside is
 * dropped whole, since it could exclude nothing in some state. The result
 * matches at least everything the rule could reach in any state. Null where
 * nothing is left to match with. stateful says whether there was a state.
 */
export function plainSelector(selector: string): (PlainSelector & { stateful: boolean }) | null {
	let out = '';
	let stateful = false;
	let pseudo = false;
	let i = 0;
	while (i < selector.length) {
		const c = selector[i]!;
		if (c === '\\') {
			out += selector.slice(i, i + 2);
			i += 2;
			continue;
		}
		if (c === '"' || c === "'") {
			const close = selector.indexOf(c, i + 1);
			const stop = close === -1 ? selector.length : close + 1;
			out += selector.slice(i, stop);
			i = stop;
			continue;
		}
		if (c !== ':') {
			out += c;
			i += 1;
			continue;
		}
		const element = selector[i + 1] === ':';
		const start = element ? i + 2 : i + 1;
		const name = /^[a-zA-Z-]*/.exec(selector.slice(start))![0];
		const lower = name.toLowerCase();
		const end = skipArguments(selector, start + name.length);
		if (element || LEGACY_PSEUDO_ELEMENTS.has(lower)) {
			pseudo = true;
		} else if (!STRUCTURAL.has(lower)) {
			stateful = true;
			out += ':is(*)';
		} else if (SELECTOR_ARGUMENTS.has(lower) && end > start + name.length) {
			const inner = plainSelector(selector.slice(start + name.length + 1, end - 1));
			if (!inner || inner.stateful) {
				stateful = true;
				// Without its argument's state, a negation could exclude nothing.
				out += lower === 'not' ? ':is(*)' : `:${name}(${inner?.selector ?? '*'})`;
			} else {
				out += selector.slice(i, end);
			}
		} else {
			out += selector.slice(i, end);
		}
		i = end;
	}
	const trimmed = out.trim();
	if (!trimmed) return null;
	return { selector: trimmed, pseudo, stateful };
}

/** The selectors of a list, split at its top level commas. */
export function splitList(selectors: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let quote = '';
	let start = 0;
	for (let i = 0; i < selectors.length; i++) {
		const c = selectors[i]!;
		if (c === '\\') i += 1;
		else if (quote) {
			if (c === quote) quote = '';
		} else if (c === '"' || c === "'") quote = c;
		else if (c === '(') depth += 1;
		else if (c === ')') depth -= 1;
		else if (c === ',' && depth === 0) {
			parts.push(selectors.slice(start, i).trim());
			start = i + 1;
		}
	}
	parts.push(selectors.slice(start).trim());
	return parts.filter(Boolean);
}

function skipArguments(selector: string, at: number): number {
	if (selector[at] !== '(') return at;
	let depth = 0;
	for (let i = at; i < selector.length; i++) {
		if (selector[i] === '(') depth += 1;
		else if (selector[i] === ')') {
			depth -= 1;
			if (depth === 0) return i + 1;
		}
	}
	return selector.length;
}

/** CSS-wide keywords and var(), whose computed value a rule cannot tell. */
function unknown(value: string): boolean {
	return /var\(|^(inherit|initial|unset|revert|revert-layer)$/.test(value);
}

/**
 * Properties a stacking context holds through, with the value that turns
 * each off: a rule in a state that sets that value frees what it held.
 */
const HOLDING: Record<string, string> = {
	isolation: 'auto',
	opacity: '1',
	'will-change': 'auto',
	contain: 'none',
	'container-type': 'normal',
	'content-visibility': 'visible',
	transform: 'none',
	translate: 'none',
	rotate: 'none',
	scale: 'none',
	perspective: 'none',
	filter: 'none',
	'backdrop-filter': 'none',
	'-webkit-backdrop-filter': 'none',
	'clip-path': 'none',
	mask: 'none',
	'mask-image': 'none',
	'-webkit-mask-image': 'none'
};

/**
 * Whether a rule's declarations could take something out of the group it
 * paints in: a z-index other than 0, a blend mode, a box or position for
 * something hidden or static, a pseudo-element's content, or an animation of
 * one of those (riskyKeyframes).
 */
export function leavingStyle(style: CSSStyleDeclaration, riskyKeyframes: ReadonlySet<string> = new Set()): boolean {
	const get = (property: string) => style.getPropertyValue(property).trim();
	const z = get('z-index');
	if (z && (unknown(z) || (z !== 'auto' && Number.parseFloat(z) !== 0))) return true;
	const blend = get('mix-blend-mode');
	if (blend && blend !== 'normal') return true;
	const display = get('display');
	if (display && display !== 'none') return true;
	const position = get('position');
	if (position && position !== 'static') return true;
	const content = get('content');
	if (content && content !== 'none' && content !== 'normal') return true;
	for (const property of ['animation', 'animation-name']) {
		const value = get(property);
		if (value && (unknown(value) || value.split(/[\s,]+/).some((word) => riskyKeyframes.has(word)))) return true;
	}
	return false;
}

/** The properties a rule sets that could turn a stacking context off: to their off value, or to one it cannot tell. */
export function freedProperties(style: CSSStyleDeclaration): string[] {
	return Object.keys(HOLDING).filter((property) => {
		const value = style.getPropertyValue(property).trim();
		if (!value) return false;
		if (unknown(value)) return true;
		return property === 'opacity' ? Number.parseFloat(value) >= 1 : value === HOLDING[property];
	});
}

/** Whether a rule's declarations could make something in the card need the group (leavingStyle or freedProperties). */
export function riskyStyle(style: CSSStyleDeclaration, riskyKeyframes: ReadonlySet<string> = new Set()): boolean {
	return leavingStyle(style, riskyKeyframes) || freedProperties(style).length > 0;
}

/** The computed style with the given properties turned off, as a rule in a state could leave it. */
export function freed(style: CSSStyleDeclaration, properties: readonly string[]): CSSStyleDeclaration {
	const off = new Set(properties);
	const kebab = (key: string) => key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`).replace(/^webkit-/, '-webkit-');
	return new Proxy(style, {
		get(target, key) {
			if (key === 'getPropertyValue') {
				return (property: string) => (off.has(property) ? HOLDING[property]! : target.getPropertyValue(property));
			}
			if (typeof key === 'string' && off.has(kebab(key))) return HOLDING[kebab(key)];
			const value: unknown = Reflect.get(target, key, target);
			return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
		}
	});
}

type RuleList = ArrayLike<CSSRule>;

/** The rules of a sheet, or null where they cannot be read, such as a stylesheet from another origin. */
function rulesOf(sheet: CSSStyleSheet | null | undefined): RuleList | null {
	if (!sheet) return null;
	try {
		return sheet.cssRules;
	} catch {
		return null;
	}
}

/** The sheets that style a tree. A tree whose own sheets cannot be listed gives a null, which counts as unreadable. */
function sheetsOf(scope: Document | ShadowRoot): (CSSStyleSheet | null)[] {
	const adopted = (scope as { adoptedStyleSheets?: CSSStyleSheet[] }).adoptedStyleSheets ?? [];
	const own = (scope as { styleSheets?: StyleSheetList }).styleSheets;
	return [...(own ? Array.from(own) : [null]), ...adopted];
}

interface StyleRuleLike extends CSSRule {
	selectorText?: string;
	style?: CSSStyleDeclaration;
	cssRules?: RuleList;
	styleSheet?: CSSStyleSheet | null;
	name?: string;
}

/**
 * Adds to names the keyframes in the rules that animate something risky.
 * Returns false where a sheet the rules import cannot be read.
 */
function riskyKeyframesIn(rules: RuleList, names: Set<string>): boolean {
	for (const rule of Array.from(rules) as StyleRuleLike[]) {
		if (rule.type === 7 && rule.name && rule.cssRules) {
			if ((Array.from(rule.cssRules) as StyleRuleLike[]).some((frame) => frame.style && riskyStyle(frame.style))) names.add(rule.name);
		} else if (rule.type === 3) {
			const imported = rulesOf(rule.styleSheet);
			if (!imported || !riskyKeyframesIn(imported, names)) return false;
		} else if (rule.cssRules && !riskyKeyframesIn(rule.cssRules, names)) return false;
	}
	return true;
}

/**
 * Whether a style rule that applies only in a state reaches something in the
 * card that would then need the group, or the keyframes of an animation
 * running there do. A sheet that cannot be read counts.
 */
function stateRulesReach(
	content: Element,
	panel: Element,
	shadows: ShadowRoot[],
	animations: ReadonlySet<string>,
	reader: CardReader
): boolean {
	const doc = content.ownerDocument;
	const scopes: (Document | ShadowRoot)[] = [doc, ...shadows];
	const keyframes = new Set<string>();
	for (const scope of scopes) {
		for (const sheet of sheetsOf(scope)) {
			const rules = rulesOf(sheet);
			if (!rules || !riskyKeyframesIn(rules, keyframes)) return true;
		}
	}
	for (const name of animations) if (keyframes.has(name)) return true;
	for (const scope of scopes) {
		for (const sheet of sheetsOf(scope)) {
			if (rulesReach(rulesOf(sheet)!, scope)) return true;
		}
	}
	return false;

	function rulesReach(rules: RuleList, scope: Document | ShadowRoot): boolean {
		for (const rule of Array.from(rules) as StyleRuleLike[]) {
			if (rule.type === 3) {
				if (rulesReach(rulesOf(rule.styleSheet)!, scope)) return true;
				continue;
			}
			if (rule.type !== 1 || rule.selectorText === undefined) {
				if (rule.cssRules && rule.type !== 7 && rulesReach(rule.cssRules, scope)) return true;
				continue;
			}
			// A nested rule's selector is relative to this one's: not read, so counted.
			if (rule.cssRules && (Array.from(rule.cssRules) as StyleRuleLike[]).some((inner) => inner.style && riskyStyle(inner.style, keyframes))) return true;
			if (rule.style && riskyStyle(rule.style, keyframes) && selectorReaches(rule.selectorText, rule.style, scope)) return true;
		}
		return false;
	}

	function selectorReaches(selectors: string, style: CSSStyleDeclaration, scope: Document | ShadowRoot): boolean {
		const leaves = leavingStyle(style, keyframes);
		const frees = freedProperties(style);
		return splitList(selectors).some((selector) => oneReaches(selector, leaves, frees, scope));
	}

	function oneReaches(selector: string, leaves: boolean, frees: string[], scope: Document | ShadowRoot): boolean {
		const plain = plainSelector(selector);
		if (!plain) return true;
		if (!plain.stateful) return false;
		let matches: Element[];
		try {
			matches = Array.from(scope.querySelectorAll(plain.selector));
		} catch {
			return true;
		}
		return matches.some((match) => {
			if ((scope === doc && !content.contains(match)) || panel.contains(match)) return false;
			// Out of its group, unless a stacking context around it holds it.
			if (leaves && !heldWithin(match, plain.pseudo, frees)) return true;
			// A stacking context turned off frees what it held, unless it still
			// is one for another reason, or one around it holds that.
			if (frees.length === 0 || plain.pseudo) return false;
			const style = freed(reader.view.getComputedStyle(match), frees);
			return !reader.holds(style, match) && !heldWithin(match, false, []);
		});
	}

	/**
	 * Whether a stacking context in the card around the element keeps it to
	 * itself: from its parent up, or from the element itself for a
	 * pseudo-element, with the properties the rule turns off taken off it.
	 */
	function heldWithin(match: Element, pseudo: boolean, frees: string[]): boolean {
		for (let el: Element | null = pseudo ? match : reader.parentOf(match); el && el !== content; el = reader.parentOf(el)) {
			const style = reader.view.getComputedStyle(el);
			if (reader.holds(el === match ? freed(style, frees) : style, el)) return true;
		}
		return false;
	}
}
