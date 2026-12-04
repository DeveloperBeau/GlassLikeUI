/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import strykerConfig from '../../stryker.config.json';
import mutationConfigSource from '../../vitest.mutation.config.ts?raw';
import { matchGlobs } from '../helpers/globMatch';

// Keys only: the globs are never loaded, they list the real tree on every run. Exhaustive, so
// dotfiles and dot-folders are listed too.
const tree = Object.keys(
	import.meta.glob(
		['/src/lib/**/*', '/scripts/**/*', '/__tests__/**/*', '/src/lib/**/.*', '/scripts/**/.*', '/__tests__/**/.*'],
		{ exhaustive: true }
	)
).map((path) => path.replace(/^\//, ''));

const RAW_TESTS: Record<string, string> = import.meta.glob('/__tests__/**/*.test.ts', {
	query: '?raw',
	import: 'default',
	eager: true
});

/** The quoted strings in one array property of the mutation config, such as `include`. */
function configList(name: string): string[] {
	const list = new RegExp(`\\b${name}:\\s*\\[([^\\]]*)\\]`).exec(mutationConfigSource)?.[1] ?? '';
	return [...list.matchAll(/'([^']+)'/g)].map((match) => match[1] as string);
}

const mutatePatterns: string[] = strykerConfig.mutate;
const includePatterns = configList('include');
const excludePatterns = configList('exclude');

function mutated(paths: readonly string[]): string[] {
	return matchGlobs(mutatePatterns, paths);
}

// What Vitest runs under mutation: matched by include and by no exclude.
function runUnderMutation(paths: readonly string[]): string[] {
	const excluded = new Set(matchGlobs(excludePatterns, paths));
	return matchGlobs(includePatterns, paths).filter((path) => !excluded.has(path));
}

// The specifiers a test imports. Strings and comments that only mention a file do not count.
function importsOf(contents: string): string[] {
	const pattern = /(?:^|;)\s*(?:import|export)\b[^'"]*?(?:\bfrom\s*)?['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]/gm;
	return [...contents.matchAll(pattern)].map((match) => (match[1] ?? match[2]) as string);
}

// A test that needs the Svelte compiler: it imports a component, the Svelte testing library,
// or a barrel that reaches the components.
function needsSvelte(contents: string): boolean {
	return importsOf(contents).some(
		(specifier) =>
			specifier.endsWith('.svelte') ||
			specifier === '@testing-library/svelte' ||
			specifier === '$lib' ||
			/(?:^|\/)src\/lib(?:\/components(?:\/[^/]+)?)?$/.test(specifier) ||
			/^\$lib\/components(?:\/[^/]+)?$/.test(specifier)
	);
}

describe('gate globs on the real tree', () => {
	it('lists the real tree', () => {
		expect(tree).toContain('src/lib/actions/sheetLogic.ts');
		expect(tree).toContain('scripts/architecture/findLayerViolations.ts');
		expect(tree).toContain('__tests__/actions/sheetLogic.test.ts');
		expect(includePatterns.length).toBeGreaterThan(0);
		expect(excludePatterns.length).toBeGreaterThan(0);
	});

	it('mutates every TypeScript file in the package and in scripts but the test setup', () => {
		const modules = tree.filter(
			(path) => /^(?:src\/lib|scripts)\/.*\.ts$/.test(path) && path !== 'src/lib/test-setup.ts'
		);
		expect(modules.length).toBeGreaterThan(30);
		expect(mutated(tree).sort()).toEqual(modules.sort());
	});

	it('does not mutate the test setup, components or tests', () => {
		expect(tree).toContain('src/lib/test-setup.ts');
		expect(mutated(tree).filter((path) => !path.endsWith('.ts'))).toEqual([]);
		expect(mutated(['src/lib/test-setup.ts'])).toEqual([]);
		expect(mutated(tree).filter((path) => path.startsWith('__tests__/'))).toEqual([]);
	});

	// Component tests cover .svelte files, which Stryker cannot mutate, so that folder stays out
	// as a whole. Outside it, a test is left out only when it needs the Svelte compiler.
	it('runs every test under mutation unless it is a component test or needs Svelte', () => {
		const tests = Object.keys(RAW_TESTS).map((path) => path.replace(/^\//, ''));
		expect(tests.length).toBeGreaterThan(50);
		const expected = tests.filter(
			(path) =>
				!path.startsWith('__tests__/components/') && !needsSvelte(RAW_TESTS[`/${path}`] as string)
		);
		expect(expected.length).toBeGreaterThan(20);
		expect(runUnderMutation(tests).sort()).toEqual(expected.sort());
	});

	it('runs a test from every test folder that has a node-only test', () => {
		const ran = runUnderMutation(tree);
		for (const folder of ['actions', 'constants', 'icons', 'architecture']) {
			expect(ran.some((path) => path.startsWith(`__tests__/${folder}/`))).toBe(true);
		}
		expect(ran.some((path) => path.startsWith('__tests__/components/'))).toBe(false);
	});
});

describe('gate globs on files that do not exist yet', () => {
	it('mutates a new module in any folder, at any depth', () => {
		const fixture = [
			'src/lib/stores/theme.ts',
			'src/lib/actions/gestures/pinch.ts',
			'src/lib/components/forms/fieldLogic.ts',
			'scripts/release/notes.ts'
		];
		expect(mutated(fixture)).toEqual(fixture);
	});

	it('runs a test in a new folder under mutation', () => {
		expect(runUnderMutation(['__tests__/stores/theme.test.ts'])).toEqual(['__tests__/stores/theme.test.ts']);
	});

	it('keeps a new component test out of the mutation run', () => {
		expect(runUnderMutation(['__tests__/components/Field.test.ts'])).toEqual([]);
	});
});

describe('needsSvelte', () => {
	it.each([
		"import Glass from '../../src/lib/components/glass/Glass.svelte';",
		"import { render } from '@testing-library/svelte';",
		"import * as lib from '../src/lib';",
		"import { Glass } from '$lib';",
		"import { Glass } from '$lib/components';",
		"import { Glass } from '$lib/components/glass';",
		"import { Glass } from '../../src/lib/components/glass';",
		"const lib = await import('../src/lib');"
	])('flags %s', (source) => {
		expect(needsSvelte(source)).toBe(true);
	});

	it.each([
		"import { dragSnap } from '../../src/lib/actions/dragSnap';",
		"import { ICONS } from '$lib/icons';",
		"import css from '../../src/lib/styles/glasslikeui.css?raw';",
		"const path = 'src/lib/components/glass/Glass.svelte';",
		"expect(paths).toContain('Glass.svelte');"
	])('does not flag %s', (source) => {
		expect(needsSvelte(source)).toBe(false);
	});
});
