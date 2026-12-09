// Turns the fenced Svelte and TypeScript examples in the agent skill into fixture files under
// __tests__/skillExamples/, so svelte-check type checks every example against the real
// components. Plain erasable TypeScript with no imports, so Node can run it directly from
// writeSkillExamples.mjs as well as from Vitest.

/** Where the fixtures live, from the repo root. */
export const FIXTURE_DIR = '__tests__/skillExamples';

/** One fenced example in a skill document. */
export interface DocExample {
	/** The document's path from the repo root, such as `skills/glasslikeui/setup.md`. */
	doc: string;
	/** Its place among the document's compiled examples, from 1. */
	index: number;
	lang: 'svelte' | 'ts';
	code: string;
}

// Free names the examples use, declared in the fixture when an example uses one and does not
// declare it itself. A name an example uses that is in neither place fails svelte-check.
const CONTEXT: Readonly<Record<string, string>> = {
	activeTab: "let activeTab = $state('home');",
	advancedOpen: 'let advancedOpen = $state(false);',
	close: 'function close(): void {}',
	copy: 'function copy(): void {}',
	discard: 'function discard(): void {}',
	email: "let email = $state('');",
	grid: 'let grid = $state(false);',
	guests: 'let guests = $state(2);',
	hero: "const hero = '/hero.jpg';",
	isOpen: 'let isOpen = $state(false);',
	item: "const item = { title: 'Inbox' };",
	manage: 'function manage(): void {}',
	progress: 'const progress = 0.4;',
	query: "let query = $state('');",
	range: "let range = $state('week');",
	reload: 'async function reload(): Promise<void> {}',
	remove: 'function remove(): void {}',
	save: 'function save(): void {}',
	share: 'function share(): void {}',
	sort: "let sort = $state('name');",
	source: 'let source = $state<HTMLElement>();',
	volume: 'let volume = $state(40);',
	balance: 'let balance = $state(0);',
	wifi: 'let wifi = $state(true);'
};

/** The compiled examples of every document: fenced blocks marked `svelte` or `ts`. */
export function docExamples(docs: Readonly<Record<string, string>>): DocExample[] {
	const examples: DocExample[] = [];
	for (const path of Object.keys(docs).sort()) {
		const doc = path.replace(/^\//, '');
		let index = 0;
		for (const match of (docs[path] as string).matchAll(/^```(svelte|ts)\n([\s\S]*?)^```$/gm)) {
			index += 1;
			examples.push({ doc, index, lang: match[1] as 'svelte' | 'ts', code: match[2] as string });
		}
	}
	return examples;
}

/** The fixture file an example becomes, such as `components_Toggle_1.svelte`. */
export function fixtureName(example: DocExample): string {
	const base = example.doc
		.replace(/^skills\/glasslikeui\//, '')
		.replace(/\.md$/, '')
		.replace(/[^A-Za-z0-9]+/g, '_');
	return `${base}_${example.index}.${example.lang}`;
}

/** Points the package specifiers at the source, as the fixtures sit in the repo. */
export function rewriteSpecifiers(code: string): string {
	return code
		.replace(/(['"])glasslikeui\/([\w-]+\.css)\1/g, "'../../src/lib/styles/$2'")
		.replace(/(['"])glasslikeui\1/g, "'../../src/lib'");
}

function declares(code: string, name: string): boolean {
	return (
		new RegExp(`\\b(?:let|const|function)\\s+${name}\\b`).test(code) ||
		new RegExp(`import\\s*(?:type\\s*)?\\{[^}]*\\b${name}\\b[^}]*\\}`).test(code) ||
		new RegExp(`let\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*(?::[^=]*)?=\\s*\\$props\\(\\)`).test(code)
	);
}

/** The declarations an example needs from the shared context. */
export function contextFor(code: string): string[] {
	return Object.keys(CONTEXT)
		.filter((name) => new RegExp(`\\b${name}\\b`).test(code) && !declares(code, name))
		.map((name) => CONTEXT[name] as string);
}

/** Library components an example uses as tags without importing them. */
export function missingComponents(code: string, components: readonly string[]): string[] {
	const used = new Set([...code.matchAll(/<([A-Z][A-Za-z0-9]*)\b/g)].map((match) => match[1] as string));
	return components.filter((name) => used.has(name) && !declares(code, name)).sort();
}

/** The fixture file's contents for one example. */
export function fixtureSource(example: DocExample, components: readonly string[]): string {
	const header = `Generated from ${example.doc} by npm run skill:examples. Do not edit.`;
	const code = rewriteSpecifiers(example.code);
	const lines = [...contextFor(code)];
	if (example.lang === 'ts') return [`// ${header}`, ...lines, code].join('\n');
	const missing = missingComponents(code, components);
	if (missing.length > 0) lines.unshift(`import { ${missing.join(', ')} } from '../../src/lib';`);
	const injected = lines.map((line) => `\t${line}\n`).join('');
	const script = /<script(\s[^>]*)?>\n?/.exec(code);
	if (!script) return `<!-- ${header} -->\n<script lang="ts">\n${injected}</script>\n\n${code}`;
	const attributes = script[1] ?? '';
	const tag = /\blang=/.test(attributes) ? script[0] : `<script lang="ts"${attributes}>\n`;
	const opened = tag.endsWith('\n') ? tag : `${tag}\n`;
	return `<!-- ${header} -->\n${code.slice(0, script.index)}${opened}${injected}${code.slice(script.index + script[0].length)}`;
}

/** Every fixture, keyed by its path from the repo root. */
export function skillFixtures(
	docs: Readonly<Record<string, string>>,
	components: readonly string[]
): Record<string, string> {
	const fixtures: Record<string, string> = {};
	for (const example of docExamples(docs)) {
		fixtures[`${FIXTURE_DIR}/${fixtureName(example)}`] = fixtureSource(example, components);
	}
	return fixtures;
}
