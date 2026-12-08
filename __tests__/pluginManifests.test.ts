/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import packageJson from '../package.json';

// The repository doubles as a plugin, extension and marketplace for coding assistants, so the agent
// skill installs with one command. Each tool reads its own manifest. These checks keep every
// manifest on the package's name and version, so a release that bumps package.json and forgets a
// manifest fails here, and keep every path a manifest names real.
//
// The plugin root is plugin/, not the repository root. Claude Code installs the packages of a
// plugin whose root holds package.json and an npm lockfile, and nothing turns that off, so a root
// plugin would pull the whole dev toolchain. plugin/ holds a copy of skills/glasslikeui, the one
// to edit, which npm ships. `npm run skill:plugin` writes the copy.

const SOURCES: Record<string, string> = import.meta.glob(
	[
		'/.claude-plugin/*.json',
		'/.agents/plugins/*.json',
		'/.cursor-plugin/*.json',
		'/gemini-extension.json',
		'/plugin/.claude-plugin/*.json',
		'/plugin/.cursor-plugin/*.json',
		'/plugin/.codex-plugin/*.json'
	],
	{ query: '?raw', import: 'default', eager: true, exhaustive: true }
);

const SKILL_TREE: Record<string, string> = import.meta.glob('/skills/glasslikeui/**/*', {
	query: '?raw',
	import: 'default',
	eager: true,
	exhaustive: true
});

const PLUGIN_SKILL_TREE: Record<string, string> = import.meta.glob('/plugin/skills/glasslikeui/**/*', {
	query: '?raw',
	import: 'default',
	eager: true,
	exhaustive: true
});

// Keys only: every file under plugin/, dot files included.
const PLUGIN_FILES = Object.keys(import.meta.glob(['/plugin/**/*', '/plugin/**/.*'], { exhaustive: true }));

// Keys only: the files a manifest path may point at.
const FILES = [...Object.keys(import.meta.glob(['/skills/**/*', '/package.json'], { exhaustive: true })), ...PLUGIN_FILES];

