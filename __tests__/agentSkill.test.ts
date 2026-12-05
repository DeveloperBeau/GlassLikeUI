/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import * as lib from '../src/lib';
import * as components from '../src/lib/components';
import type { AlertAction, GlassTone, Segment, SheetDetent, SheetLabels } from '../src/lib';
import packageJson from '../package.json';
import changelog from '../CHANGELOG.md?raw';
import llmsTxt from '../llms.txt?raw';

// The skill ships in the package and tells coding assistants how to use the library. These
// checks keep it honest: every name it gives must exist, and it must keep up with the library.

const SKILL_DOCS: Record<string, string> = import.meta.glob('/skills/glasslikeui/**/*.md', {
	query: '?raw',
	import: 'default',
	eager: true
});

// Keys only: the files that a link in the skill or in llms.txt may point at.
const LINKABLE = new Set(
	Object.keys(
		import.meta.glob(['/skills/**/*', '/README.md', '/UPGRADING.md', '/CHANGELOG.md', '/LICENSE'], {
			exhaustive: true
		})
	)
);

const SKILL_PATH = '/skills/glasslikeui/SKILL.md';
const skill = SKILL_DOCS[SKILL_PATH] ?? '';
const allDocs = Object.values(SKILL_DOCS).join('\n');

// Types the skill names. They are imported above and used here, so svelte-check fails if one
// leaves the barrel. Types are erased at run time, so the list below names them again.
export type SkillTypes = AlertAction | GlassTone | Segment | SheetDetent | SheetLabels;
const TYPE_NAMES: ReadonlySet<string> = new Set(['AlertAction', 'GlassTone', 'Segment', 'SheetDetent', 'SheetLabels']);

const surface: Record<string, unknown> = lib;

