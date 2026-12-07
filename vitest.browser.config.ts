import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { playwright } from '@vitest/browser-playwright';
import type { BrowserCommandContext } from 'vitest/node';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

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
		browser: {
			commands: {
				/**
				 * Real mouse input through Playwright, in coordinates of the page
				 * under test, for what synthetic events cannot show, such as a
				 * press dragged off a button.
				 */
				async mouse(context: BrowserCommandContext, steps: ([string, number?, number?])[]) {
					const frame = await (await context.frame()).frameElement();
					const origin = (await frame.boundingBox()) ?? { x: 0, y: 0 };
					const { mouse } = context.page;
					for (const [kind, a = 0, b = 0] of steps) {
						if (kind === 'move') await mouse.move(origin.x + a, origin.y + b);
						else if (kind === 'down') await mouse.down();
						else if (kind === 'up') await mouse.up();
						else await new Promise((resolve) => setTimeout(resolve, a));
					}
				}
			},
			enabled: true,
			headless: true,
			provider: playwright(),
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
