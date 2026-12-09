/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import glassFixture from '../browser/glass115/Glass.svelte?raw';
import lensFixture from '../browser/glass115/lens.css?raw';

/**
 * __tests__/browser/glass115 holds the 1.15.0 Glass.svelte and lens.css, the
 * baseline glassInPlace.browser.ts compares the glass pixels against. Only
 * the Glass import paths differ from the tag. Skipped where the checkout has
 * no v1.15.0 tag.
 */

type Exec = (command: string, args: string[], options: { encoding: 'utf8'; stdio: string[] }) => string;
// Node's child_process, typed here: the test tsconfig has no Node types.
const { execFileSync } = (await import(/* @vite-ignore */ `node:${'child_process'}`)) as { execFileSync: Exec };

/** The file at the v1.15.0 tag, run from the package root, or null without the tag. */
function atTag(file: string): string | null {
	try {
		return execFileSync('git', ['show', `v1.15.0:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
	} catch {
		return null;
	}
}

const glass = atTag('src/lib/components/glass/Glass.svelte');
const lens = atTag('src/lib/styles/lens.css');

describe.runIf(glass !== null && lens !== null)('the 1.15.0 glass baseline', () => {
	it('is the tagged Glass.svelte, with only its import paths moved to $lib', () => {
		const fixture = glassFixture;
		const expected = glass!.replace(/'\.\.\/\.\.\/(constants|actions)/g, "'$lib/$1");
		expect(fixture).toBe(expected);
	});

	it('is the tagged lens.css, unchanged', () => {
		expect(lensFixture).toBe(lens);
	});
});
