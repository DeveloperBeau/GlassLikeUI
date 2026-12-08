# Engineering standards

These are the rules every change to GlassLikeUI meets. A pull request that breaks one names the rule and the reason in its body.

## What belongs in the library

- A component belongs here only if it mirrors a native iOS 26 Liquid Glass control or material. It is named after its SwiftUI counterpart where one exists (`HStack`, `Toggle`, `Sheet`) and follows the Apple Human Interface Guidelines for that control.
- Composites belong in the consumer site. A site header, a pricing card or a project menu is built from library parts in the site that needs it, not added here.
- Actions, constants and icons exist to serve the components. A helper with no component behind it does not belong.
- The only runtime dependency is the `svelte` peer dependency. A new dependency of any kind needs the owner's approval first.

## Public API and versioning

- The public surface is everything exported from `src/lib/index.ts`, the CSS files in the `exports` map of `package.json`, the CSS custom properties, class names and `data-*` attributes the README documents, and each component's props and events.
- Keep the surface small. Internals stay off the barrel, and `__tests__/publicSurface.test.ts` checks the ones that must.
- Versions follow semver.
  - Patch: a fix that changes no API.
  - Minor: something added, such as a component, prop, variant, token or export.
  - Major: something removed or renamed, or a default that behaves differently.
- A change to an existing default look or behaviour is opt-in through a new prop or variant. When a default must change anyway, the CHANGELOG lists it under "Visible change" and UPGRADING.md says what to check.
- API names follow the Swift API Design Guidelines: clear at the point of use, booleans read as assertions. Every public declaration has a one sentence doc comment.
- Every new public component, prop, type or token is exported from `src/lib/index.ts` where it is code, and documented in README.md.

## Accessibility

- Every control has the correct ARIA role and the keyboard pattern from the WAI-ARIA Authoring Practices.
- Every interactive control has an accessible name.
- Focus is shown with the library's shared focus ring.
- Every component honours `prefers-reduced-motion`, `prefers-reduced-transparency` and `prefers-contrast: more`, and the `data-*` fallbacks that `syncAccessibilityPreferences` writes.
- Text contrast is at least 4.5:1 against the surface it sits on, in both themes.

## Testing

- Every behaviour has unit tests with Vitest and Testing Library. Each covers the success case, the failure case and developer misuse.
- Logic with inputs worth generating has seeded `fast-check` fuzz tests that check both directions: bad input is never accepted, and good input is never rejected.
- Decision logic lives in TypeScript modules, because Stryker cannot mutate `.svelte` files. The component wires the module in.
- Coverage thresholds in `vitest.config.ts` and the mutation break threshold in `stryker.config.json` are ratchets. A change may raise them and never lowers them.
- A surviving mutant in changed code is killed by a new test or explained in the pull request.
- Every bug fix ships with a test that fails without the fix.
- Styling and layering are asserted on the compiled CSS, because jsdom does not paint.
- Tests never assert on a value they produced by calling the code under test. Every wait is bounded. A flaky test is a defect.

The gate, from the repo root after `npm ci`:

```sh
npx svelte-check --tsconfig ./tsconfig.json
npm run test:coverage
npm run test:ssr
npm run test:mutation
npm run package
REQUIRE_DIST=1 npx vitest run __tests__/package
```

CI runs the same steps on every pull request. See [Test layout](Documentation/Architecture/test-layout.md).

## Architecture

- `src/lib` is split into dependency rings. A file imports only its own ring or an inner one.
- Every file under `src/lib` sits in a ring, including the Vitest setup, which is in the outermost ring. A new folder fails the architecture test until it is placed on purpose.
- `src/lib` holds only `.ts`, `.svelte` and `.css` files, because `svelte-package` ships all of it. Tests live in the root `__tests__` folder. The one exception is `src/lib/test-setup.ts`, which ships today as an open owner call.
- See [Dependency rings](Documentation/Architecture/rings.md).

## Documentation

- `Documentation/Architecture/` has one page per subsystem, describing the code as it is today, with a README index. A change that moves a folder, a test or a config updates its page in the same pull request.
- `skills/glasslikeui` is the agent skill to edit. `plugin/skills/glasslikeui` is a copy for the plugin installs: run `npm run skill:plugin` after editing the skill, and a test fails while the copy is stale.
- Plans and drafts never go in the repo. Repo files hold no absolute paths, user names or machine names.
- Write short plain sentences. Do not use semicolons or em dashes. Comments say why, not what changed.

## Pull requests

- Branch from `release`, the default branch. Merge `release` into the branch when it moves. Do not rebase a pushed branch or force-push.
- Commit titles use conventional commits, such as `feat(sheet): add closePlacement`.
- A feature or fix pull request does not bump the version. It adds its entries under `## Unreleased` at the top of CHANGELOG.md.
- The body has a summary, behaviour notes, the gate results with the coverage and mutation numbers, and any owner calls.
- CI must be green. Only the owner merges.

## Release flow

1. Open a release pull request. It sets the version in `package.json` and `package-lock.json`, and in the agent skill plugin manifests (`plugin/.claude-plugin/plugin.json`, the plugin entries in `.claude-plugin/marketplace.json` and `.cursor-plugin/marketplace.json`, `plugin/.cursor-plugin/plugin.json`, `plugin/.codex-plugin/plugin.json` and `gemini-extension.json`), which `__tests__/pluginManifests.test.ts` checks against `package.json`. It renames `## Unreleased` in CHANGELOG.md to the version, and adds an UPGRADING.md section when anything visible changed. It records whether the website's `glasslikeui` pin moves with this release.
2. The owner reviews and merges it.
3. The owner tags the merge commit on `release` as `vX.Y.Z` and pushes the tag. The `Publish` workflow runs the tests and publishes the package to npm.
4. The owner creates the GitHub release for that tag, with the version's CHANGELOG section as its notes.

Only the owner tags, publishes or creates a release.
