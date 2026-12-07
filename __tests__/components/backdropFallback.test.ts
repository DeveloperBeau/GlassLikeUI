/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';

/**
 * The opaque fallback for engines without backdrop-filter. Safari 16.2 to
 * 17.x support only -webkit-backdrop-filter, so an @supports test that asks
 * for the unprefixed property alone treats them as having no blur and makes
 * every glass surface nearly opaque. jsdom evaluates no @supports, so the
 * conditions are read from the source and worked out per engine here.
 */

const sources = import.meta.glob<string>(['../../src/lib/**/*.css', '../../src/lib/**/*.svelte'], {
	query: '?raw',
	import: 'default',
	eager: true
});

/** Every @supports prelude in a stylesheet or component source, comments removed. */
function supportsConditions(text: string): string[] {
	const css = text.replace(/\/\*[\s\S]*?\*\//g, '');
	return [...css.matchAll(/@supports\s+([^{]+)\{/g)].map((m) => m[1]!.trim());
}

interface Engine {
	unprefixed: boolean;
	prefixed: boolean;
}

/**
 * Works out a condition that tests only backdrop-filter, prefixed or not, for
 * an engine. Throws on any other feature, so a new form is looked at.
 */
function evaluate(condition: string, engine: Engine): boolean {
	const expression = condition
		.replace(/\(\s*-webkit-backdrop-filter\s*:\s*[^()]*(\([^()]*\))?[^()]*\)/g, String(engine.prefixed))
		.replace(/\(\s*backdrop-filter\s*:\s*[^()]*(\([^()]*\))?[^()]*\)/g, String(engine.unprefixed))
		.replace(/\bnot\b/g, '!')
		.replace(/\band\b/g, '&&')
		.replace(/\bor\b/g, '||');
	if (!/^[\s()!&|truefals]*$/.test(expression)) throw new Error(`unexpected @supports condition: ${condition}`);
	return Function(`return (${expression});`)() as boolean;
}

const backdropConditions = Object.entries(sources).flatMap(([file, text]) =>
	supportsConditions(text)
		.filter((condition) => /backdrop-filter/.test(condition))
		.map((condition) => [file.replace(/^.*src\/lib\//, ''), condition] as const)
);

describe('@supports on backdrop-filter', () => {
	it('the opaque fallback is there to check', () => {
		expect(backdropConditions.map(([file]) => file)).toContain('styles/glasslikeui.css');
	});

	it.each(backdropConditions)('%s: %s asks for the prefixed property too', (_file, condition) => {
		expect(condition).toMatch(/\(\s*-webkit-backdrop-filter\s*:/);
		expect(condition).toMatch(/\(\s*backdrop-filter\s*:/);
	});

	it.each(backdropConditions)('%s: %s applies the fallback only to an engine with neither', (_file, condition) => {
		// A `not` condition is the fallback: true only with no blur at all.
		const fallback = /^not\b/.test(condition);
		const engines: [Engine, boolean][] = [
			[{ unprefixed: true, prefixed: true }, false],
			[{ unprefixed: true, prefixed: false }, false],
			// Safari 16.2 to 17.x.
			[{ unprefixed: false, prefixed: true }, false],
			[{ unprefixed: false, prefixed: false }, true]
		];
		for (const [engine, noBlur] of engines) {
			expect(evaluate(condition, engine), JSON.stringify(engine)).toBe(fallback ? noBlur : !noBlur);
		}
	});

	it('the evaluator reads a bare unprefixed test as Safari 17 sees it', () => {
		expect(evaluate('not (backdrop-filter: blur(1px))', { unprefixed: false, prefixed: true })).toBe(true);
		expect(() => evaluate('(display: grid)', { unprefixed: true, prefixed: true })).toThrow();
	});
});
