/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import * as lib from '../src/lib';
import * as components from '../src/lib/components';
import type { AlertAction, PickerOption, Segment, SheetDetent } from '../src/lib';
import packageJson from '../package.json';
import changelog from '../CHANGELOG.md?raw';
import llmsTxt from '../llms.txt?raw';
import { FIXTURE_DIR, docExamples, fixtureSource, missingComponents, contextFor, rewriteSpecifiers, skillFixtures } from './helpers/skillExamples';

// The skill ships in the package and tells coding assistants how to use the library. These
// checks keep it honest. The examples are type checked too: skillFixtures turns each one into a
// file under __tests__/skillExamples/, which svelte-check compiles against the real components.

const SKILL_DOCS: Record<string, string> = import.meta.glob('/skills/glasslikeui/**/*.md', {
	query: '?raw',
	import: 'default',
	eager: true
});

const FIXTURES: Record<string, string> = import.meta.glob(['/__tests__/skillExamples/*', '/__tests__/skillExamples/.*'], {
	query: '?raw',
	import: 'default',
	eager: true,
	exhaustive: true
});

const COMPONENT_SOURCES: Record<string, string> = import.meta.glob('/src/lib/components/**/*.svelte', {
	query: '?raw',
	import: 'default',
	eager: true
});

const LIBRARY_SOURCES: Record<string, string> = import.meta.glob('/src/lib/**/*.{ts,svelte,css}', {
	query: '?raw',
	import: 'default',
	eager: true
});

// Keys only: the files that a link in the skill or in llms.txt may point at.
const LINKABLE = Object.keys(
	import.meta.glob(['/skills/**/*', '/README.md', '/UPGRADING.md', '/LICENSE'], { exhaustive: true })
);

const ROOT = '/skills/glasslikeui/';
const SKILL_PATH = `${ROOT}SKILL.md`;
const skill = SKILL_DOCS[SKILL_PATH] ?? '';
const allDocs = Object.values(SKILL_DOCS).join('\n');
const COMPONENTS = Object.keys(components);
const surface: Record<string, unknown> = lib;

// Types the skill names in prose. They are imported above and used here, so svelte-check fails
// if one leaves the barrel. Types are erased at run time, so the list names them again.
export type SkillTypes = AlertAction | PickerOption | Segment | SheetDetent;
const TYPE_NAMES: ReadonlySet<string> = new Set(['AlertAction', 'PickerOption', 'Segment', 'SheetDetent']);

// Every deprecated name the skill lists, and nothing else. Each must be in a changelog
// Deprecated section.
const DEPRECATED = [
	'swipeActions',
	'swipeEdge',
	'allowsFullSwipe',
	'onFullSwipe',
	'transparent',
	'#glass-lens-refract',
	'has-lensing',
	'displacementScale',
	'--glass-displacement-scale',
	'--glass-shadow-inner'
];

