# Test layout

The gate, from the repository root after `npm ci`, is `npx svelte-check --tsconfig ./tsconfig.json`, `npm run test:coverage`, `npm run test:ssr`, `npm run test:mutation`, `npm run package` and then `REQUIRE_DIST=1 npx vitest run __tests__/package`. The CI workflow in `.github/workflows/ci.yml` runs the same steps on every pull request and uploads the mutation report. The publish workflow runs `npm test` again before it publishes a tag.

## Unit tests

All tests live in `__tests__/` at the repo root, outside `src/lib`, so none of them ship. The architecture test fails on a test file inside `src/lib`. They are grouped to match the code they cover:

- `__tests__/actions/`, `__tests__/constants/` and `__tests__/icons/` test the TypeScript modules. Which tests the mutation run uses is set out in [Stryker](stryker.md).
- `__tests__/components/` renders the components with Testing Library in jsdom.
- `__tests__/wrappers/` holds small Svelte components that pass snippets and bindings, so components that use Svelte 5 runes can be rendered under test. Wrappers and tests import each component from its own file, never from `src/lib/index.ts` or a components barrel. A barrel loads every component's stylesheet into jsdom, and every computed style and role query then matches all of those rules, which made the component tests several times slower. `__tests__/architecture/barrelImports.test.ts` fails on such an import. Only `smoke.test.ts`, `publicSurface.test.ts` and `agentSkill.test.ts`, which are about the barrel, import it.
- `__tests__/helpers/` holds test-only code: colour and contrast maths, readers for the compiled component CSS and its cascade, and the time limits and setup for DOM fuzz properties (see Fuzz tests). Layering and contrast are asserted on the compiled CSS, because jsdom does not paint.
- `__tests__/architecture/` holds the architecture check (see [Dependency rings](rings.md)) and `gateGlobs.test.ts`, which checks the Stryker and mutation Vitest globs against the real tree (see [Stryker](stryker.md)). `__tests__/helpers/globMatch.ts` reads those globs. `exactVersions.test.ts` checks that every dev dependency and override in `package.json` is pinned to an exact version, and that the `svelte` peer dependency stays a caret range. `.npmrc` sets `save-exact` so npm writes pins.
- `__tests__/package/` checks the JavaScript `npm run package` writes to `dist`, the code consumers run: no ES5 iteration or spread helpers, and `adaptiveTone` imported from `dist` tones a surface again after load, on scroll and when the page size settles. Vitest runs the TypeScript source, so only this sees a build that transpiles too far. It is skipped when there is no `dist`, and it runs against whatever `dist` is there, so run `npm run package` first if an old build is lying around. CI runs it after `npm run package` with `REQUIRE_DIST=1`, which makes a missing `dist` fail.
- `__tests__/publicSurface.test.ts` checks that internals stay off the public barrel. `__tests__/smoke.test.ts` checks the barrel exports the core components.
- `__tests__/agentSkill.test.ts` keeps the shipped agent skill in `skills/glasslikeui/` and `llms.txt` honest: every documented prop, type, default and binding matches the component source, and every component, function, stylesheet, token, `data-*` attribute, link and deprecated name it gives exists. `__tests__/skillExamples/` holds a fixture per Svelte or TypeScript example in the skill, written by `npm run skill:examples` (`__tests__/helpers/writeSkillExamples.mjs`, which needs Node 22.18+ or 23.6+ to run the TypeScript helper directly), so svelte-check compiles every example against the real components. The test fails while a fixture is out of date.

`vitest.config.ts` runs everything under `__tests__/` in jsdom with the Svelte plugin, and `src/lib/test-setup.ts` adds the jest-dom matchers and cleans up after each test. Its time limit per test is `scaledTimeout(250)` from `__tests__/helpers/fuzzBudget.ts`, 15 seconds, not Vitest's 5: on a machine at a load average near 80, component tests that need a quarter of a second of CPU ran out of 5 seconds. Heavier tests pass their own limit (see Fuzz tests).

Packaging note: `src/lib/test-setup.ts` is the one test file in `src/lib`, so it does ship, as `dist/test-setup.js` and `dist/test-setup.d.ts`. It is not in the `exports` map. It imports `vitest` and `@testing-library`, which consumers do not install. Moving it out of `src/lib` is an open owner call. See [Dependency rings](rings.md).

Coverage covers `src/lib`, minus the `index.ts` barrels. Its thresholds in `vitest.config.ts` are a ratchet set just under the current numbers.

## Browser tests

`npm run test:browser` runs `__tests__/browser/*.browser.ts` with `vitest.browser.config.ts` in Chromium, Firefox and WebKit through Playwright, at a 390 by 844 viewport, for what jsdom cannot see: the top layer, clipping, painted geometry and real input. Each file mounts a harness component from the same folder. `__tests__/browser/commands.ts` holds server side commands the tests call through `commands` from `vitest/browser`: `touchDrag` drives one finger with real touch input through the Chromium DevTools protocol, `chromiumAxTree` reads Chromium's accessibility tree, `ariaSnapshot` takes Playwright's ARIA snapshot in any engine, and `mouse` drives real mouse input in any engine, which synthetic events cannot stand in for, such as a press dragged off a button. The first two are Chromium only, so their tests run only there.

## Server rendering tests

`npm run test:ssr` runs `__tests__/ssr/*.ssr.ts` with `vitest.ssr.config.ts`: plain Node with the Svelte server build, no window and no document, as SvelteKit renders a page. It renders every component the public barrel `src/lib/index.ts` exports with `render` from `svelte/server` and fails if one throws or writes `undefined`, `null` or `NaN` into its markup. A table holds the props each one needs, and the test fails when an export has no entry or an entry has no export. The form controls are also checked for their first HTML: labels tied to their controls by `for` and `id`, `aria-describedby`, the live region, the search landmark, the spin button values and the chosen option. Effects and attachments do not run on the server. The `.ssr.ts` suffix keeps these files out of the jsdom, mutation and browser runs. CI runs them after the unit tests.

## Fuzz tests

`fast-check` properties live beside the example-based cases, in a `describe` block whose name carries the seed. Each states the invariant it protects, typically one guarding false positives and one guarding false negatives. Every property passes its seed to `fc.assert`.

A property that renders a component or dispatches DOM events does a fixed amount of work on the CPU, so its wall time grows with the load on the machine. Such a test takes its time limit from `scaledTimeout` in `__tests__/helpers/fuzzBudget.ts`, which scales the time the property was measured to take by a headroom for a busy machine and adds room for a worker the machine stalls, instead of Vitest's 5 second default. A jsdom test that does as much work, such as the first one in `PopoverEscape.test.ts`, uses it too. Before reaching for a longer limit, cut the work that is not part of the property. In jsdom, `getComputedStyle` is the usual cost: it matches every injected component rule, and any change to the DOM throws its answer away. A property that reads only the writing direction runs with the component styles taken out by `detachComponentStyles` from the same helper, and an action that takes the direction as an option is given it.

## Mutation tests

Stryker mutates the TypeScript modules and runs the Node-friendly tests against each mutant. See [Stryker](stryker.md).
