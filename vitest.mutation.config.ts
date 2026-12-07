import { configDefaults, defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { scaledTimeout } from './__tests__/helpers/fuzzBudget';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Config used only by Stryker (see stryker.config.json).
 *
 * Stryker cannot instrument .svelte files, so mutation testing targets the
 * plain-TypeScript logic: actions, constants, the icon registry and the
 * architecture check in scripts/architecture. Those tests
 * need a DOM but not the Svelte compiler, so the plugin is dropped - it keeps
 * each mutant run fast and avoids a dependency-optimisation failure in the
 * Stryker child process.
 */
export default defineConfig({
	test: {
		globals: true,
		environment: 'jsdom',
		setupFiles: ['./src/lib/test-setup.ts'],
		// Stryker runs four workers, often on a busy machine. A test that runs out
		// of Vitest's 5 seconds there fails, and Stryker counts that as a killed
		// mutant, which raised the score with no assertion behind it. The limit
		// matches vitest.config.ts. Stryker's own timeoutMS still ends a mutant
		// that loops for ever.
		testTimeout: scaledTimeout(250),
		// Every test runs under mutation except those that need the Svelte compiler, so a new
		// test folder is picked up with no edit. __tests__/architecture/gateGlobs.test.ts checks
		// that no test left in imports a component.
		include: ['__tests__/**/*.test.ts'],
		exclude: [
			...configDefaults.exclude,
			'__tests__/components/**',
			'__tests__/smoke.test.ts',
			'__tests__/publicSurface.test.ts',
			'__tests__/agentSkill.test.ts'
		]
	},
	resolve: {
		conditions: ['browser'],
		alias: {
			// From 5.4 the real package loads a .svelte file, which needs the plugin. See the stub.
			'@testing-library/svelte': path.resolve(__dirname, './__tests__/helpers/testingLibraryStub.ts'),
			$lib: path.resolve(__dirname, './src/lib'),
			'$lib/liquidglass': path.resolve(__dirname, './src/lib')
		}
	}
});
