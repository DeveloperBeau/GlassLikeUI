# Test layout

The gate, from the repository root after `npm ci`, is `npx svelte-check --tsconfig ./tsconfig.json`, `npm run test:coverage`, `npm run test:mutation` and `npm run package`. The CI workflow in `.github/workflows/ci.yml` runs the same steps on every pull request and uploads the mutation report. The publish workflow runs `npm test` again before it publishes a tag.

## Unit tests

All tests live in `__tests__/` at the repo root, outside `src/lib`, so none of them ship. They are grouped to match the code they cover:

- `__tests__/actions/`, `__tests__/constants/` and `__tests__/icons/` test the TypeScript modules. These are the tests the mutation run uses.
- `__tests__/components/` renders the components with Testing Library in jsdom.
- `__tests__/wrappers/` holds small Svelte components that pass snippets and bindings, so components that use Svelte 5 runes can be rendered under test.
- `__tests__/helpers/` holds test-only code: colour and contrast maths, and readers for the compiled component CSS and its cascade. Layering and contrast are asserted on the compiled CSS, because jsdom does not paint.
- `__tests__/architecture/` holds the architecture check. See [Dependency rings](rings.md).
- `__tests__/publicSurface.test.ts` checks that internals stay off the public barrel. `__tests__/smoke.test.ts` checks the barrel exports the core components.

`vitest.config.ts` runs everything under `__tests__/` in jsdom with the Svelte plugin, and `src/lib/test-setup.ts` adds the jest-dom matchers and cleans up after each test.

Coverage covers `src/lib`, minus the `index.ts` barrels. Its thresholds in `vitest.config.ts` are a ratchet set just under the current numbers.

## Fuzz tests

`fast-check` properties live beside the example-based cases, in a `describe` block whose name carries the seed. Each states the invariant it protects, typically one guarding false positives and one guarding false negatives. Every property passes its seed to `fc.assert`.

## Mutation tests

Stryker mutates the TypeScript modules and runs the Node-friendly tests against each mutant. See [Stryker](stryker.md).
