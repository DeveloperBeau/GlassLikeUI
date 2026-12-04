import type { LayerViolation } from './LayerViolation';
import type { Ring } from './Ring';
import type { SourceFile } from './SourceFile';

// A path ending in '/' owns that folder and everything in it. Any other path owns one file.
type RingDefinition = {
	ring: Ring;
	owns: readonly string[];
};

// Built per call so every value is a run-time value, which Stryker can mutate reliably.
// Listed from innermost to outermost, so a ring's position is its rank.
function ringTable(): readonly RingDefinition[] {
	return [
		{ ring: 'tokens', owns: ['src/lib/constants/', 'src/lib/icons/', 'src/lib/styles/'] },
		{ ring: 'behaviour', owns: ['src/lib/actions/'] },
		{
			ring: 'primitives',
			owns: ['src/lib/components/glass/', 'src/lib/components/layout/', 'src/lib/components/media/']
		},
		{
			ring: 'controls',
			owns: [
				'src/lib/components/interactive/',
				'src/lib/components/list/',
				'src/lib/components/menu/',
				'src/lib/components/navigation/',
				'src/lib/components/typography/',
				'src/lib/components/toolbar/',
				'src/lib/components/dialog/'
			]
		},
		{ ring: 'surface', owns: ['src/lib/index.ts', 'src/lib/components/index.ts'] },
		// The Vitest setup. Outermost, so no library file may import it.
		{ ring: 'test-support', owns: ['src/lib/test-setup.ts'] }
	];
}

function owns(entry: string, path: string): boolean {
	if (!entry.endsWith('/')) return path === entry;
	return path.startsWith(entry) || path === entry.slice(0, -1);
}

// Tests live in the root __tests__ folder. svelte-package ships everything in src/lib, so a
// test file or folder there would be published.
function isTestFile(path: string): boolean {
	return /(?:^|\/)__tests__\/|\.(?:test|spec)\.[^/]*$/.test(path);
}

// The only kinds of file the package is built from.
function hasKnownExtension(path: string): boolean {
	return /\.(?:ts|svelte|css)$/.test(path);
}

/** The rank of the ring that owns the path (0 is innermost), or -1 when no ring owns it. */
function ringRank(rings: readonly RingDefinition[], path: string): number {
	if (isTestFile(path)) return -1;
	return rings.findIndex((definition) => definition.owns.some((entry) => owns(entry, path)));
}

// The text is the specifier as written, or for a non-literal call the first line of the call,
// which is what a reader needs to find it.
type ImportUse = { literal: boolean; index: number; text: string };

