import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { findLayerViolations } from '../../scripts/architecture/findLayerViolations';
import type { SourceFile } from '../../scripts/architecture/SourceFile';

const FUZZ_SEED = 20261203;

function file(path: string, contents = ''): SourceFile {
	return { path, contents };
}

// One real file per ring, innermost first. Every pair is checked in both directions below.
const RING_FILES = [
	{ ring: 'tokens', path: 'src/lib/constants/sizes.ts' },
	{ ring: 'behaviour', path: 'src/lib/actions/dragSnap.ts' },
	{ ring: 'primitives', path: 'src/lib/components/glass/Glass.svelte' },
	{ ring: 'controls', path: 'src/lib/components/interactive/Button.svelte' },
	{ ring: 'surface', path: 'src/lib/index.ts' },
	{ ring: 'test-support', path: 'src/lib/test-setup.ts' }
] as const;

describe('findLayerViolations', () => {
	describe('empty scan', () => {
		it('reports a scan with no files', () => {
			expect(findLayerViolations([])).toEqual([{ kind: 'empty-scan' }]);
		});

		it('reports a scan of only test files as test files, not as empty', () => {
			expect(findLayerViolations([file('src/lib/actions/a.test.ts')])).toEqual([
				{ kind: 'test-file', file: 'src/lib/actions/a.test.ts' }
			]);
		});

		it('passes a scan with one library file', () => {
			expect(findLayerViolations([file('src/lib/index.ts')])).toEqual([]);
		});
	});

	describe('rings', () => {
		it.each([
			'src/lib/constants/sizes.ts',
			'src/lib/icons/index.ts',
			'src/lib/styles/glasslikeui.css',
			'src/lib/actions/dragSnap.ts',
			'src/lib/components/glass/Glass.svelte',
			'src/lib/components/layout/HStack.svelte',
			'src/lib/components/media/SymbolImage.svelte',
			'src/lib/components/interactive/Button.svelte',
			'src/lib/components/list/List.svelte',
			'src/lib/components/menu/Menu.svelte',
			'src/lib/components/navigation/NavigationBar.svelte',
			'src/lib/components/typography/Text.svelte',
			'src/lib/components/toolbar/Toolbar.svelte',
			'src/lib/components/dialog/Dialog.svelte',
			'src/lib/components/index.ts',
			'src/lib/index.ts',
			'src/lib/test-setup.ts'
		])('places %s in a ring', (path) => {
			expect(findLayerViolations([file(path)])).toEqual([]);
		});

		it.each([
			'src/lib/stores/theme.ts',
			'src/lib/helpers.ts',
			'src/lib/Widget.svelte',
			'src/lib/components/Widget.svelte',
			'src/lib/components/forms/Field.svelte',
			'src/lib/actionsx/a.ts',
			'src/lib/constants.ts',
			'src/lib/components/glass.ts',
			'src/lib/index.tsx',
			'src/lib/index.t',
			'src/lib/components/index.ts.js',
			'src/routes/+page.svelte',
			'scripts/tool.ts'
		])('reports %s as in no ring', (path) => {
			expect(findLayerViolations([file(path, "import x from '../constants/sizes';\n")])).toEqual([
				{ kind: 'unclassified-file', file: path }
			]);
		});

		it('checks the imports of the test setup like any other file', () => {
			expect(
				findLayerViolations([file('src/lib/test-setup.ts', "import 'vitest';\nimport '../../stray';\n")])
			).toEqual([
				{ kind: 'unclassified-import', file: 'src/lib/test-setup.ts', specifier: '../../stray', target: 'stray' }
			]);
		});

		for (const [fromIndex, from] of RING_FILES.entries()) {
			for (const [toIndex, to] of RING_FILES.entries()) {
				const outward = toIndex > fromIndex;
				it(`${outward ? 'reports' : 'allows'} ${from.ring} importing ${to.ring}`, () => {
					const specifier = `$lib/${to.path.slice('src/lib/'.length)}`;
					const violations = findLayerViolations([
						file(from.path, `import x from '${specifier}';\n`),
						file(to.path)
					]);
					expect(violations).toEqual(
						outward
							? [
									{
										kind: 'outward-import',
										file: from.path,
										specifier,
										target: to.path,
										fromRing: from.ring,
										toRing: to.ring
									}
								]
							: []
					);
				});
			}
		}

		it('places a folder import that resolves to no file in the folder ring', () => {
			expect(
				findLayerViolations([file('src/lib/actions/a.ts', "import x from '../constants';\n")])
			).toEqual([]);
			expect(
				findLayerViolations([file('src/lib/constants/a.ts', "import x from '../actions';\n")])
			).toEqual([
				{
					kind: 'outward-import',
					file: 'src/lib/constants/a.ts',
					specifier: '../actions',
					target: 'src/lib/actions',
					fromRing: 'tokens',
					toRing: 'behaviour'
				}
			]);
		});
	});

	describe('files the package must not ship', () => {
		it.each([
			'src/lib/actions/a.test.ts',
			'src/lib/actions/a.spec.ts',
			'src/lib/actions/a.test.svelte.ts',
			'src/lib/actions/a.spec.js',
			'src/lib/__tests__/a.ts',
			'src/lib/components/__tests__/A.svelte',
			'src/lib/stores/a.test.ts',
			'__tests__/a.ts'
		])('reports the test file %s', (path) => {
			expect(findLayerViolations([file(path, "import x from '../../index';\n")])).toEqual([
				{ kind: 'test-file', file: path }
			]);
		});

		it.each([
			'src/lib/actions/latest.ts',
			'src/lib/actions/a.testing.ts',
			'src/lib/actions/contest.spec-like.ts',
			'src/lib/actions/my__tests__/a.ts',
			'src/lib/actions/a.test/b.ts',
			'src/lib/actions/v1.test.data/b.ts'
		])('does not take %s for a test file', (path) => {
			expect(findLayerViolations([file(path)])).toEqual([]);
		});

		it.each([
			'src/lib/actions/a.js',
			'src/lib/actions/a.mjs',
			'src/lib/actions/data.json',
			'src/lib/icons/arrow.svg',
			'src/lib/icons/README.md',
			'src/lib/styles/glass.scss',
			'src/lib/styles/glass.cssx',
			'src/lib/actions/a.tsx',
			'src/lib/actions/a.ts.bak',
			'src/lib/components/glass/A.svelte.orig',
			'src/lib/actions/.DS_Store',
			'src/lib/actions/Makefile',
			'src/lib/actions/__tests__'
		])('reports %s as a kind of file the package is not built from', (path) => {
			expect(findLayerViolations([file(path, "import x from '../index';\n")])).toEqual([
				{ kind: 'unknown-extension', file: path }
			]);
		});

		it('reports a file of an unknown kind in no ring as in no ring', () => {
			expect(findLayerViolations([file('src/lib/data/a.json')])).toEqual([
				{ kind: 'unclassified-file', file: 'src/lib/data/a.json' }
			]);
		});
	});

	describe('imports landing where no ring covers', () => {
		it.each([
			['../stray', 'src/lib/stray'],
			['../../scripts/tool', 'src/scripts/tool'],
			['../../../scripts/tool', 'scripts/tool'],
			['../../../../outside', '../outside'],
			['../../../../../outside', '../../outside'],
			['./a.test', 'src/lib/actions/a.test.ts'],
			['./__tests__/helper', 'src/lib/actions/__tests__/helper.ts'],
			['/src/routes/page', 'src/routes/page']
		])('reports %s', (specifier, target) => {
			const files = [
				file('src/lib/actions/a.ts', `import x from '${specifier}';\n`),
				file('src/lib/test-setup.ts'),
				file('src/lib/actions/a.test.ts'),
				file('src/lib/actions/__tests__/helper.ts')
			];
			expect(
				findLayerViolations(files).filter((violation) => violation.kind !== 'test-file')
			).toEqual([{ kind: 'unclassified-import', file: 'src/lib/actions/a.ts', specifier, target }]);
		});
	});

	describe('resolving specifiers', () => {
		const from = 'src/lib/constants/a.ts';

		function targetOf(specifier: string, scanned: string[] = []): string | undefined {
			const violations = findLayerViolations([
				file(from, `import x from '${specifier}';\n`),
				...scanned.map((path) => file(path))
			]);
			const found = violations.find((violation) => 'file' in violation && violation.file === from);
			return found && 'target' in found ? found.target : undefined;
		}

		it.each([
			['$lib/actions/b', 'src/lib/actions/b'],
			['$lib', 'src/lib'],
			['$lib/', 'src/lib'],
			['/src/lib/actions/b', 'src/lib/actions/b'],
			['../actions/b', 'src/lib/actions/b'],
			['./../actions/b', 'src/lib/actions/b'],
			['../actions//b', 'src/lib/actions/b'],
			['..', 'src/lib'],
			['../../lib/actions/b', 'src/lib/actions/b']
		])('resolves %s to %s', (specifier, target) => {
			expect(targetOf(specifier)).toBe(target);
		});

		it('resolves . to the importing folder', () => {
			expect(
				findLayerViolations([file('src/lib/actions/a.ts', "import x from '.';\n")])
			).toEqual([]);
			expect(targetOf('.', ['src/lib/constants/index.ts'])).toBeUndefined();
		});

		// Checked from the root barrel, where a package read as a relative path would land in no ring.
		it.each([
			'svelte',
			'svelte/motion',
			'$app/state',
			'$libx/y',
			'.hidden',
			'...',
			'lib/x',
			'node:fs',
			'pkg/./x',
			'pkg/../x',
			'pkg/..'
		])('does not check the package specifier %s', (specifier) => {
			expect(
				findLayerViolations([file('src/lib/index.ts', `import x from '${specifier}';\n`)])
			).toEqual([]);
		});

		it.each([
			['src/lib/actions/b', 'src/lib/actions/b'],
			['src/lib/actions/b.ts', 'src/lib/actions/b.ts'],
			['src/lib/actions/b.svelte', 'src/lib/actions/b.svelte'],
			['src/lib/actions/b/index.ts', 'src/lib/actions/b/index.ts']
		])('picks the scanned file %s', (scanned, target) => {
			expect(targetOf('../actions/b', [scanned])).toBe(target);
		});

		it('reads a .js specifier as the .ts file beside it', () => {
			expect(targetOf('../actions/b.js', ['src/lib/actions/b.ts'])).toBe('src/lib/actions/b.ts');
			expect(targetOf('../actions/b.js', ['src/lib/actions/b.js', 'src/lib/actions/b.ts'])).toBe(
				'src/lib/actions/b.js'
			);
			expect(targetOf('../actions/b.mjs', ['src/lib/actions/b.ts'])).toBe('src/lib/actions/b.mjs');
			expect(targetOf('../actions/b.jsx', ['src/lib/actions/bx.ts'])).toBe('src/lib/actions/b.jsx');
		});

		it('tries the candidates in order', () => {
			const all = [
				'src/lib/actions/b/index.ts',
				'src/lib/actions/b.svelte',
				'src/lib/actions/b.ts',
				'src/lib/actions/b'
			];
			for (let i = 0; i < all.length; i++) {
				expect(targetOf('../actions/b', all.slice(0, i + 1))).toBe(all[i]);
			}
		});

		it('keeps the path as written when no scanned file matches', () => {
			expect(targetOf('../actions/b.png', ['src/lib/actions/b.ts'])).toBe('src/lib/actions/b.png');
		});
	});

	describe('reading imports', () => {
		const from = 'src/lib/constants/a.svelte';

		function specifiers(contents: string): string[] {
			return findLayerViolations([file(from, contents)]).map((violation) =>
				'specifier' in violation ? violation.specifier : `${violation.kind}`
			);
		}

		it.each([
			["import x from '../actions/b';", '../actions/b'],
			['import x from "../actions/b";', '../actions/b'],
			["import { a, b as c } from '../actions/b';", '../actions/b'],
			["import {\n\ta,\n\tb\n} from '../actions/b';", '../actions/b'],
			["import type { A } from '../actions/b';", '../actions/b'],
			["import * as all from '../actions/b';", '../actions/b'],
			["import x, { $y } from '../actions/b';", '../actions/b'],
			["export * from '../actions/b';", '../actions/b'],
			["export { a } from '../actions/b';", '../actions/b'],
			["export type { A } from '../actions/b';", '../actions/b'],
			["import '../actions/b';", '../actions/b'],
			["import'../actions/b';", '../actions/b'],
			["\t  import x from '../actions/b';", '../actions/b'],
			["const a = 1; import x from '../actions/b';", '../actions/b'],
			["/* note */ import x from '../actions/b';", '../actions/b'],
			["/* note */import '../actions/b';", '../actions/b'],
			["<script lang=\"ts\">import x from '../actions/b';</script>", '../actions/b'],
			["<script module>import '../actions/b';</script>", '../actions/b'],
			["import { a /* why */, b } from '../actions/b';", '../actions/b'],
			["import { /* a * b */ a } from '../actions/b';", '../actions/b'],
			["import {\n\ta, // why\n\tb\n} from '../actions/b';", '../actions/b'],
			["import x from'../actions/b';", '../actions/b'],
			["const b = import('../actions/b');", '../actions/b'],
			["const b = import ( \"../actions/b\" );", '../actions/b'],
			["const b = import('../actions/b', { with: {} });", '../actions/b'],
			["@import '../actions/b.css';", '../actions/b.css'],
			['@import "../actions/b.css";', '../actions/b.css'],
			["@import url('../actions/b.css');", '../actions/b.css'],
			['@import url( "../actions/b.css");', '../actions/b.css'],
			["@import  '../actions/b.css';", '../actions/b.css'],
			["@import\n\t'../actions/b.css';", '../actions/b.css']
		])('reads %j', (contents, specifier) => {
			expect(specifiers(contents)).toEqual([specifier]);
		});

		it.each([
			"const s = 'import x from \"../actions/b\"';",
			"// see: import x from '../actions/b'",
			"reimport x from '../actions/b';",
			"importer x from '../actions/b';",
			"exports x from '../actions/b';",
			"const x = { from: '../actions/b' };",
			"import x from '';",
			"import x from '../actions/b\";",
			'@import ../actions/b.css;',
			"@importx '../actions/b.css';",
			"reimport('../actions/b');"
		])('does not read %j', (contents) => {
			expect(specifiers(contents)).toEqual([]);
		});

		it('reads several imports in source order', () => {
			const contents = [
				"<script lang=\"ts\">",
				"\timport a from '../actions/a';",
				"\tconst b = import('../actions/b');",
				"\texport * from '../actions/c';",
				"\timport '../actions/d';",
				'</script>',
				'<style>',
				"\t@import '../actions/e.css';",
				'</style>'
			].join('\n');
			expect(specifiers(contents)).toEqual([
				'../actions/a',
				'../actions/b',
				'../actions/c',
				'../actions/d',
				'../actions/e.css'
			]);
		});

		it('stops a binding list at the first from', () => {
			expect(specifiers("import { from } from '../actions/b';\nimport c from '../actions/c';")).toEqual([
				'../actions/b',
				'../actions/c'
			]);
		});
	});

	describe('non-literal imports', () => {
		const from = 'src/lib/actions/a.ts';

		it.each([
			['const m = import(name);', 'const m = import(name);'],
			['const m = import(`./${name}`);', 'const m = import(`./${name}`);'],
			["const m = import('./a' + name);", "const m = import('./a' + name);"],
			["const m = import(flag ? './a' : './b');", "const m = import(flag ? './a' : './b');"],
			["const m = import.meta.glob('./*.ts');", "const m = import.meta.glob('./*.ts');"],
			['const m = import . meta . glob(name);', 'const m = import . meta . glob(name);']
		])('reports %j with its line', (statement, call) => {
			const contents = `const first = 1;\n\n${statement}   \nconst last = 2;\n`;
			expect(findLayerViolations([file(from, contents)])).toEqual([
				{ kind: 'non-literal-import', file: from, line: 3, call: call.slice(call.indexOf('import')) }
			]);
		});

		it('reports the call on the first line of the file as line 1', () => {
			expect(findLayerViolations([file(from, 'import(name)')])).toEqual([
				{ kind: 'non-literal-import', file: from, line: 1, call: 'import(name)' }
			]);
		});

		it('still checks the literal imports after a non-literal one', () => {
			expect(
				findLayerViolations([
					file(from, "import(name);\nimport x from '../index';\n"),
					file('src/lib/index.ts')
				])
			).toEqual([
				{ kind: 'non-literal-import', file: from, line: 1, call: "import(name);" },
				{
					kind: 'outward-import',
					file: from,
					specifier: '../index',
					target: 'src/lib/index.ts',
					fromRing: 'behaviour',
					toRing: 'surface'
				}
			]);
		});
	});

	describe('order', () => {
		it('orders violations by file path, then by place in the file', () => {
			const violations = findLayerViolations([
				file('src/lib/zeta.ts'),
				file('src/lib/actions/b.ts', "import x from '../index';\nimport y from '../stray';\n"),
				file('src/lib/actions/a.ts', "import x from '../stray';\n"),
				file('src/lib/alpha.ts'),
				file('src/lib/index.ts')
			]);
			expect(violations.map((violation) => ('file' in violation ? violation.file : ''))).toEqual([
				'src/lib/actions/a.ts',
				'src/lib/actions/b.ts',
				'src/lib/actions/b.ts',
				'src/lib/alpha.ts',
				'src/lib/zeta.ts'
			]);
			expect(violations[1]).toMatchObject({ kind: 'outward-import' });
			expect(violations[2]).toMatchObject({ kind: 'unclassified-import' });
		});

		it('orders by code unit, so capitals come first', () => {
			const violations = findLayerViolations([file('src/lib/b.ts'), file('src/lib/B.ts'), file('src/lib/a.ts')]);
			expect(violations.map((violation) => ('file' in violation ? violation.file : ''))).toEqual([
				'src/lib/B.ts',
				'src/lib/a.ts',
				'src/lib/b.ts'
			]);
		});

		it('keeps input order for files that share a path', () => {
			const path = 'src/lib/actions/a.ts';
			const violations = findLayerViolations([
				file(path, "import x from '../two';\n"),
				file('src/lib/actions/0.ts', "import x from '../zero';\n"),
				file(path, "import x from '../one';\n")
			]);
			expect(violations.map((violation) => ('specifier' in violation ? violation.specifier : ''))).toEqual([
				'../zero',
				'../two',
				'../one'
			]);
		});
	});

	describe(`fuzz (fast-check seed ${FUZZ_SEED})`, () => {
		// FALSE NEGATIVE validation: every import from an inner ring into an outer ring is
		// reported, whatever the import looks like.
		// FALSE POSITIVE validation: no import into the same ring or an inner one is reported.
		it('reports an import exactly when it points outward', () => {
			const style = fc.constantFrom(
				(s: string) => `import x from '${s}';`,
				(s: string) => `export * from "${s}";`,
				(s: string) => `import '${s}';`,
				(s: string) => `const m = import('${s}');`
			);
			fc.assert(
				fc.property(
					fc.integer({ min: 0, max: RING_FILES.length - 1 }),
					fc.integer({ min: 0, max: RING_FILES.length - 1 }),
					style,
					(fromIndex, toIndex, write) => {
						const from = RING_FILES[fromIndex]!;
						const to = RING_FILES[toIndex]!;
						const specifier = `$lib/${to.path.slice('src/lib/'.length)}`;
						const violations = findLayerViolations([
							file(from.path, `${write(specifier)}\n`),
							file(to.path)
						]);
						expect(violations.length).toBe(toIndex > fromIndex ? 1 : 0);
					}
				),
				{ seed: FUZZ_SEED, numRuns: 300 }
			);
		});

		// FALSE POSITIVE validation: a package specifier is never resolved into the library.
		it('never reports a package import', () => {
			const name = fc.stringMatching(/^[a-z@][a-z0-9_/-]{0,20}$/);
			fc.assert(
				fc.property(name, (specifier) => {
					expect(
						findLayerViolations([file('src/lib/constants/a.ts', `import x from '${specifier}';\n`)])
					).toEqual([]);
				}),
				{ seed: FUZZ_SEED, numRuns: 500 }
			);
		});

		// FALSE NEGATIVE validation: a file anywhere outside the ring folders is reported.
		it('reports every file outside the ring folders', () => {
			const folder = fc
				.stringMatching(/^[a-z]{1,12}$/)
				.filter((name) => !['constants', 'icons', 'styles', 'actions', 'components'].includes(name));
			fc.assert(
				fc.property(folder, (name) => {
					const path = `src/lib/${name}/a.ts`;
					expect(findLayerViolations([file(path)])).toEqual([{ kind: 'unclassified-file', file: path }]);
				}),
				{ seed: FUZZ_SEED, numRuns: 300 }
			);
		});
	});
});
