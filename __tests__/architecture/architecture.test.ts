/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { findLayerViolations } from '../../scripts/architecture/findLayerViolations';
import type { LayerViolation } from '../../scripts/architecture/LayerViolation';
import type { SourceFile } from '../../scripts/architecture/SourceFile';

// Composition root of the architecture check: all file reading lives here, the rules stay
// pure. svelte-package ships every file in src/lib, so every file is scanned, dotfiles and
// dot-folders too, which only an exhaustive glob enters. The glob is expanded on every run, so
// a new file or folder is always scanned.
const RAW_SOURCES: Record<string, string> = import.meta.glob(['/src/lib/**/*', '/src/lib/**/.*'], {
	query: '?raw',
	import: 'default',
	eager: true,
	exhaustive: true
});

function readSourceFiles(): SourceFile[] {
	return Object.entries(RAW_SOURCES).map(([path, contents]) => ({
		path: path.replace(/^\//, ''),
		contents
	}));
}

function describeViolation(violation: LayerViolation): string {
	switch (violation.kind) {
		case 'unclassified-file':
			return `${violation.file}: not in any ring, place its folder in a ring`;
		case 'test-file':
			return `${violation.file}: a test file inside src/lib would be published, move it to __tests__`;
		case 'unknown-extension':
			return `${violation.file}: the package is built only from .ts, .svelte and .css files`;
		case 'unclassified-import':
			return `${violation.file}: imports '${violation.specifier}' (${violation.target}), which is in no ring`;
		case 'outward-import':
			return `${violation.file}: imports '${violation.specifier}' (${violation.target}), ${violation.fromRing} ring cannot import ${violation.toRing} ring`;
		case 'non-literal-import':
			return `${violation.file}:${violation.line}: import target cannot be read from the source, so it cannot be checked: ${violation.call}`;
		case 'empty-scan':
			return 'no library source file was scanned';
	}
}

describe('architecture rings on the real source tree', () => {
	const files = readSourceFiles();
	const paths = files.map((file) => file.path);

	it('scans a plausible source tree', () => {
		expect(files.length).toBeGreaterThan(40);
		expect(paths).toContain('src/lib/index.ts');
		expect(paths).toContain('src/lib/components/glass/Glass.svelte');
		expect(paths).toContain('src/lib/actions/sheetLogic.ts');
		expect(paths).toContain('src/lib/styles/glasslikeui.css');
	});

	it('has only inward imports and every file in a ring', () => {
		const violations = findLayerViolations(files);
		expect(violations.map(describeViolation).join('\n')).toBe('');
	});

	it('fails a copy of the tree with a new top-level folder until it is placed in a ring', () => {
		const planted = [...files, { path: 'src/lib/stores/theme.ts', contents: 'export const theme = 1;\n' }];
		expect(findLayerViolations(planted).map(describeViolation)).toEqual([
			'src/lib/stores/theme.ts: not in any ring, place its folder in a ring'
		]);
	});

	it.each([
		['src/lib/actions/data.json', 'unknown-extension'],
		['src/lib/styles/glass.scss', 'unknown-extension'],
		['src/lib/icons/README.md', 'unknown-extension'],
		['src/lib/actions/.DS_Store', 'unknown-extension'],
		['src/lib/actions/.cache/x.json', 'unknown-extension'],
		['src/lib/.hiddendir/h.ts', 'unclassified-file'],
		['src/lib/actions/a.test.ts', 'test-file'],
		['src/lib/components/__tests__/x.ts', 'test-file']
	])('fails a copy of the tree with %s planted in it', (path, kind) => {
		expect(findLayerViolations([...files, { path, contents: '' }])).toEqual([{ kind, file: path }]);
	});

	it('scans every file, whatever its kind', () => {
		const kinds = new Set(paths.map((path) => path.slice(path.lastIndexOf('.'))));
		expect([...kinds].sort()).toEqual(['.css', '.svelte', '.ts']);
		expect(paths).toContain('src/lib/test-setup.ts');
	});

	it('fails a copy of the real Glass with an import of a control', () => {
		const glass = 'src/lib/components/glass/Glass.svelte';
		const planted = files.map((file) =>
			file.path === glass
				? {
						...file,
						contents: file.contents.replace(
							'<script lang="ts">',
							"<script lang=\"ts\">\n\timport Button from '../interactive/Button.svelte';"
						)
					}
				: file
		);
		expect(planted.find((file) => file.path === glass)?.contents).toContain('../interactive/Button.svelte');
		expect(findLayerViolations(planted).map(describeViolation)).toEqual([
			`${glass}: imports '../interactive/Button.svelte' (src/lib/components/interactive/Button.svelte), primitives ring cannot import controls ring`
		]);
	});
});