/** Every `code span` in a document, without the backticks. */
function codeSpans(doc: string): string[] {
	return [...doc.matchAll(/`([^`\n]+)`/g)].map((match) => match[1] as string);
}

/** The fenced code blocks of a document. */
function codeBlocks(doc: string): string[] {
	return [...doc.matchAll(/^```[a-z]*\n([\s\S]*?)^```$/gm)].map((match) => match[1] as string);
}

// A documented prop: - `name` (`type`), required | no default | default `value`. Notes.
const PROP_LINE = /^- `(\w+)` \(`(.+?)`\), (required|no default|default `(.+?)`)\.(.*)$/;

/** A document without its prop lines, whose types are checked against the source instead. */
function withoutPropLines(doc: string): string {
	return doc
		.split('\n')
		.filter((line) => !PROP_LINE.test(line))
		.join('\n');
}

/** The names a document gives as library exports: identifiers in code spans, component tags and imports. */
function namedExports(doc: string): string[] {
	const text = withoutPropLines(doc);
	const names = new Set<string>();
	for (const span of codeSpans(text)) {
		// PascalCase is a component or a type; SCREAMING_CASE is a constant.
		if (/^[A-Z][a-z][A-Za-z0-9]*$/.test(span) || /^[A-Z][A-Z0-9_]+$/.test(span)) names.add(span);
	}
	for (const block of codeBlocks(text)) {
		for (const match of block.matchAll(/<([A-Z][A-Za-z0-9]*)\b/g)) names.add(match[1] as string);
		for (const match of block.matchAll(/import\s*\{([^}]*)\}\s*from\s*(['"])glasslikeui\2/g)) {
			for (const name of (match[1] as string).split(',')) {
				const trimmed = name.replace(/^\s*type\s+/, '').trim();
				if (trimmed) names.add(trimmed);
			}
		}
	}
	return [...names];
}

/** Names the document gives that the package does not export. */
function unknownExports(doc: string): string[] {
	return namedExports(doc).filter((name) => !(name in surface) && !TYPE_NAMES.has(name));
}

/** Functions a document tells the reader to call or use: `name(...)` spans, calls in code, `use:name`. */
function namedFunctions(doc: string): string[] {
	const names = new Set<string>();
	for (const span of codeSpans(doc)) {
		const call = /^([a-z][A-Za-z0-9]*)\(.*\)$/.exec(span);
		// var() in a CSS declaration is not a call into the package.
		if (call && call[1] !== 'var') names.add(call[1] as string);
	}
	for (const block of codeBlocks(doc)) {
		for (const match of block.matchAll(/import\s*\{([^}]*)\}\s*from\s*(['"])glasslikeui\2/g)) {
			for (const name of (match[1] as string).split(',')) {
				const trimmed = name.trim();
				if (/^[a-z]/.test(trimmed)) names.add(trimmed);
			}
		}
	}
	for (const match of doc.matchAll(/\buse:([a-z][A-Za-z0-9]*)/g)) names.add(match[1] as string);
	return [...names];
}

function notFunctions(names: readonly string[]): string[] {
	return names.filter((name) => typeof surface[name] !== 'function');
}

/** Stylesheets a document imports, in either quote style or none, that the package does not export. */
function unknownStylesheets(doc: string): string[] {
	const exported = Object.keys(packageJson.exports);
	return [...doc.matchAll(/glasslikeui\/([\w./-]+\.css)/g)]
		.map((match) => match[1] as string)
		.filter((file) => !exported.includes(`./${file}`));
}

const TOKEN = /--[a-z][a-z0-9-]*[a-z0-9]/g;
const DATA_ATTRIBUTE = /\bdata-[a-z][a-z0-9-]*[a-z0-9]/g;

function namesIn(texts: readonly string[], pattern: RegExp): Set<string> {
	return new Set(texts.flatMap((text) => [...text.matchAll(pattern)].map((match) => match[0])));
}

const LIBRARY_TOKENS = namesIn(Object.values(LIBRARY_SOURCES), TOKEN);
const LIBRARY_DATA_ATTRIBUTES = namesIn(Object.values(LIBRARY_SOURCES), DATA_ATTRIBUTE);

/** CSS custom properties and data attributes a document names that the library never uses. */
function unknownTokens(doc: string): string[] {
	return [
		...[...namesIn([doc], TOKEN)].filter((name) => !LIBRARY_TOKENS.has(name)),
		...[...namesIn([doc], DATA_ATTRIBUTE)].filter((name) => !LIBRARY_DATA_ATTRIBUTES.has(name))
	];
}

/** The rows of a markdown table under a heading-free document, as cells. */
function tableRows(doc: string): string[][] {
	return doc
		.split('\n')
		.filter((line) => line.startsWith('| ') && !line.startsWith('| ---'))
		.map((line) => line.slice(2, -2).split(' | '));
}

/** Every name in the Deprecated column of a migration table. */
function deprecatedColumn(doc: string): string[] {
	const [header, ...rows] = tableRows(doc);
	const column = header?.indexOf('Deprecated') ?? -1;
	if (column < 0) return [];
	return rows.flatMap((row) => codeSpans(row[column] ?? ''));
}

/** The text of every `### Deprecated` section in the changelog. */
function changelogDeprecated(log: string): string {
	const parts: string[] = [];
	let inside = false;
	for (const line of log.split('\n')) {
		if (line.startsWith('## ') || line.startsWith('### ')) inside = line === '### Deprecated';
		else if (inside) parts.push(line);
	}
	return parts.join('\n');
}

/** Relative links in a document that point at no file, resolved from its folder. A folder link needs a file in it. */
function brokenLinks(doc: string, folder: string): string[] {
	return [...doc.matchAll(/\]\(([^)\s]+)\)/g)]
		.map((match) => match[1] as string)
		.filter((target) => !/^[a-z]+:/.test(target))
		.filter((target) => {
			const path = new URL(target, `file://${folder}`).pathname;
			return path.endsWith('/') ? !LINKABLE.some((file) => file.startsWith(path)) : !LINKABLE.includes(path);
		});
}

