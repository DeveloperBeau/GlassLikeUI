/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { matchGlobs } from '../helpers/globMatch';

/**
 * Tests, helpers and wrappers import each component from its own file, not
 * from a barrel that reaches the components: `src/lib/index.ts`, the
 * components folder or one of its groups. Such an import loads every component
 * it reaches, and with them every component stylesheet, into jsdom. Each
 * getComputedStyle call and role query then matches all of those rules, which
 * made the jsdom tests several times slower and let them run out of time on a
 * busy machine. Importing only what a test uses keeps the document to the
 * stylesheets that test needs.
 *
 * Only what loads the barrel counts. A type-only import is erased, a `?raw`
 * or `?url` import reads text, and a glob that is not eager loads nothing
 * until it is called. The barrel itself is covered by the tests about it.
 */
const ABOUT_THE_BARREL = new Set([
	'__tests__/smoke.test.ts',
	'__tests__/publicSurface.test.ts',
	'__tests__/agentSkill.test.ts'
]);

const tree = Object.keys(import.meta.glob(['/src/lib/**/*'], { exhaustive: true })).map((path) =>
	path.replace(/^\//, '')
);

/** The index files of the barrels that reach the components. */
const BARREL_INDEXES = tree.filter((path) => /^src\/lib(?:\/components(?:\/[^/]+)?)?\/index\.ts$/.test(path));

const SOURCES: Record<string, string> = import.meta.glob(
	['/__tests__/**/*.test.ts', '/__tests__/helpers/**/*.ts', '/__tests__/wrappers/*.svelte'],
	{ query: '?raw', import: 'default', eager: true }
);

/**
 * The code of a script with every comment taken out and every string, template
 * and regular expression replaced by a numbered placeholder, so import text
 * inside a string or a comment is never read as an import. The text of each
 * string, and of each template with no `${}` in it, is kept by number.
 */
function mask(source: string): { code: string; texts: string[] } {
	const texts: string[] = [];
	let code = '';
	let last = '';
	// Brace depth inside each `${` of the templates we are in.
	const templates: number[] = [];
	let i = 0;
	const keep = (text: string, quote: string) => {
		texts.push(text);
		code += `${quote}§${texts.length - 1}§${quote}`;
		last = quote;
	};
	const readTemplate = () => {
		// From just after a backtick, up to the closing backtick or a `${`.
		let text = '';
		while (i < source.length) {
			const char = source[i] as string;
			if (char === '\\') {
				text += source.slice(i, i + 2);
				i += 2;
			} else if (char === '`') {
				i++;
				keep(text, '`');
				return;
			} else if (char === '$' && source[i + 1] === '{') {
				i += 2;
				texts.push('');
				code += `\`§${texts.length - 1}§\${`;
				templates.push(0);
				last = '{';
				return;
			} else {
				text += char;
				i++;
			}
		}
	};
	while (i < source.length) {
		const char = source[i] as string;
		const next = source[i + 1];
		if (char === '/' && next === '/') {
			while (i < source.length && source[i] !== '\n') i++;
		} else if (char === '/' && next === '*') {
			const end = source.indexOf('*/', i + 2);
			i = end < 0 ? source.length : end + 2;
			code += ' ';
		} else if (char === "'" || char === '"') {
			let text = '';
			i++;
			while (i < source.length && source[i] !== char && source[i] !== '\n') {
				if (source[i] === '\\') text += source[i++];
				text += source[i++];
			}
			i++;
			keep(text, "'");
		} else if (char === '`') {
			i++;
			readTemplate();
		} else if (char === '/' && (last === '' || '(,=:[!&|?{};+-*%<>~^'.includes(last) || /\b(?:return|typeof|case)$/.test(code))) {
			// A regular expression literal: skip it, classes included.
			i++;
			let inClass = false;
			while (i < source.length && source[i] !== '\n') {
				const c = source[i] as string;
				if (c === '\\') i++;
				else if (c === '[') inClass = true;
				else if (c === ']') inClass = false;
				else if (c === '/' && !inClass) break;
				i++;
			}
			i++;
			while (/[a-z]/.test(source[i] ?? '')) i++;
			code += '/r/';
			last = '/';
		} else if (templates.length > 0 && (char === '{' || char === '}')) {
			const depth = templates.length - 1;
			if (char === '{') templates[depth] = (templates[depth] as number) + 1;
			else if (templates[depth] === 0) {
				templates.pop();
				code += '}';
				i++;
				readTemplate();
				continue;
			} else templates[depth] = (templates[depth] as number) - 1;
			code += char;
			last = char;
			i++;
		} else {
			code += char;
			if (!/\s/.test(char)) last = char;
			i++;
		}
	}
	return { code, texts };
}

/** The scripts of a file: the whole of a TypeScript file, the script blocks of a Svelte one. */
function scriptsOf(path: string, contents: string): string[] {
	if (!path.endsWith('.svelte')) return [contents];
	return [...contents.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1] as string);
}

