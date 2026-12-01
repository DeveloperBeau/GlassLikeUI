/**
 * A small CSS cascade for the design tokens. jsdom resolves neither media
 * queries nor specificity across rules, so the tests read the stylesheet text
 * and work out which custom property declaration wins for a given page.
 */

export interface CssRule {
	/** The enclosing at-rule prelude, such as `@media (max-width: 768px)`, or null. */
	at: string | null;
	selector: string;
	declarations: Record<string, string>;
}

/** Splits a stylesheet into style rules, remembering which at-rule each sits in. */
export function parseRules(css: string): CssRule[] {
	const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
	const rules: CssRule[] = [];
	let index = 0;
	function block(at: string | null) {
		for (;;) {
			const open = text.indexOf('{', index);
			const close = text.indexOf('}', index);
			if (open === -1 || (close !== -1 && close < open)) {
				index = close === -1 ? text.length : close + 1;
				return;
			}
			const prelude = text.slice(index, open).trim();
			index = open + 1;
			if (prelude.startsWith('@')) {
				block(prelude);
				continue;
			}
			const end = text.indexOf('}', index);
			const body = text.slice(index, end);
			index = end + 1;
			const declarations: Record<string, string> = {};
			for (const part of body.split(';')) {
				const colon = part.indexOf(':');
				if (colon > 0) declarations[part.slice(0, colon).trim()] = part.slice(colon + 1).trim();
			}
			for (const selector of prelude.split(',')) rules.push({ at, selector: selector.trim(), declarations });
		}
	}
	block(null);
	return rules;
}

/** What the page looks like to the stylesheet. */
export interface PageState {
	attributes: Record<string, string>;
	/** Media features that are on. Everything not listed is off. */
	features: { reducedTransparency?: boolean; narrow?: boolean; moreContrast?: boolean };
}

function mediaApplies(at: string | null, features: PageState['features']): boolean {
	if (!at) return true;
	if (!at.startsWith('@media')) return false;
	return at
		.slice('@media'.length)
		.split(/\band\b/)
		.every((part) => {
			const condition = part.trim();
			if (condition === '(prefers-reduced-transparency: reduce)') return !!features.reducedTransparency;
			if (condition === '(max-width: 768px)') return !!features.narrow;
			if (condition === '(prefers-contrast: more)') return !!features.moreContrast;
			return false;
		});
}

/** The attribute selectors of a `:root` selector, or null when it is not about the root. */
function rootAttributes(selector: string): [string, string][] | null {
	if (!selector.startsWith(':root')) return null;
	const rest = selector.replace(/^(:root)+/, '');
	const found = [...rest.matchAll(/\[([\w-]+)='([^']*)'\]/g)].map((m) => [m[1]!, m[2]!] as [string, string]);
	const leftover = rest.replace(/\[([\w-]+)='([^']*)'\]/g, '');
	return leftover === '' ? found : null;
}

/** The final value of a custom property on the root, by specificity and then source order. */
export function resolveToken(css: string, property: string, page: PageState): string | undefined {
	let winner: { value: string; specificity: number; order: number } | undefined;
	parseRules(css).forEach((rule, order) => {
		const value = rule.declarations[property];
		if (value === undefined || !mediaApplies(rule.at, page.features)) return;
		const wanted = rootAttributes(rule.selector);
		if (!wanted || wanted.some(([name, expected]) => page.attributes[name] !== expected)) return;
		// Each :root counts as one class-level part, and so does each attribute.
		const specificity = /^(:root)+/.exec(rule.selector)![0].length / ':root'.length + wanted.length;
		if (!winner || specificity > winner.specificity || (specificity === winner.specificity && order > winner.order)) {
			winner = { value, specificity, order };
		}
	});
	return winner?.value;
}

/** The alpha channel of an rgba() colour. */
export function alphaOf(color: string): number {
	const match = /^rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)$/.exec(color);
	if (!match) throw new Error(`not an rgba colour: ${color}`);
	return Number(match[1]);
}