/** One documented or declared prop. */
interface PropFact {
	type: string;
	required: boolean;
	/** The default as written, or '' for none. */
	default: string;
	bindable: boolean;
}

/** Splits on commas outside brackets and quotes. */
function splitTopLevel(text: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let quote = '';
	let current = '';
	for (const char of text) {
		if (quote) {
			if (char === quote) quote = '';
		} else if (char === "'" || char === '"' || char === '`') quote = char;
		else if ('([{<'.includes(char)) depth += 1;
		else if (')]}>'.includes(char)) depth -= 1;
		else if (char === ',' && depth === 0) {
			parts.push(current.trim());
			current = '';
			continue;
		}
		current += char;
	}
	if (current.trim()) parts.push(current.trim());
	return parts;
}

/** The value an exported constant default stands for, as a literal. */
function constantLiteral(name: string): string | undefined {
	for (const source of Object.values(LIBRARY_SOURCES)) {
		const match = new RegExp(`export const ${name}(?::[^=]+)? = (.+);`).exec(source);
		if (match) return (match[1] as string).replace(/^Object\.freeze\(([\s\S]*)\)$/, '$1');
	}
	return undefined;
}

/** Writes a default the way the skill does: no `$bindable`, no casts, constants resolved. */
function normaliseDefault(raw: string): { value: string; bindable: boolean } {
	const bindable = /^\$bindable\(/.test(raw);
	let value = bindable ? raw.replace(/^\$bindable\(([\s\S]*)\)$/, '$1').trim() : raw.trim();
	value = value.replace(/\s+as\s+[\s\S]*$/, '').trim();
	if (/^[A-Z][A-Z0-9_]+$/.test(value)) value = constantLiteral(value) ?? value;
	return { value, bindable };
}

/** The props a component source declares, from its Props interface and its $props() destructuring. */
function sourceProps(source: string): Map<string, PropFact> {
	const props = new Map<string, PropFact>();
	// A component may split its props over several interfaces, such as IconButton's name props.
	const body = [...source.matchAll(/interface \w*Props(?:<[^>]*>)?\s*\{\n([\s\S]*?)\n\t\}/g)].map((m) => m[1]).join('\n');
	const destructured = /let \{([\s\S]*?)\}\s*:\s*\w+(?:<[^>]*>)?\s*=\s*\$props\(\)/.exec(source)?.[1] ?? '';
	const defaults = new Map<string, string>();
	for (const part of splitTopLevel(destructured)) {
		const match = /^(\w+)(?:\s*:\s*\w+)?(?:\s*=\s*([\s\S]+))?$/.exec(part);
		if (match) defaults.set(match[1] as string, match[2] ?? '');
	}
	for (const line of body.split('\n')) {
		const match = /^\t\t(\w+)(\?)?: (.+);$/.exec(line);
		if (!match) continue;
		const name = match[1] as string;
		const { value, bindable } = normaliseDefault(defaults.get(name) ?? '');
		props.set(name, { type: match[3] as string, required: !match[2], default: value, bindable });
	}
	return props;
}

/** The props each component's document gives, keyed by component. A heading that starts with a component name opens its section. */
function documentedProps(docs: Readonly<Record<string, string>>, names: readonly string[]): Map<string, Map<string, PropFact>> {
	const found = new Map<string, Map<string, PropFact>>();
	for (const doc of Object.values(docs)) {
		let current: string | undefined;
		for (const line of doc.split('\n')) {
			const heading = /^#{1,3} (\w+)/.exec(line);
			if (heading && names.includes(heading[1] as string)) {
				current = heading[1] as string;
				if (!found.has(current)) found.set(current, new Map());
				continue;
			}
			const prop = PROP_LINE.exec(line);
			if (!prop || !current) continue;
			const kind = prop[3] as string;
			found.get(current)?.set(prop[1] as string, {
				type: prop[2] as string,
				required: kind === 'required',
				default: prop[4] ?? '',
				bindable: /\bBindable\b/.test(prop[5] as string)
			});
		}
	}
	return found;
}

/** Where documented props differ from the source. */
function propMismatches(documented: Map<string, PropFact>, declared: Map<string, PropFact>): string[] {
	const problems: string[] = [];
	for (const name of declared.keys()) if (!documented.has(name)) problems.push(`${name}: not documented`);
	for (const [name, doc] of documented) {
		const real = declared.get(name);
		if (!real) {
			problems.push(`${name}: no such prop`);
			continue;
		}
		if (doc.type !== real.type) problems.push(`${name}: type ${doc.type}, source ${real.type}`);
		if (doc.required !== real.required) problems.push(`${name}: required ${doc.required}, source ${real.required}`);
		if (doc.default !== real.default) problems.push(`${name}: default ${doc.default || 'none'}, source ${real.default || 'none'}`);
		if (doc.bindable !== real.bindable) problems.push(`${name}: bindable ${doc.bindable}, source ${real.bindable}`);
	}
	return problems;
}

function componentSource(name: string): string {
	const path = Object.keys(COMPONENT_SOURCES).find((file) => file.endsWith(`/${name}.svelte`));
	return path ? (COMPONENT_SOURCES[path] as string) : '';
}

/** The z-index of the library's GlassDimLayer. */
function dimLayerZIndex(): number {
	const rule = /\.glass-dim-layer\s*\{([^}]*)\}/.exec(componentSource('GlassDimLayer'))?.[1] ?? '';
	return Number(/z-index:\s*(-?\d+)/.exec(rule)?.[1] ?? Number.NaN);
}

