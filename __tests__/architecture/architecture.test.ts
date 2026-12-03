/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { findLayerViolations } from '../../scripts/architecture/findLayerViolations';
import type { LayerViolation } from '../../scripts/architecture/LayerViolation';
import type { SourceFile } from '../../scripts/architecture/SourceFile';

// Composition root of the architecture check: all file reading lives here, the rules stay
// pure. The glob is expanded on every run, so a new file or folder is always scanned.
const RAW_SOURCES: Record<string, string> = import.meta.glob('/src/lib/**/*.{ts,js,svelte,css}', {
	query: '?raw',
	import: 'default',
	eager: true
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
