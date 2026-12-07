/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';

/**
 * Tests and wrappers import each component from its own file, not from a
 * barrel that reaches the components: `src/lib/index.ts`, the components
 * folder or one of its groups. Such an import loads every component it
 * reaches, and with them every component stylesheet,
 * into jsdom. Each getComputedStyle call and role query then matches all of
 * those rules, which made the jsdom tests several times slower and let them
 * run out of time on a busy machine. Importing only what a test uses keeps the
 * document to the stylesheets that test needs.
 *
 * The barrel itself is covered by the tests that are about it.
 */
const ABOUT_THE_BARREL = new Set([
	'__tests__/smoke.test.ts',
	'__tests__/publicSurface.test.ts',
	'__tests__/agentSkill.test.ts'
]);

const tree = new Set(
	Object.keys(import.meta.glob(['/src/lib/**/*'], { exhaustive: true })).map((path) => path.replace(/^\//, ''))
);

const SOURCES: Record<string, string> = import.meta.glob(['/__tests__/**/*.test.ts', '/__tests__/wrappers/*.svelte'], {
	query: '?raw',
	import: 'default',
	eager: true
});

// The specifiers a file imports. Strings and comments that only mention a file do not count.
function importsOf(contents: string): string[] {
	const pattern = /(?:^|;)\s*(?:import|export)\b[^'"]*?(?:\bfrom\s*)?['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]/gm;
	return [...contents.matchAll(pattern)].map((match) => (match[1] ?? match[2]) as string);
}

/** A repository path from a folder and a relative path, with `.` and `..` resolved. */
function join(folder: string, relative: string): string {
	const parts: string[] = [];
	for (const part of `${folder}/${relative}`.split('/')) {
		if (part === '..') parts.pop();
		else if (part && part !== '.') parts.push(part);
	}
	return parts.join('/');
}

/** Where a specifier points inside the repository, or null for a package. */
function target(file: string, specifier: string): string | null {
	const bare = specifier.replace(/\?.*$/, '');
	if (bare === '$lib' || bare === '$lib/liquidglass') return 'src/lib';
	if (bare.startsWith('$lib/')) return join('src/lib', bare.slice('$lib/'.length));
	if (bare.startsWith('.')) return join(file.slice(0, file.lastIndexOf('/')), bare);
	return null;
}

/**
 * Whether a specifier names a barrel that reaches the components: src/lib, the
 * components folder or a group in it, or the index file of one. The barrels of
 * actions, constants and icons load no component, so they do not count.
 */
function isBarrel(file: string, specifier: string): boolean {
	const path = target(file, specifier)?.replace(/\.ts$/, '').replace(/\/index$/, '');
	if (!path || !/^src\/lib(?:\/components(?:\/[^/]+)?)?$/.test(path)) return false;
	return tree.has(`${path}/index.ts`);
}

const files = Object.entries(SOURCES).map(([path, contents]) => [path.replace(/^\//, ''), contents] as const);

describe('test imports', () => {
	it('reads the tests and the wrappers', () => {
		expect(files.filter(([path]) => path.startsWith('__tests__/wrappers/')).length).toBeGreaterThan(40);
		expect(files.filter(([path]) => path.startsWith('__tests__/components/')).length).toBeGreaterThan(50);
	});

	it('tells a barrel from a module', () => {
		const test = '__tests__/components/Example.test.ts';
		const wrapper = '__tests__/wrappers/ExampleWrapper.svelte';
		for (const [file, specifier] of [
			[test, '../../src/lib'],
			[test, '../../src/lib/index'],
			[test, '../../src/lib/index.ts'],
			[test, '../../src/lib/components'],
			[test, '../../src/lib/components/interactive'],
			[test, '../../src/lib/components/index'],
			[wrapper, '$lib'],
			[wrapper, '$lib/liquidglass'],
			[wrapper, '$lib/components/glass']
		] as const) {
			expect(isBarrel(file, specifier), specifier).toBe(true);
		}
		for (const [file, specifier] of [
			[test, '../../src/lib/components/interactive/Toggle.svelte'],
			[test, '../../src/lib/actions/swipeActions'],
			[test, '../../src/lib/actions/swipeActions.ts'],
			[test, '../../src/lib/components/interactive/Toggle.svelte?raw'],
			[wrapper, '$lib/components/interactive/Segment'],
			[wrapper, 'svelte'],
			[test, '../helpers/fuzzBudget'],
			[test, '../../src/lib/actions'],
			[wrapper, '$lib/icons'],
			[wrapper, '$lib/constants']
		] as const) {
			expect(isBarrel(file, specifier), specifier).toBe(false);
		}
	});

	it('imports no barrel outside the tests about the barrel', () => {
		const offenders = files.flatMap(([path, contents]) =>
			ABOUT_THE_BARREL.has(path)
				? []
				: importsOf(contents)
						.filter((specifier) => isBarrel(path, specifier))
						.map((specifier) => `${path} imports ${specifier}`)
		);
		expect(offenders).toEqual([]);
	});
});