/**
 * Whether an example's media ends up under the scrim. A negative z-index layer paints before
 * in-flow content in its stacking context, so an in-flow <img> would paint over the scrim and
 * never be dimmed, unless the layer is given `media`, which raises it over the media, or the
 * image is taken out of the flow below it, or is the container's background.
 */
function mediaBelowDimLayer(example: string, dimZ: number): boolean {
	if (/<GlassDimLayer\b[^>]*\smedia\b/.test(example)) return true;
	if (/background-image\s*:/.test(example)) return true;
	const rule = /\bimg\s*\{([^}]*)\}/.exec(example)?.[1] ?? '';
	const z = Number(/z-index:\s*(-?\d+)/.exec(rule)?.[1] ?? Number.NaN);
	return /position:\s*absolute/.test(rule) && z < dimZ;
}

describe('agent skill on the real docs', () => {
	it('finds the skill, its topics and a file per component', () => {
		for (const topic of ['setup', 'glass-rules', 'adaptive-tone', 'accessibility', 'deprecated']) {
			expect(Object.keys(SKILL_DOCS)).toContain(`${ROOT}${topic}.md`);
		}
		expect(Object.keys(SKILL_DOCS).filter((path) => path.startsWith(`${ROOT}components/`)).length).toBeGreaterThan(30);
		expect(COMPONENTS.length).toBeGreaterThan(30);
	});

	it('has Agent Skills front matter naming the folder and saying when to use it', () => {
		const front = /^---\nname: ([a-z0-9-]+)\ndescription: (.+)\n---\n/.exec(skill);
		expect(front?.[1]).toBe('glasslikeui');
		const description = front?.[2] ?? '';
		expect(description.length).toBeGreaterThan(50);
		expect(description.length).toBeLessThanOrEqual(1024);
		expect(description).toMatch(/^Use when/);
		expect(description).toContain('Liquid Glass');
	});

	it('keeps the entry point short and links every other file from it', () => {
		expect(skill.split('\n').length).toBeLessThanOrEqual(120);
		const linked = new Set(
			[...skill.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => new URL(match[1] as string, `file://${ROOT}`).pathname)
		);
		const unlinked = Object.keys(SKILL_DOCS).filter((path) => path !== SKILL_PATH && !linked.has(path));
		expect(unlinked).toEqual([]);
	});

	it('documents every prop of every component with the type, default and binding in its source', () => {
		const documented = documentedProps(SKILL_DOCS, COMPONENTS);
		const problems: string[] = [];
		for (const name of COMPONENTS) {
			const declared = sourceProps(componentSource(name));
			if (!documented.has(name)) problems.push(`${name}: no section`);
			else problems.push(...propMismatches(documented.get(name) as Map<string, PropFact>, declared).map((p) => `${name}.${p}`));
		}
		expect(problems).toEqual([]);
		expect(sourceProps(componentSource('Sheet')).get('inset')?.default).toBe('true');
	});

	it('names only components, types and constants the package exports', () => {
		expect(namedExports(allDocs).length).toBeGreaterThan(40);
		expect(unknownExports(allDocs)).toEqual([]);
	});

	it('names only functions and actions the package exports', () => {
		const named = namedFunctions(allDocs);
		expect(named).toEqual(expect.arrayContaining(['refreshAdaptiveTone', 'syncAccessibilityPreferences', 'adaptiveTone', 'registerIcons']));
		expect(notFunctions(named)).toEqual([]);
	});

	it('names only tokens and data attributes the library uses', () => {
		expect(namesIn([allDocs], TOKEN).size).toBeGreaterThan(20);
		expect(namesIn([allDocs], DATA_ATTRIBUTE).size).toBeGreaterThan(5);
		expect(unknownTokens(allDocs)).toEqual([]);
		expect(unknownTokens(llmsTxt)).toEqual([]);
	});

	it('lists exactly the deprecated names, each deprecated in the changelog', () => {
		const deprecated = SKILL_DOCS[`${ROOT}deprecated.md`] ?? '';
		expect(deprecatedColumn(deprecated).sort()).toEqual([...DEPRECATED].sort());
		const inChangelog = new Set(codeSpans(changelogDeprecated(changelog)));
		expect(DEPRECATED.filter((name) => !inChangelog.has(name))).toEqual([]);
	});

	it('imports only stylesheets the package exports', () => {
		expect(allDocs).toContain('glasslikeui/glasslikeui.css');
		expect(unknownStylesheets(allDocs)).toEqual([]);
		expect(unknownStylesheets(llmsTxt)).toEqual([]);
	});

	it('links only files that exist', () => {
		for (const [path, doc] of Object.entries(SKILL_DOCS)) {
			expect(brokenLinks(doc, path.slice(0, path.lastIndexOf('/') + 1)), path).toEqual([]);
		}
		expect(brokenLinks(llmsTxt, '/')).toEqual([]);
	});

	it('has llms.txt in the llmstxt.org shape, linking the README, the skill and UPGRADING', () => {
		expect(llmsTxt).toMatch(/^# GlassLikeUI\n\n> \S/);
		expect(llmsTxt).toContain('](README.md)');
		expect(llmsTxt).toContain('](skills/glasslikeui/SKILL.md)');
		expect(llmsTxt).toContain('](UPGRADING.md)');
		expect(llmsTxt).toContain('](https://github.com/DeveloperBeau/GlassLikeUI/blob/release/CHANGELOG.md)');
	});

	it('ships the skill, llms.txt and UPGRADING in the package, and not the changelog', () => {
		expect(packageJson.files).toEqual(['dist', 'skills', 'llms.txt', 'UPGRADING.md']);
	});

	it('puts the GlassDimLayer example image under the scrim, so it is dimmed', () => {
		expect(dimLayerZIndex()).toBe(-1);
		const doc = SKILL_DOCS[`${ROOT}components/GlassDimLayer.md`] ?? '';
		const examples = codeBlocks(doc).filter((block) => block.includes('<GlassDimLayer'));
		expect(examples.length).toBeGreaterThan(0);
		for (const example of examples) expect(mediaBelowDimLayer(example, dimLayerZIndex())).toBe(true);
	});

	it('uses no em dashes', () => {
		expect(allDocs).not.toContain('\u2014');
		expect(llmsTxt).not.toContain('\u2014');
	});

	it('has an up to date fixture for every example, so svelte-check compiles each one', () => {
		const expected = skillFixtures(SKILL_DOCS, COMPONENTS);
		const actual = Object.fromEntries(Object.entries(FIXTURES).map(([path, text]) => [path.replace(/^\//, ''), text]));
		expect(Object.keys(expected).length).toBeGreaterThan(30);
		// Run `npm run skill:examples` to rewrite them after editing an example.
		expect(actual).toEqual(expected);
	});
});

describe('agent skill checks on planted docs', () => {
	it('reports a component, type or constant the package does not export', () => {
		expect(unknownExports('Use `GlassPanel` or `Glass`.')).toEqual(['GlassPanel']);
		expect(unknownExports('`NO_SUCH_TOKEN` and `ICONS`')).toEqual(['NO_SUCH_TOKEN']);
		expect(unknownExports('```svelte\n<Glass><Fancy /></Glass>\n```\n')).toEqual(['Fancy']);
		expect(unknownExports("```ts\nimport { Glass, type Nope } from 'glasslikeui';\n```\n")).toEqual(['Nope']);
		expect(unknownExports('```ts\nimport { Gone } from "glasslikeui";\n```\n')).toEqual(['Gone']);
		expect(unknownExports('`AlertAction` and `Segment`')).toEqual([]);
		expect(unknownExports('- `variant` (`NotAType`), required.')).toEqual([]);
	});

	it('reports a function or action the package does not export, in prose or in code', () => {
		expect(notFunctions(namedFunctions('Call `refreshTone()` or `refreshAdaptiveTone()`.'))).toEqual(['refreshTone']);
		expect(notFunctions(namedFunctions('Run `toneFor(node)`.'))).toEqual(['toneFor']);
		expect(notFunctions(namedFunctions('<div use:glassTone>'))).toEqual(['glassTone']);
		expect(namedFunctions('`color: var(--glass-fg)` and `var(--x)`')).toEqual([]);
		expect(notFunctions(namedFunctions('```ts\nimport { refreshTone } from "glasslikeui";\nrefreshTone();\n```\n'))).toEqual(['refreshTone']);
	});

	it('reports a token or data attribute the library never uses', () => {
		expect(unknownTokens('Set `--glass-fg-2` and `--glass-fg` on `data-glass-bg` or `data-glass-backdrop`.')).toEqual(['--glass-fg-2', 'data-glass-bg']);
		expect(unknownTokens('```css\n.x { color: var(--glass-text-colour); }\n```\n')).toEqual(['--glass-text-colour']);
	});

	it('reports a stylesheet path the package does not export, in either quote style', () => {
		expect(unknownStylesheets("import 'glasslikeui/lens.css'; import \"glasslikeui/theme.css\";")).toEqual(['theme.css']);
		expect(unknownStylesheets("import 'glasslikeui/dist/lens.css';")).toEqual(['dist/lens.css']);
		expect(unknownStylesheets('import glasslikeui/styles/glasslikeui.css')).toEqual(['styles/glasslikeui.css']);
	});

	it('reads only the Deprecated column, so a replacement listed there is caught', () => {
		const doc = '| Component | Deprecated | Replacement |\n| --- | --- | --- |\n| `ListRow` | `swipeEdge` | `trailingSwipeActions` |\n| `ListRow` | `leadingSwipeActions` | nothing |\n';
		expect(deprecatedColumn(doc)).toEqual(['swipeEdge', 'leadingSwipeActions']);
		expect(deprecatedColumn(doc).sort()).not.toEqual([...DEPRECATED].sort());
		expect(deprecatedColumn('| A | B |\n| --- | --- |\n| `x` | `y` |\n')).toEqual([]);
	});

	it('reads only Deprecated sections of the changelog', () => {
		const log = '## 2.0.0\n\n### Deprecated\n\n- `a`\n\n### Fixed\n\n- `b`\n\n## 1.0.0\n\n### Deprecated\n\n- `c`\n';
		expect(codeSpans(changelogDeprecated(log))).toEqual(['a', 'c']);
	});

	it('reports wrong prop names, types, defaults and bindings', () => {
		const declared = sourceProps(componentSource('Slider'));
		expect(declared.get('min')).toEqual({ type: 'number', required: false, default: '0', bindable: false });
		expect(declared.get('value')?.bindable).toBe(true);
		const docs = {
			'/x.md': [
				'# Slider',
				'- `label` (`string`), required.',
				'- `min` (`number`), default `1`.',
				'- `max` (`string`), default `100`.',
				'- `value` (`number | undefined`), no default.',
				'- `minimum` (`number`), default `0`.'
			].join('\n')
		};
		const problems = propMismatches(documentedProps(docs, ['Slider']).get('Slider') as Map<string, PropFact>, declared);
		expect(problems).toEqual(
			expect.arrayContaining([
				'min: default 1, source 0',
				'max: type string, source number',
				'value: bindable false, source true',
				'minimum: no such prop',
				'step: not documented'
			])
		);
	});

	it('reads a grouped page per heading and resolves constant and cast defaults', () => {
		const docs = { '/s.md': '# HStack, VStack\n\n## VStack\n\n- `spacing` (`string`), default `md`.\n' };
		expect([...(documentedProps(docs, ['HStack', 'VStack']).get('VStack')?.keys() ?? [])]).toEqual(['spacing']);
		expect(normaliseDefault('DEFAULT_ALERT_ACTIONS').value).toBe("[{ label: 'OK' }]");
		expect(normaliseDefault("$bindable('')")).toEqual({ value: "''", bindable: true });
		expect(normaliseDefault("'medium' as D").value).toBe("'medium'");
	});

	it('reports a dim layer example whose image paints over the scrim', () => {
		const inFlow = '<div class="media"><img src={hero} alt="" /><GlassDimLayer /></div>\n<style>.media { position: relative; isolation: isolate; }</style>';
		expect(mediaBelowDimLayer(inFlow, -1)).toBe(false);
		expect(mediaBelowDimLayer('.media img { position: absolute; z-index: -1; }', -1)).toBe(false);
		expect(mediaBelowDimLayer('.media img { z-index: -2; }', -1)).toBe(false);
		expect(mediaBelowDimLayer('.media img { position: absolute; inset: 0; z-index: -2; }', -1)).toBe(true);
		expect(mediaBelowDimLayer('.media { background-image: url(a.jpg); }', -1)).toBe(true);
		expect(mediaBelowDimLayer('<div class="media"><img src={hero} alt="" /><GlassDimLayer media /></div>', -1)).toBe(true);
		expect(mediaBelowDimLayer('<div class="media"><img src={hero} alt="" /><GlassDimLayer opacity={0.4} media /></div>', -1)).toBe(true);
		expect(mediaBelowDimLayer('<div class="media"><img src={hero} alt="" /><GlassDimLayer mediaish /></div>', -1)).toBe(false);
	});

	it('reports a broken link, and a folder link with no file in it', () => {
		expect(brokenLinks('[a](components/Glass.md) [b](components/Nope.md) [c](https://x.dev)', ROOT)).toEqual(['components/Nope.md']);
		expect(brokenLinks('[r](../../README.md) [d](components/)', ROOT)).toEqual([]);
		expect(brokenLinks('[d](nothing/)', ROOT)).toEqual(['nothing/']);
	});

	it('turns an example into a fixture that imports what it uses and declares its context', () => {
		const [example] = docExamples({ '/skills/glasslikeui/components/Toggle.md': '```svelte\n<Toggle label="Wi-Fi" bind:checked={wifi} />\n```\n' });
		expect(example).toBeDefined();
		const source = fixtureSource(example as NonNullable<typeof example>, COMPONENTS);
		expect(source).toContain("import { Toggle } from '../../src/lib';");
		expect(source).toContain('let wifi = $state(true);');
		expect(skillFixtures({ '/skills/glasslikeui/a.md': '```sh\nnpm i\n```\n' }, COMPONENTS)).toEqual({});
		expect(missingComponents("<script>import { Glass } from 'x';</script><Glass /><Button />", COMPONENTS)).toEqual(['Button']);
		expect(contextFor('let wifi = $state(false); <Toggle bind:checked={wifi} />')).toEqual([]);
		expect(rewriteSpecifiers(`import "glasslikeui"; import 'glasslikeui/lens.css';`)).toBe(
			"import '../../src/lib'; import '../../src/lib/styles/lens.css';"
		);
		expect(FIXTURE_DIR).toBe('__tests__/skillExamples');
	});
});
