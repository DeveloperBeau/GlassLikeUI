/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';

/**
 * The library's writing rules ban em dashes, in code comments as much as in
 * the docs. This reads every source, test and document in the repository.
 */
const FILES: Record<string, string> = import.meta.glob(
	[
		'/src/**/*.{ts,svelte,css}',
		'/__tests__/**/*.{ts,svelte,mjs}',
		'/scripts/**/*.ts',
		'/skills/**/*.md',
		'/Documentation/**/*.md',
		'/*.md',
		'/llms.txt'
	],
	{ query: '?raw', import: 'default', eager: true }
);

// Spelled as an escape, so this file does not hold one itself.
const EM_DASH = '—';

describe('em dashes', () => {
	it('reads the files it means to', () => {
		expect(Object.keys(FILES)).toContain('/src/lib/styles/glasslikeui.css');
		expect(Object.keys(FILES)).toContain('/README.md');
		expect(Object.keys(FILES).length).toBeGreaterThan(100);
	});

	it('appear in no file', () => {
		const found = Object.entries(FILES)
			.filter(([, text]) => text.includes(EM_DASH))
			.map(([path]) => path);
		expect(found).toEqual([]);
	});
});