/** Every `code span` in a document, without the backticks. */
function codeSpans(doc: string): string[] {
	return [...doc.matchAll(/`([^`\n]+)`/g)].map((match) => match[1] as string);
}

/** The fenced code blocks of a document. */
function codeBlocks(doc: string): string[] {
	return [...doc.matchAll(/```[a-z]*\n([\s\S]*?)```/g)].map((match) => match[1] as string);
}

/** The names a document gives as library exports: identifiers in code spans, component tags and imports. */
function namedExports(doc: string): string[] {
	const names = new Set<string>();
	for (const span of codeSpans(doc)) {
		// PascalCase is a component or a type; SCREAMING_CASE is a constant.
		if (/^[A-Z][a-z][A-Za-z0-9]*$/.test(span) || /^[A-Z][A-Z0-9_]+$/.test(span)) names.add(span);
	}
	for (const block of codeBlocks(doc)) {
		for (const match of block.matchAll(/<([A-Z][A-Za-z0-9]*)\b/g)) names.add(match[1] as string);
		for (const match of block.matchAll(/import\s*\{([^}]*)\}\s*from\s*'glasslikeui'/g)) {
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

/** Functions a document tells the reader to call or use: `name()` spans and `use:name` actions. */
function namedFunctions(doc: string): string[] {
	const names = new Set<string>();
	for (const span of codeSpans(doc)) {
		const call = /^([a-z][A-Za-z0-9]*)\(\)$/.exec(span);
		if (call) names.add(call[1] as string);
	}
	for (const match of doc.matchAll(/\buse:([a-z][A-Za-z0-9]*)/g)) names.add(match[1] as string);
	return [...names];
}

/** The helpers a reference section lists: the leading identifier of each code span. */
function listedHelpers(section: string): string[] {
	return codeSpans(section)
		.map((span) => /^(?:use:)?([a-z][A-Za-z0-9]*)(?:\(|$)/.exec(span)?.[1])
		.filter((name): name is string => name !== undefined);
}

function notFunctions(names: readonly string[]): string[] {
	return names.filter((name) => typeof surface[name] !== 'function');
}

/** The body of a `## heading` section, up to the next `## `. */
function section(doc: string, heading: string): string {
	const text = `\n${doc}`;
	const start = text.indexOf(`\n## ${heading}\n`);
	if (start < 0) return '';
	const rest = text.slice(start + heading.length + 5);
	const end = rest.search(/\n## /);
	return end < 0 ? rest : rest.slice(0, end);
}

/** Every name in the first column of the skill's deprecated table. */
function deprecatedInSkill(doc: string): string[] {
	const rows = section(doc, 'Deprecated APIs')
		.split('\n')
		.filter((line) => line.startsWith('| ') && !line.startsWith('| Deprecated') && !line.startsWith('| ---'));
	return rows.flatMap((row) => codeSpans(row.split(' | ')[0] ?? ''));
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

/** Deprecated names the skill lists that no changelog Deprecated section names. */
function deprecatedNotInChangelog(doc: string, log: string): string[] {
	const deprecated = new Set(codeSpans(changelogDeprecated(log)));
	return deprecatedInSkill(doc).filter((name) => !deprecated.has(name));
}

/** Relative markdown links in a document that point at no file, resolved from its folder. */
function brokenLinks(doc: string, folder: string): string[] {
	return [...doc.matchAll(/\]\(([^)\s]+)\)/g)]
		.map((match) => match[1] as string)
		.filter((target) => !/^[a-z]+:/.test(target))
		.filter((target) => !LINKABLE.has(new URL(target, `file://${folder}`).pathname));
}

/** Stylesheets a document imports that the package does not export. */
function unknownStylesheets(doc: string): string[] {
	const exported = Object.keys(packageJson.exports);
	return [...doc.matchAll(/glasslikeui\/([\w-]+\.css)/g)]
		.map((match) => match[1] as string)
		.filter((file) => !exported.includes(`./${file}`));
}

describe('agent skill on the real docs', () => {
	it('finds the skill and its references', () => {
		expect(Object.keys(SKILL_DOCS)).toContain(SKILL_PATH);
		expect(Object.keys(SKILL_DOCS)).toContain('/skills/glasslikeui/references/components.md');
		expect(changelog).toContain('### Deprecated');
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

	it('stays short enough to load whole', () => {
		expect(skill.split('\n').length).toBeLessThanOrEqual(400);
	});

	it('names only components, types and constants the package exports', () => {
		expect(namedExports(allDocs).length).toBeGreaterThan(40);
		expect(unknownExports(allDocs)).toEqual([]);
	});

	it('names only functions and actions the package exports', () => {
		// The skill only: the references write snippet props as `header()` too.
		const named = namedFunctions(skill);
		expect(named).toEqual(expect.arrayContaining(['refreshAdaptiveTone', 'syncAccessibilityPreferences', 'adaptiveTone']));
		expect(notFunctions(named)).toEqual([]);
		const helpers = listedHelpers(section(SKILL_DOCS['/skills/glasslikeui/references/components.md'] ?? '', 'Actions and helpers'));
		expect(helpers.length).toBeGreaterThan(10);
		expect(notFunctions(helpers)).toEqual([]);
	});

	it('covers every component the package exports', () => {
		const spans = new Set(codeSpans(allDocs));
		const missing = Object.keys(components).filter((name) => !spans.has(name));
		expect(Object.keys(components).length).toBeGreaterThan(30);
		expect(missing).toEqual([]);
	});

	it('lists only deprecated names the changelog deprecates', () => {
		expect(deprecatedInSkill(skill).length).toBeGreaterThanOrEqual(10);
		expect(deprecatedNotInChangelog(skill, changelog)).toEqual([]);
	});

	it('mentions every name a changelog Deprecated section gives', () => {
		const spans = new Set(codeSpans(skill));
		const missing = codeSpans(changelogDeprecated(changelog)).filter((name) => !spans.has(name));
		expect(missing).toEqual([]);
	});

	it('imports only stylesheets the package exports', () => {
		expect(skill).toContain('glasslikeui/glasslikeui.css');
		expect(unknownStylesheets(allDocs)).toEqual([]);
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
	});

	it('ships the skill, llms.txt and the files they link in the package', () => {
		expect(packageJson.files).toEqual(expect.arrayContaining(['dist', 'skills', 'llms.txt', 'UPGRADING.md', 'CHANGELOG.md']));
	});

	it('uses no em dashes', () => {
		expect(allDocs).not.toContain('\u2014');
		expect(llmsTxt).not.toContain('\u2014');
	});
});

describe('agent skill checks on planted docs', () => {
	it('reports a component, type or constant the package does not export', () => {
		expect(unknownExports('Use `GlassPanel` or `Glass`.')).toEqual(['GlassPanel']);
		expect(unknownExports('`NO_SUCH_TOKEN` and `ICONS`')).toEqual(['NO_SUCH_TOKEN']);
		expect(unknownExports('```svelte\n<Glass><Fancy /></Glass>\n```')).toEqual(['Fancy']);
		expect(unknownExports("```ts\nimport { Glass, type Nope } from 'glasslikeui';\n```")).toEqual(['Nope']);
		expect(unknownExports('`AlertAction` and `Segment`')).toEqual([]);
	});

	it('reports a function or action the package does not export', () => {
		expect(notFunctions(namedFunctions('Call `refreshTone()` or `refreshAdaptiveTone()`.'))).toEqual(['refreshTone']);
		expect(notFunctions(namedFunctions('<div use:glassTone>'))).toEqual(['glassTone']);
		expect(notFunctions(namedFunctions('`ICONS()`'))).toEqual([]);
		expect(notFunctions(listedHelpers('- `scrollEdge`, `noSuchAction(x)`, `use:adaptiveTone={{ tone }}`'))).toEqual(['noSuchAction']);
	});

	it('reports a deprecated name the changelog does not deprecate', () => {
		const doc = '## Deprecated APIs\n\n| Deprecated | Use instead |\n| --- | --- |\n| `ListRow` `swipeEdge` | `leadingSwipeActions` |\n| `Glass` `blurAmount` | `intensity` |\n';
		expect(deprecatedInSkill(doc)).toEqual(['ListRow', 'swipeEdge', 'Glass', 'blurAmount']);
		expect(deprecatedNotInChangelog(doc, changelog)).toEqual(['blurAmount']);
		expect(deprecatedNotInChangelog(doc, '## 1.0.0\n\n### Added\n\n- `swipeEdge`\n')).toEqual(['ListRow', 'swipeEdge', 'Glass', 'blurAmount']);
	});

	it('reads only Deprecated sections of the changelog', () => {
		const log = '## 2.0.0\n\n### Deprecated\n\n- `a`\n\n### Fixed\n\n- `b`\n\n## 1.0.0\n\n### Deprecated\n\n- `c`\n';
		expect(codeSpans(changelogDeprecated(log))).toEqual(['a', 'c']);
	});

	it('reports a broken link and a stylesheet the package does not export', () => {
		expect(brokenLinks('[a](references/components.md) [b](references/nope.md) [c](https://x.dev)', '/skills/glasslikeui/')).toEqual(['references/nope.md']);
		expect(brokenLinks('[r](../../README.md)', '/skills/glasslikeui/')).toEqual([]);
		expect(unknownStylesheets("import 'glasslikeui/lens.css'; import 'glasslikeui/theme.css';")).toEqual(['theme.css']);
	});

	it('finds no section that is not there', () => {
		expect(section('# T\n\n## A\n\nx\n', 'B')).toBe('');
		expect(section('# T\n\n## A\n\nx\n\n## B\n\ny\n', 'A')).toBe('\nx\n');
	});
});
