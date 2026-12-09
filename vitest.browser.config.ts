import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { playwright } from '@vitest/browser-playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ariaSnapshot, chromiumAxTree, forcedColors, mouse, touchDrag } from './__tests__/browser/commands';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Real browser tests: what jsdom cannot see, such as the top layer, clipping
 * and painted geometry. They run in Chromium, Firefox and WebKit, the engine
 * behind Safari, where both bugs these tests guard were seen. Files end in
 * .browser.ts, so the jsdom and mutation runs never pick them up.
 */
export default defineConfig({
	plugins: [svelte()],
	test: {
		include: ['__tests__/browser/**/*.browser.ts'],
		// Each test starts with the pointer off the page (see setup.ts).
		setupFiles: ['./__tests__/browser/setup.ts'],
		browser: {
			enabled: true,
			headless: true,
			provider: playwright(),
			commands: { touchDrag, chromiumAxTree, ariaSnapshot, mouse, forcedColors },
			instances: [
				{ browser: 'chromium', viewport: { width: 390, height: 844 } },
				{ browser: 'firefox', viewport: { width: 390, height: 844 } },
				{ browser: 'webkit', viewport: { width: 390, height: 844 } }
			]
		}
	},
	resolve: {
		alias: {
			$lib: path.resolve(__dirname, './src/lib'),
			'$lib/liquidglass': path.resolve(__dirname, './src/lib')
		}
	}
});
