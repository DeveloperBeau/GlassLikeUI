import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import packageJson from '../package.json';

// The repository doubles as a plugin, extension and marketplace for coding assistants, so the agent
// skill in skills/glasslikeui installs with one command. Each tool reads its own manifest. These
// checks keep every manifest on the package's name and version, so a release that bumps
// package.json and forgets a manifest fails here, and keep every path a manifest names real.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = 'skills/glasslikeui';

type Json = Record<string, unknown>;

function read(file: string): Json {
	return JSON.parse(readFileSync(path.join(ROOT, file), 'utf8')) as Json;
}

/** Reads a dotted path such as `plugins.0.version` out of parsed JSON. */
function at(json: Json, key: string): unknown {
	return key.split('.').reduce<unknown>((value, part) => (value as Record<string, unknown> | undefined)?.[part], json);
}

interface Manifest {
	file: string;
	/** Dotted paths that must hold the package name. */
	names: string[];
	/** Dotted paths that must hold the package version. */
	versions: string[];
	/** Dotted paths that hold a path into the repository, relative to the repository root. */
	paths: string[];
	/** Dotted paths that must point at the skills folder. */
	skills: string[];
}

const MANIFESTS: Manifest[] = [
	{
		file: '.claude-plugin/plugin.json',
		names: ['name'],
		versions: ['version'],
		paths: [],
		skills: []
	},
	{
		file: '.claude-plugin/marketplace.json',
		names: ['name', 'plugins.0.name'],
		versions: ['plugins.0.version'],
		paths: ['plugins.0.source'],
		skills: []
	},
	{
		file: '.cursor-plugin/plugin.json',
		names: ['name'],
		versions: ['version'],
		paths: [],
		skills: ['skills']
	},
	{
		file: '.codex-plugin/plugin.json',
		names: ['name'],
		versions: ['version'],
		paths: [],
		skills: ['skills']
	},
	{
		file: '.agents/plugins/marketplace.json',
		names: ['name', 'plugins.0.name'],
		versions: [],
		paths: ['plugins.0.source.url'],
		skills: []
	},
	{
		file: 'gemini-extension.json',
		names: ['name'],
		versions: ['version'],
		paths: [],
		skills: []
	}
];

describe('plugin manifests', () => {
	it.each(MANIFESTS)('$file carries the package name and version', (manifest) => {
		const json = read(manifest.file);
		for (const key of manifest.names) expect(at(json, key), `${manifest.file} ${key}`).toBe(packageJson.name);
		for (const key of manifest.versions) expect(at(json, key), `${manifest.file} ${key}`).toBe(packageJson.version);
	});

	it.each(MANIFESTS)('$file points only at paths that exist', (manifest) => {
		const json = read(manifest.file);
		for (const key of [...manifest.paths, ...manifest.skills]) {
			const value = at(json, key);
			expect(typeof value, `${manifest.file} ${key}`).toBe('string');
			expect(value as string, `${manifest.file} ${key} must be relative`).toMatch(/^\.\//);
			expect(existsSync(path.join(ROOT, value as string)), `${manifest.file} ${key}: ${String(value)}`).toBe(true);
		}
	});

	it.each(MANIFESTS.filter((manifest) => manifest.skills.length > 0))('$file points at the skills folder', (manifest) => {
		const json = read(manifest.file);
		for (const key of manifest.skills) {
			const value = at(json, key) as string;
			expect(path.posix.normalize(value).replace(/\/$/, ''), `${manifest.file} ${key}`).toBe('skills');
		}
	});

	it('lists one plugin in each marketplace, served from the repository root', () => {
		const claude = read('.claude-plugin/marketplace.json');
		expect((claude.plugins as unknown[]).length).toBe(1);
		expect(at(claude, 'plugins.0.source')).toBe('./');
		const codex = read('.agents/plugins/marketplace.json');
		expect((codex.plugins as unknown[]).length).toBe(1);
		expect(at(codex, 'plugins.0.source.url')).toBe('./');
	});

	it('gives every manifest the same description where it has one', () => {
		const description = read('.claude-plugin/plugin.json').description;
		expect(typeof description).toBe('string');
		for (const file of ['.cursor-plugin/plugin.json', '.codex-plugin/plugin.json', 'gemini-extension.json']) {
			expect(read(file).description, file).toBe(description);
		}
	});

	it('finds the skill where every manifest looks for it', () => {
		expect(statSync(path.join(ROOT, SKILL)).isDirectory()).toBe(true);
		const skill = readFileSync(path.join(ROOT, SKILL, 'SKILL.md'), 'utf8');
		expect(skill).toMatch(new RegExp(`^---\\nname: ${packageJson.name}\\n`));
	});

	it('keeps the manifests out of the npm package', () => {
		for (const manifest of MANIFESTS) {
			const top = manifest.file.split('/')[0] as string;
			expect(packageJson.files, manifest.file).not.toContain(top);
		}
	});
});

describe('plugin manifest checks on planted data', () => {
	it('reads nested keys and array indexes', () => {
		expect(at({ plugins: [{ version: '1.0.0' }] }, 'plugins.0.version')).toBe('1.0.0');
		expect(at({ a: { b: 'c' } }, 'a.b')).toBe('c');
		expect(at({ a: {} }, 'a.b.c')).toBeUndefined();
	});
});