// The files that make a package manager install a folder's packages.
const PACKAGE_FILES = ['package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'bun.lock', 'bun.lockb', 'yarn.lock', 'pnpm-lock.yaml'];

const SKILL = '/skills/glasslikeui/SKILL.md';

/** Joins a manifest path onto the folder it is relative to, as a repository path without `./`. */
function resolve(base: string, relative: string): string {
	const parts = [...base.split('/'), ...relative.split('/')].filter((part) => part !== '' && part !== '.');
	return parts.join('/');
}

/** True for a path inside the repository: not absolute, and never climbing out with `..`. */
function isRelative(value: string): boolean {
	return !value.startsWith('/') && !value.split('/').includes('..');
}

/** The names directly inside a folder of plugin/, files and folders alike. */
function entriesIn(folder: string): string[] {
	const prefix = `/plugin/${folder === '' ? '' : `${folder}/`}`;
	const names = PLUGIN_FILES.filter((file) => file.startsWith(prefix)).map((file) => file.slice(prefix.length).split('/')[0] as string);
	return [...new Set(names)].sort();
}

/** True when a repository path names a file or a folder holding files. The empty path is the root. */
function exists(repoPath: string): boolean {
	if (repoPath === '') return FILES.length > 0;
	return FILES.some((file) => file === `/${repoPath}` || file.startsWith(`/${repoPath}/`));
}

/** The paths of a tree, made relative to its root folder, mapped to their contents. */
function relativeTree(tree: Record<string, string>, root: string): Record<string, string> {
	return Object.fromEntries(Object.entries(tree).map(([file, text]) => [file.slice(root.length), text]));
}

type Json = Record<string, unknown>;

function read(file: string): Json {
	const source = SOURCES[`/${file}`];
	if (source === undefined) throw new Error(`${file} is missing`);
	return JSON.parse(source) as Json;
}

/** Reads a dotted path such as `plugins.0.version` out of parsed JSON. */
function at(json: Json, key: string): unknown {
	return key.split('.').reduce<unknown>((value, part) => (value as Record<string, unknown> | undefined)?.[part], json);
}

interface Manifest {
	file: string;
	/** The folder the manifest's paths are relative to: the plugin root or the repository root. */
	base: string;
	/** Dotted paths that must hold the package name. */
	names: string[];
	/** Dotted paths that must hold the package version. */
	versions: string[];
	/** Dotted paths that hold a plugin root, which must hold no package.json or lockfile. */
	pluginRoots: string[];
	/** Dotted paths that must point at the skills folder in the plugin root. */
	skills: string[];
}

const MANIFESTS: Manifest[] = [
	{
		file: '.claude-plugin/marketplace.json',
		base: '',
		names: ['name', 'plugins.0.name'],
		versions: ['plugins.0.version'],
		pluginRoots: ['plugins.0.source'],
		skills: []
	},
	{
		file: '.agents/plugins/marketplace.json',
		base: '',
		names: ['name', 'plugins.0.name'],
		versions: [],
		pluginRoots: ['plugins.0.source.path'],
		skills: []
	},
	{
		file: '.cursor-plugin/marketplace.json',
		base: '',
		names: ['name', 'plugins.0.name'],
		versions: ['plugins.0.version'],
		pluginRoots: ['plugins.0.source'],
		skills: []
	},
	{
		file: 'gemini-extension.json',
		base: '',
		names: ['name'],
		versions: ['version'],
		pluginRoots: [],
		skills: []
	},
	{
		file: 'plugin/.claude-plugin/plugin.json',
		base: 'plugin',
		names: ['name'],
		versions: ['version'],
		pluginRoots: [],
		skills: []
	},
	{
		file: 'plugin/.cursor-plugin/plugin.json',
		base: 'plugin',
		names: ['name'],
		versions: ['version'],
		pluginRoots: [],
		skills: ['skills']
	},
	{
		file: 'plugin/.codex-plugin/plugin.json',
		base: 'plugin',
		names: ['name'],
		versions: ['version'],
		pluginRoots: [],
		skills: ['skills']
	}
];

describe('plugin manifests', () => {
	it('checks every manifest in the repository', () => {
		expect(Object.keys(SOURCES).sort()).toEqual(MANIFESTS.map((manifest) => `/${manifest.file}`).sort());
	});

	it.each(MANIFESTS)('$file carries the package name and version', (manifest) => {
		const json = read(manifest.file);
		for (const key of manifest.names) expect(at(json, key), `${manifest.file} ${key}`).toBe(packageJson.name);
		for (const key of manifest.versions) expect(at(json, key), `${manifest.file} ${key}`).toBe(packageJson.version);
	});

	it.each(MANIFESTS)('$file points only at paths that exist', (manifest) => {
		const json = read(manifest.file);
		for (const key of [...manifest.pluginRoots, ...manifest.skills]) {
			const value = at(json, key);
			expect(typeof value, `${manifest.file} ${key}`).toBe('string');
			expect(isRelative(value as string), `${manifest.file} ${key} must be relative`).toBe(true);
			expect(exists(resolve(manifest.base, value as string)), `${manifest.file} ${key}: ${String(value)}`).toBe(true);
		}
	});

	it.each(MANIFESTS.filter((manifest) => manifest.skills.length > 0))('$file points at the skills folder', (manifest) => {
		const json = read(manifest.file);
		for (const key of manifest.skills) expect(resolve(manifest.base, at(json, key) as string), `${manifest.file} ${key}`).toBe('plugin/skills');
	});

	it('lists one plugin in each marketplace, served from plugin/', () => {
		for (const manifest of MANIFESTS.filter((entry) => entry.pluginRoots.length > 0)) {
			const json = read(manifest.file);
			expect((json.plugins as unknown[]).length, manifest.file).toBe(1);
			for (const key of manifest.pluginRoots) expect(resolve('', at(json, key) as string), `${manifest.file} ${key}`).toBe('plugin');
		}
	});

	it('serves the Codex plugin from the local folder, which Codex copies, not from a URL it would clone', () => {
		expect(at(read('.agents/plugins/marketplace.json'), 'plugins.0.source.source')).toBe('local');
	});

	it('holds only the manifests and the one skill in the plugin root: no hooks, MCP servers, agents or commands', () => {
		expect(entriesIn('')).toEqual(['.claude-plugin', '.codex-plugin', '.cursor-plugin', 'skills']);
		expect(entriesIn('skills')).toEqual(['glasslikeui']);
		expect(entriesIn('.claude-plugin')).toEqual(['plugin.json']);
		expect(entriesIn('.codex-plugin')).toEqual(['plugin.json']);
		expect(entriesIn('.cursor-plugin')).toEqual(['plugin.json']);
	});

	it('keeps package.json and lockfiles out of the plugin root, so no assistant installs packages with it', () => {
		const offenders = PLUGIN_FILES.filter((file) => PACKAGE_FILES.includes(file.split('/').pop() as string));
		expect(PLUGIN_FILES.length).toBeGreaterThan(0);
		expect(offenders).toEqual([]);
	});

	it('gives every manifest the same description where it has one', () => {
		const description = read('plugin/.claude-plugin/plugin.json').description;
		expect(typeof description).toBe('string');
		for (const file of ['plugin/.cursor-plugin/plugin.json', 'plugin/.codex-plugin/plugin.json', 'gemini-extension.json']) {
			expect(read(file).description, file).toBe(description);
		}
		for (const file of ['.claude-plugin/marketplace.json', '.cursor-plugin/marketplace.json']) {
			expect(at(read(file), 'plugins.0.description'), file).toBe(description);
		}
	});

	it('finds the skill where every manifest looks for it', () => {
		expect(FILES).toContain(SKILL);
		expect(SKILL_TREE[SKILL]).toMatch(new RegExp(`^---\\nname: ${packageJson.name}\\n`));
	});

	it('has an up to date copy of the skill in the plugin root', () => {
		// Run `npm run skill:plugin` to rewrite it after editing skills/glasslikeui.
		const skill = relativeTree(SKILL_TREE, '/skills/glasslikeui/');
		expect(Object.keys(skill).length).toBeGreaterThan(10);
		expect(relativeTree(PLUGIN_SKILL_TREE, '/plugin/skills/glasslikeui/')).toEqual(skill);
	});

	it('keeps the plugin folder and the manifests out of the npm package', () => {
		for (const manifest of MANIFESTS) {
			const top = manifest.file.split('/')[0] as string;
			expect(packageJson.files, manifest.file).not.toContain(top);
		}
		expect(packageJson.files).toContain('skills');
	});
});

describe('plugin manifest checks on planted data', () => {
	it('reads nested keys and array indexes', () => {
		expect(at({ plugins: [{ version: '1.0.0' }] }, 'plugins.0.version')).toBe('1.0.0');
		expect(at({ a: { b: 'c' } }, 'a.b')).toBe('c');
		expect(at({ a: {} }, 'a.b.c')).toBeUndefined();
	});

	it('accepts paths inside the repository and refuses the rest', () => {
		expect(isRelative('./plugin')).toBe(true);
		expect(isRelative('plugin')).toBe(true);
		expect(isRelative('/plugin')).toBe(false);
		expect(isRelative('../plugin')).toBe(false);
		expect(isRelative('./a/../../b')).toBe(false);
	});

	it('resolves manifest paths against their folder', () => {
		expect(resolve('', './')).toBe('');
		expect(resolve('', './plugin')).toBe('plugin');
		expect(resolve('plugin', './skills/')).toBe('plugin/skills');
	});

	it('finds files and folders, and not paths that are missing', () => {
		expect(exists('')).toBe(true);
		expect(exists('skills')).toBe(true);
		expect(exists('plugin/skills')).toBe(true);
		expect(exists('skills/glasslikeui/SKILL.md')).toBe(true);
		expect(exists('skill')).toBe(false);
		expect(exists('skills/glass')).toBe(false);
	});
});
