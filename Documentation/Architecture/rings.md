# Dependency rings

Every file under `src/lib` sits in one of six rings. A file may import only files in its own ring or an inner ring. An import into an outer ring is a violation.

## Rings today

| Rank | Ring | Paths | What it holds |
| --- | --- | --- | --- |
| 0 | tokens | `src/lib/constants/`, `src/lib/icons/`, `src/lib/styles/` | Design tokens as TypeScript constants, the icon registry, and the shipped CSS files. Plain data with no behaviour. |
| 1 | behaviour | `src/lib/actions/` | Svelte actions and the pure TypeScript logic behind them, such as `dragSnapMath.ts` and `sheetLogic.ts`. No markup. |
| 2 | primitives | `src/lib/components/glass/`, `src/lib/components/layout/`, `src/lib/components/media/` | The glass material, the stacks and grids, and `SymbolImage`. The parts every control is built from. |
| 3 | controls | `src/lib/components/interactive/`, `src/lib/components/list/`, `src/lib/components/menu/`, `src/lib/components/navigation/`, `src/lib/components/typography/`, `src/lib/components/toolbar/`, `src/lib/components/dialog/` | The controls a consumer places on a page: buttons, toggles, tab views, lists, menus, navigation bars, text and labels. |
| 4 | surface | `src/lib/index.ts`, `src/lib/components/index.ts` | The public barrels. They import every ring and nothing imports them. |
| 5 | test-support | `src/lib/test-setup.ts` | The global Vitest setup. Outermost, so no library file may import it. |

`components/toolbar/` and `components/dialog/` are placed in controls before any component lives there. A ring may own a folder that does not exist yet, so the components that will fill them pass whichever order they land in.

A folder's own `index.ts` barrel sits in that folder's ring. `src/lib/components/index.ts` is the exception: it re-exports every component group, so it sits in surface with the root barrel.

A control may use a primitive. `List` and `TabView` are built on `Glass`, and `NavigationBar` and `ListRow` lay out with `HStack`. A primitive may not use a control, so the glass material never depends on a button. Controls may import each other, and so may primitives.

`src/lib/test-setup.ts` is the global Vitest setup, and the only test code allowed in `src/lib`. Every other test lives in the root `__tests__` folder.

## Packaging note

`svelte-package` copies every file in `src/lib` into `dist`, and `package.json` publishes all of `dist`. So `src/lib/test-setup.ts` ships today as `dist/test-setup.js` and `dist/test-setup.d.ts`. It is not in the `exports` map, so a consumer cannot import it through the package name, but it is in the tarball and it imports `vitest` and `@testing-library`, which are dev dependencies. Moving it out of `src/lib` is an open owner call. This is also why the check scans every file in `src/lib` and allows only the kinds the package is built from.

## What the test checks

`__tests__/architecture/architecture.test.ts` reads every file under `src/lib`, dotfiles included, as raw text, through an eager `import.meta.glob` with `?raw`, and passes them to `findLayerViolations` in `scripts/architecture/`. The test expects no violations. It also checks that the scan found a plausible number of files, including a known file from several rings. It then plants files in copies of the tree and checks that each is reported: a new top-level folder, a `.json`, `.scss`, `.md` and dotfile in placed folders, a test file and a `__tests__` folder, and an import of `Button` in the real `Glass.svelte`. It also checks that every scanned file is a `.ts`, `.svelte` or `.css` file.

`findLayerViolations` is pure: it takes the scanned files and returns the violations. All file reading stays in the test. The glob is expanded on every run, so a new file is always scanned, and the test needs no Node types. The logic lives in `scripts/`, outside `src/lib`, so it is not shipped in the package. It is TypeScript so Stryker mutates it.

It finds `import`, `export ... from`, side-effect `import`, dynamic `import()` and CSS `@import` by regex. A static statement is found at the start of a line, or after `;`, a block comment or a `<script>` tag, and may hold comments among its bindings. Then it resolves each specifier:

- `$lib/x` resolves to `src/lib/x`, and a bare `$lib` to `src/lib`.
- `./`, `../`, `.` and `..` resolve from the importing file's folder.
- A leading `/` resolves from the repo root.
- Anything else, such as `svelte` or `svelte/motion`, is a package and is not checked.

The resolved path is matched against the scanned files. The first candidate that is a scanned file wins: the path as written, then `.ts` and `.svelte` appended, then `/index.ts`, then a `.js` specifier swapped to `.ts`. When none is scanned, the path as written is kept. A ring also owns its folder, so an unresolved `src/lib/actions` is behaviour.

Each file gives at most one of the first three violations, checked in this order. Only a file with none of them has its imports read, and each import gives at most one violation:

- `test-file`: a test file inside `src/lib`, which would be published. That is a file under a `__tests__` folder, or a name with `.test.` or `.spec.` in it.
- `unclassified-file`: a file that no ring covers, such as a file directly in `src/lib`, a file directly in `src/lib/components`, or a file in a new folder.
- `unknown-extension`: a file in a ring that is not `.ts`, `.svelte` or `.css`, such as `.js`, `.json`, `.svg`, `.md`, `.scss` or a dotfile. The package is built only from those three kinds.
- `unclassified-import`: an import that lands where no ring covers. That includes a test file, anything outside `src/lib` (which would not be in the package), and a path that climbs above the repo root.
- `outward-import`: an import into an outer ring.
- `non-literal-import`: a dynamic `import()` whose first argument is not one quoted string, or any `import.meta.glob`. The check never guesses what such a call loads. The package is built by each consumer's bundler, so it does not use Vite globs.
- `empty-scan`: no file was scanned, so the check can never pass on nothing.

Violations are ordered by file path, then by place in the file.

The scan is a regex over the source text, not a parse. A comment that holds `import(` followed by something other than a quoted path is reported too. Reword the comment.

## Placing a new folder

A new folder under `src/lib` or `src/lib/components`, or a new file directly in either, fails the test until it is placed in a ring. Add it to the ring that matches what it may depend on, by editing `ringTable` in `scripts/architecture/findLayerViolations.ts`. Add the path to the ring cases in `__tests__/architecture/findLayerViolations.test.ts`, and update the table above.
