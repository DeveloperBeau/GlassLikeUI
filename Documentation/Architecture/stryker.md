# Stryker

Mutation testing is `npm run test:mutation`. It uses `@stryker-mutator/vitest-runner` with `stryker.config.json` and `vitest.mutation.config.ts`.

## What is mutated

Stryker cannot instrument `.svelte` files. The mutate list is the plain TypeScript that holds the logic worth proving:

- `src/lib/actions/*.ts`
- `src/lib/constants/*.ts`
- `src/lib/icons/index.ts`
- `scripts/architecture/findLayerViolations.ts`

Decisions that a component makes are kept in these modules so they are mutated. For example, `Sheet` keeps its close, key and initial detent decisions in `src/lib/actions/sheetLogic.ts`.

The type-only files in `scripts/architecture/` are not listed, because they hold no code to mutate.

The break threshold in `stryker.config.json` is a ratchet just under the achieved score.

## Why the mutation config is separate

`vitest.mutation.config.ts` runs without the Svelte plugin, so each mutant is fast and the Stryker child process does not hit a Vite dependency optimisation failure. It keeps jsdom, because the actions need a DOM. Its include list is the test folders that need no Svelte compiler: `__tests__/actions/`, `__tests__/constants/`, `__tests__/icons/` and `__tests__/architecture/`. A new test in one of those folders is picked up with no config edit. The architecture test reads the real `src/lib` through a raw `import.meta.glob`, which needs no Svelte plugin, so it runs in the mutation config too.

## Scoped runs

To check one file while working, pass it on the command line:

```sh
npx stryker run --mutate src/lib/actions/sheetLogic.ts
```

The thresholds still apply to that file alone. Run the full `npm run test:mutation` before opening a pull request.
