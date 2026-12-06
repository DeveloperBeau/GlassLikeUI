import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import manifest from '../../package.json';
import { inexactVersions, isExactVersion } from '../helpers/exactVersions';

const FUZZ_SEED = 20261206;

describe('package.json pins', () => {
	// The dev tree is pinned so every install, local or CI, runs the same tools. .npmrc sets
	// save-exact so npm writes pins. This test is the guard, because Vite will not load a dotfile.
	it('pins every devDependency to an exact version', () => {
		expect(inexactVersions(manifest.devDependencies)).toEqual([]);
	});

	it('pins every runtime dependency and override to an exact version', () => {
		const record = manifest as Record<string, unknown>;
		expect(inexactVersions((record.dependencies ?? {}) as Record<string, unknown>)).toEqual([]);
		expect(inexactVersions((record.overrides ?? {}) as Record<string, unknown>)).toEqual([]);
	});

	// A peer pinned to one version would force every consumer onto that exact Svelte.
	// The pattern also blocks a range across majors, such as `^5.32.0 || ^6.0.0`, on purpose:
	// the library is tested on Svelte 5 only, so supporting a new major is a deliberate edit here.
	it('keeps the svelte peer dependency a caret range', () => {
		expect(manifest.peerDependencies.svelte).toMatch(/^\^5\.\d+\.\d+$/);
	});
});

describe('isExactVersion', () => {
	it('accepts a plain, prerelease or build version', () => {
		expect(isExactVersion('5.60.2')).toBe(true);
		expect(isExactVersion('3.0.0-next.8')).toBe(true);
		expect(isExactVersion('1.2.3+build.7')).toBe(true);
	});

	it('rejects ranges, tags and partial versions', () => {
		for (const spec of ['^5.0.0', '~5.0.0', '>=5.0.0', '5.x', '5', '5.0', '*', 'latest', '', ' 5.0.0', '5.0.0 ', '5.0.0 || 6.0.0']) {
			expect(isExactVersion(spec), spec).toBe(false);
		}
	});
});

describe('inexactVersions', () => {
	it('names each spec that is not exact, nested overrides included', () => {
		expect(
			inexactVersions({ a: '1.0.0', b: '^1.0.0', c: { d: '~2.0.0', e: '2.0.0', f: { g: '*' } } })
		).toEqual(['b@^1.0.0', 'c > d@~2.0.0', 'c > f > g@*']);
	});

	it('returns nothing for an empty map', () => {
		expect(inexactVersions({})).toEqual([]);
	});

	it('reports a spec that is not a string or a map instead of skipping it', () => {
		expect(inexactVersions({ a: 5, b: null, c: true })).toEqual(['a@5', 'b@null', 'c@true']);
	});
});

describe(`exact version fuzz (fast-check seed ${FUZZ_SEED})`, () => {
	const version = fc
		.tuple(fc.nat(999), fc.nat(999), fc.nat(999))
		.map(([major, minor, patch]) => `${major}.${minor}.${patch}`);

	it('never rejects a full version', () => {
		fc.assert(
			fc.property(version, (spec) => isExactVersion(spec)),
			{ seed: FUZZ_SEED }
		);
	});

	it('never accepts a version behind a range operator', () => {
		fc.assert(
			fc.property(fc.constantFrom('^', '~', '>', '>=', '<', '<=', '='), version, (operator, spec) => !isExactVersion(`${operator}${spec}`)),
			{ seed: FUZZ_SEED }
		);
	});
});
