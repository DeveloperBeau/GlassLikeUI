import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Server rendering: every component rendered with svelte/server in plain
 * Node, with no window or document, as SvelteKit renders a page. Files end in
 * .ssr.ts, so the jsdom, mutation and browser runs never pick them up.
 */
export default defineConfig({
	plugins: [svelte()],
	test: {
		environment: 'node',
		include: ['__tests__/ssr/**/*.ssr.ts']
	},
	resolve: {
		// The server build of Svelte, not the browser one the other configs use.
		conditions: ['node'],
		alias: {
			$lib: path.resolve(__dirname, './src/lib')
		}
	}
});