const PLACEHOLDER = String.raw`['\x60]§(\d+)§['\x60]`;

interface Load {
	/** What the code names: a specifier, or a glob pattern. */
	readonly specifier: string;
	readonly glob: boolean;
}

/** What a script loads: imports with a value, dynamic imports, mocks and eager globs. */
function loadsOf(script: string): Load[] {
	const { code, texts } = mask(script);
	const text = (index: string) => texts[Number(index)] as string;
	const loads: Load[] = [];
	const statics = new RegExp(String.raw`\b(import|export)\s+(type\s+)?([\w$\s{},*]*?)\s*\bfrom\s*${PLACEHOLDER}`, 'g');
	for (const match of code.matchAll(statics)) {
		const clause = (match[3] as string).trim();
		const names = /\{([^}]*)\}/.exec(clause)?.[1]?.split(',').map((name) => name.trim()).filter(Boolean) ?? [];
		const onlyNames = clause.replace(/\{[^}]*\}/, '').replace(/,/g, '').trim() === '';
		const typeOnly = !!match[2] || (onlyNames && names.length > 0 && names.every((name) => /^type\s/.test(name)));
		if (!typeOnly) loads.push({ specifier: text(match[4] as string), glob: false });
	}
	const others = [
		new RegExp(String.raw`\bimport\s*${PLACEHOLDER}`, 'g'),
		new RegExp(String.raw`\bimport\s*\(\s*${PLACEHOLDER}`, 'g'),
		new RegExp(String.raw`\bvi\s*\.\s*(?:mock|doMock|unmock|doUnmock|importActual|importMock)\s*\(\s*${PLACEHOLDER}`, 'g')
	];
	for (const pattern of others) {
		for (const match of code.matchAll(pattern)) loads.push({ specifier: text(match[1] as string), glob: false });
	}
	const globs = /\bimport\.meta\.glob\s*(?:<[^>]*>)?\(\s*(\[[^\]]*\]|['`]§\d+§['`])\s*(?:,\s*(\{[^}]*\}))?\s*\)/g;
	for (const match of code.matchAll(globs)) {
		const options = match[2] ?? '';
		if (!/\beager\s*:\s*true\b/.test(options)) continue;
		const query = new RegExp(String.raw`\bquery\s*:\s*${PLACEHOLDER}`).exec(options);
		if (query && /^\?(?:raw|url)\b/.test(text(query[1] as string))) continue;
		for (const pattern of (match[1] as string).matchAll(new RegExp(PLACEHOLDER, 'g'))) {
			loads.push({ specifier: text(pattern[1] as string), glob: true });
		}
	}
	return loads;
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
	if (bare.startsWith('/')) return join('', bare);
	if (bare.startsWith('.')) return join(file.slice(0, file.lastIndexOf('/')), bare);
	return null;
}

/**
 * Whether a load reaches the components through a barrel: src/lib, the
 * components folder or a group in it, or the index file of one. The barrels of
 * actions, constants and icons load no component, so they do not count.
 */
function loadsBarrel(file: string, load: Load): boolean {
	if (/\?(?:raw|url)\b/.test(load.specifier)) return false;
	const path = target(file, load.specifier);
	if (!path) return false;
	if (load.glob) return matchGlobs([path], BARREL_INDEXES).length > 0;
	const folder = path.replace(/\.ts$/, '').replace(/\/index$/, '');
	return BARREL_INDEXES.includes(`${folder}/index.ts`);
}

/** The barrel loads in a file, as text for a failure message. */
function barrelLoads(path: string, contents: string): string[] {
	return scriptsOf(path, contents)
		.flatMap(loadsOf)
		.filter((load) => loadsBarrel(path, load))
		.map((load) => `${path} loads ${load.specifier}`);
}

const files = Object.entries(SOURCES).map(([path, contents]) => [path.replace(/^\//, ''), contents] as const);

describe('test imports', () => {
	it('reads the tests, the helpers and the wrappers', () => {
		expect(files.filter(([path]) => path.startsWith('__tests__/wrappers/')).length).toBeGreaterThan(40);
		expect(files.filter(([path]) => path.startsWith('__tests__/components/')).length).toBeGreaterThan(50);
		expect(files.map(([path]) => path)).toContain('__tests__/helpers/fuzzBudget.ts');
		expect(BARREL_INDEXES).toContain('src/lib/index.ts');
		expect(BARREL_INDEXES).toContain('src/lib/components/glass/index.ts');
		expect(BARREL_INDEXES).not.toContain('src/lib/actions/index.ts');
	});

	const test = '__tests__/components/Example.test.ts';
	const wrapper = '__tests__/wrappers/ExampleWrapper.svelte';
	const loads = (path: string, contents: string) => barrelLoads(path, contents).length > 0;
	const DYNAMIC = 'import';

	it.each([
		['a named import', test, "import { Toggle } from '../../src/lib';"],
		['a namespace import', test, "import * as lib from '../../src/lib';"],
		['a default and named import', test, "import lib, { Toggle } from '../../src/lib/index';"],
		['the index file', test, "import { Toggle } from '../../src/lib/index.ts';"],
		['the components barrel', test, "import { Toggle } from '../../src/lib/components';"],
		['a group barrel', test, "import { Toggle } from '../../src/lib/components/interactive';"],
		['a path from the root', test, "import { Toggle } from '/src/lib';"],
		['the alias', wrapper, "<script lang=\"ts\">\n\timport { Toggle } from '$lib';\n</script>"],
		['the alias on one line with the script tag', wrapper, "<script lang=\"ts\">import { Toggle } from '$lib';</script>"],
		['the old alias', wrapper, "<script>import { Glass } from '$lib/liquidglass';</script>"],
		['a multi-line import', test, "import {\n\tToggle,\n\tSlider\n} from '../../src/lib';"],
		['an import after a block comment on its line', test, "/* setup */ import { Toggle } from '../../src/lib';"],
		['a type and a value together', test, "import { type Segment, Toggle } from '../../src/lib';"],
		['a side effect import', test, "import '../../src/lib';"],
		['a re-export', test, "export { Toggle } from '../../src/lib';"],
		// DYNAMIC keeps gateGlobs.test.ts, which reads imports from plain text,
		// from taking these cases for real dynamic imports of the barrel.
		['a dynamic import', test, `const lib = await ${DYNAMIC}('../../src/lib');`],
		['a dynamic import of a template literal', test, 'const lib = await import(`../../src/lib`);'],
		['a mock of the barrel', test, "vi.mock('../../src/lib', () => ({}));"],
		['an actual import for a mock', test, "const real = await vi.importActual('$lib');"],
		['an eager glob of the barrel', test, "const lib = import.meta.glob('/src/lib/index.ts', { eager: true });"],
		['an eager glob that takes in a barrel', test, "const all = import.meta.glob(['/src/lib/**/index.ts'], { eager: true });"],
		['an import in a template expression', test, `const s = \`\${(await ${DYNAMIC}("../../src/lib")).Toggle}\`;`]
	])('catches %s', (_, path, contents) => {
		expect(loads(path, contents)).toBe(true);
	});

	it.each([
		['a component file', test, "import Toggle from '../../src/lib/components/interactive/Toggle.svelte';"],
		['a module', test, "import { swipeActions } from '../../src/lib/actions/swipeActions';"],
		['the actions barrel', test, "import { swipeActions } from '../../src/lib/actions';"],
		['the icons barrel', wrapper, "<script>import { icons } from '$lib/icons';</script>"],
		['raw component text', test, "import source from '../../src/lib/components/interactive/Toggle.svelte?raw';"],
		['raw barrel text', test, "import source from '../../src/lib/index.ts?raw';"],
		['a type-only import', test, "import type { Segment } from '../../src/lib';"],
		['a type-only alias import', wrapper, "<script lang=\"ts\">import type { Segment } from '$lib';</script>"],
		['type-only specifiers', test, "import { type Segment, type SheetDetent } from '../../src/lib';"],
		['a type-only re-export', test, "export type { Segment } from '../../src/lib';"],
		['a line comment', test, "// import { Toggle } from '../../src/lib';"],
		['a block comment', test, "/* import { Toggle } from '../../src/lib'; */"],
		['a string', test, "const line = \"import { Toggle } from '../../src/lib';\";"],
		['a template string', test, "const line = `import { ${name} } from '../../src/lib';`;"],
		['a regular expression', test, "const pattern = /import { Toggle } from '..\\/..\\/src\\/lib'/;"],
		['a lazy glob', test, "const keys = Object.keys(import.meta.glob(['/src/lib/**/*']));"],
		['an eager raw glob', test, "const raw = import.meta.glob('/src/lib/index.ts', { query: '?raw', eager: true });"],
		['markup outside the script', wrapper, "<script>import X from './X.svelte';</script>\n<p>import { Toggle } from '$lib'</p>"],
		['a package', test, "import { tick } from 'svelte';"]
	])('lets %s through', (_, path, contents) => {
		expect(loads(path, contents)).toBe(false);
	});

	it('loads no barrel outside the tests about the barrel', () => {
		const offenders = files.flatMap(([path, contents]) => (ABOUT_THE_BARREL.has(path) ? [] : barrelLoads(path, contents)));
		expect(offenders).toEqual([]);
	});
});
