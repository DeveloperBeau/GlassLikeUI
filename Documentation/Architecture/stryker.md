# Stryker

Mutation testing is `npm run test:mutation`. It uses `@stryker-mutator/vitest-runner` with `stryker.config.json` and `vitest.mutation.config.ts`.

## What is mutated

Stryker cannot instrument `.svelte` files. The mutate list is every TypeScript file in the package and in `scripts/`:

- `src/lib/**/*.ts`, minus `src/lib/test-setup.ts`
- `scripts/**/*.ts`

A new module is mutated wherever it is added, with no config edit. The `index.ts` barrels and the type-only files in `scripts/architecture/` give no mutants, so listing them costs nothing.

Decisions that a component makes are kept in these modules so they are mutated. For example, `Sheet` keeps its close, key and initial detent decisions in `src/lib/actions/sheetLogic.ts`.

The break threshold in `stryker.config.json` is a ratchet just under the achieved score.

## Why the mutation config is separate

`vitest.mutation.config.ts` runs without the Svelte plugin, so each mutant is fast and the Stryker child process does not hit a Vite dependency optimisation failure. It keeps jsdom, because the actions need a DOM. It includes every `__tests__/**/*.test.ts` and excludes the tests that need the Svelte compiler: the `__tests__/components/` folder, `smoke.test.ts`, `publicSurface.test.ts` and `agentSkill.test.ts`. A test in a new folder is picked up with no config edit. The architecture test reads the real `src/lib` through a raw `import.meta.glob`, which needs no Svelte plugin, so it runs in the mutation config too.

The shared test setup imports `cleanup` from `@testing-library/svelte`. From version 5.4 that package loads a `.svelte` file when it is imported, which cannot load without the plugin. The mutation config aliases the package to `__tests__/helpers/testingLibraryStub.ts`, a no-op `cleanup`, because no test under mutation renders a component.

## Gate globs

`__tests__/architecture/gateGlobs.test.ts` lists the real tree and checks the globs against it:

- the mutate globs match every `.ts` file under `src/lib` and `scripts/` except `src/lib/test-setup.ts`, and nothing else
- the mutation run takes every test outside `__tests__/components/` that imports no component, no Svelte testing library and no barrel that reaches the components, and leaves out every test that does
- a new module in a new or nested folder is mutated, and a test in a new folder runs under mutation

A test outside the components folder that starts to import a component fails the gate test, so add it to the exclude list on purpose.

## Scoped runs

To check one file while working, pass it on the command line:

```sh
npx stryker run --mutate src/lib/actions/sheetLogic.ts
```

The thresholds still apply to that file alone.

## In CI

CI mutates only the lines a change adds or edits. `.github/scripts/mutate-ranges.sh` reads `git diff -U0` against the base a pull request is merged into for the test (the first parent of GitHub's merge commit), or the pushed range on `release`, and turns each added or edited block in `src/lib` and `scripts` TypeScript into a range such as `src/lib/actions/sheetLogic.ts:40-52`. The ranges go to `stryker run --mutate`, comma-separated. Untouched lines, even in a file the change edits, are not mutated again, so the run's cost follows the size of the change. When no logic line changed, the step passes without running Stryker. A range with no mutants, such as a barrel or type-only line, gives a score of NaN, which Stryker passes.

The `break` threshold applies to the changed lines alone, so one surviving mutant in a small change can fail it. Kill it with a test. If it is a true equivalent mutant, mark that line with a `// Stryker disable next-line <mutator>: <reason>` comment instead of lowering the threshold.

`npm run test:mutation` still mutates every module, for a full audit.
