/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
// import.meta.glob leaves out the file that calls it, so this file reads itself.
import self from './noEmDash.test.ts?raw';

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
const EM_DASH = String.fromCharCode(0x2014);

describe('em dashes', () => {
	it('reads the files it means to', () => {
		expect(Object.keys(FILES)).toContain('/src/lib/styles/glasslikeui.css');
		expect(Object.keys(FILES)).toContain('/README.md');
		expect(Object.keys(FILES).length).toBeGreaterThan(100);
	});

	it('reads itself too', () => {
		expect(self).toContain('fromCharCode(0x2014)');
	});

	it('appear in no file', () => {
		const found = Object.entries({ ...FILES, '/__tests__/architecture/noEmDash.test.ts': self })
			.filter(([, text]) => text.includes(EM_DASH))
			.map(([path]) => path);
		expect(found).toEqual([]);
	});
});