function importUses(contents: string): ImportUse[] {
	// A statement may open a line or follow ';', a block comment or a script tag. Comments are
	// allowed among the bindings. A line comment must take its newline, which keeps each piece
	// of the clause matchable one way only. A CSS @import is read the same way.
	// Fresh patterns per call: the g flag keeps state on a shared regex.
	const literals = [
		/(?:^|;|\*\/|<script\b[^\n]*?>)[ \t]*(?:import|export)\b(?:[\p{ID_Continue}\s{},*$]|\/\*(?:[^*]|\*(?!\/))*\*\/|\/\/[^\n]*\n)*?\bfrom\s*(['"])(.+?)\1/gmu,
		/(?:^|;|\*\/|<script\b[^\n]*?>)[ \t]*import\s*(['"])(.+?)\1/gm,
		/@import\s+(?:url\(\s*)?(['"])(.+?)\1/g
	];
	const found: ImportUse[] = [];
	for (const pattern of literals) {
		for (const match of contents.matchAll(pattern)) {
			found.push({ literal: true, index: match.index, text: match[2] as string });
		}
	}
	// A dynamic import is literal only when its first argument is one quoted string followed by
	// ',' or ')'. A Vite glob is never read: the package is built by consumers' own bundlers.
	const dynamic = /\bimport\s*\(\s*(?:(['"])([^'"\n]+)\1\s*(?=[,)]))?|\bimport\s*\.\s*meta\s*\.\s*glob\b/g;
	for (const match of contents.matchAll(dynamic)) {
		const index = match.index;
		const literal = match[2];
		found.push(
			literal === undefined
				? { literal: false, index, text: contents.slice(index).split('\n')[0]!.trimEnd() }
				: { literal: true, index, text: literal }
		);
	}
	return found.sort((a, b) => a.index - b.index);
}

function lineAt(contents: string, index: number): number {
	return contents.slice(0, index).split('\n').length;
}

// Joins a path onto a folder. A '..' above the repo root is kept, so the result lands in no
// ring and is reported.
function normalise(folder: readonly string[], path: string): string {
	const parts = [...folder];
	for (const part of path.split('/')) {
		if (part === '..' && parts.length > 0 && parts.at(-1) !== '..') parts.pop();
		else if (part !== '.' && part !== '') parts.push(part);
	}
	return parts.join('/');
}

// A package specifier ('svelte', 'svelte/motion') returns null and is not checked.
function resolveSpecifier(importer: string, specifier: string): string | null {
	if (specifier === '$lib' || specifier.startsWith('$lib/')) {
		return normalise(['src', 'lib'], specifier.slice(4));
	}
	if (specifier.startsWith('/')) return normalise([], specifier);
	if (!/^\.\.?(?:\/|$)/.test(specifier)) return null;
	return normalise(importer.split('/').slice(0, -1), specifier);
}

// Picks the scanned file an import points at. When none matches, the path as written is kept.
function resolveToScannedFile(scanned: ReadonlySet<string>, path: string): string {
	const candidates = [
		path,
		`${path}.ts`,
		`${path}.svelte`,
		`${path}/index.ts`,
		`${path.replace(/\.js$/, '')}.ts`
	];
	return candidates.find((candidate) => scanned.has(candidate)) ?? path;
}

// Sorted by path with the default code unit order. Files that share a path keep input order.
function orderByPath(files: readonly SourceFile[]): SourceFile[] {
	const paths = [...new Set(files.map((file) => file.path))].sort();
	return paths.flatMap((path) => files.filter((file) => file.path === path));
}

/**
 * Lists every broken rule, ordered by file path, then imports in source order. Each file gives
 * at most one of test-file, unclassified-file and unknown-extension, in that order, and only a
 * file with none of them has its imports read. An empty scan is reported, so it never passes.
 */
export function findLayerViolations(files: readonly SourceFile[]): LayerViolation[] {
	if (files.length === 0) return [{ kind: 'empty-scan' }];
	const rings = ringTable();
	const scanned = new Set(files.map((file) => file.path));
	const violations: LayerViolation[] = [];
	for (const { path: file, contents } of orderByPath(files)) {
		if (isTestFile(file)) {
			violations.push({ kind: 'test-file', file });
			continue;
		}
		const fromRank = ringRank(rings, file);
		if (fromRank === -1) {
			violations.push({ kind: 'unclassified-file', file });
			continue;
		}
		if (!hasKnownExtension(file)) {
			violations.push({ kind: 'unknown-extension', file });
			continue;
		}
		for (const use of importUses(contents)) {
			if (!use.literal) {
				violations.push({
					kind: 'non-literal-import',
					file,
					line: lineAt(contents, use.index),
					call: use.text
				});
				continue;
			}
			const resolved = resolveSpecifier(file, use.text);
			if (resolved === null) continue;
			const target = resolveToScannedFile(scanned, resolved);
			const toRank = ringRank(rings, target);
			if (toRank === -1) {
				violations.push({ kind: 'unclassified-import', file, specifier: use.text, target });
			} else if (toRank > fromRank) {
				violations.push({
					kind: 'outward-import',
					file,
					specifier: use.text,
					target,
					fromRing: (rings[fromRank] as RingDefinition).ring,
					toRing: (rings[toRank] as RingDefinition).ring
				});
			}
		}
	}
	return violations;
}
