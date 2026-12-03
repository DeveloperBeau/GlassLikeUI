# Dependency rings

The code under `src/lib` is split into five rings. A file may import only files in its own ring or an inner ring. An import into an outer ring is a violation.

## Rings today

| Rank | Ring | Paths | What it holds |
| --- | --- | --- | --- |
| 0 | tokens | `src/lib/constants/`, `src/lib/icons/`, `src/lib/styles/` | Design tokens as TypeScript constants, the icon registry, and the shipped CSS files. Plain data with no behaviour. |
| 1 | behaviour | `src/lib/actions/` | Svelte actions and the pure TypeScript logic behind them, such as `dragSnapMath.ts` and `sheetLogic.ts`. No markup. |
| 2 | primitives | `src/lib/components/glass/`, `src/lib/components/layout/`, `src/lib/components/media/` | The glass material, the stacks and grids, and `SymbolImage`. The parts every control is built from. |
| 3 | controls | `src/lib/components/interactive/`, `src/lib/components/list/`, `src/lib/components/menu/`, `src/lib/components/navigation/`, `src/lib/components/typography/` | The controls a consumer places on a page: buttons, toggles, tab views, lists, menus, navigation bars, text and labels. |
| 4 | surface | `src/lib/index.ts`, `src/lib/components/index.ts` | The public barrels. They import every ring and nothing imports them. |

A folder's own `index.ts` barrel sits in that folder's ring. `src/lib/components/index.ts` is the exception: it re-exports every component group, so it sits in surface with the root barrel.

A control may use a primitive. `List` and `TabView` are built on `Glass`, and `NavigationBar` and `ListRow` lay out with `HStack`. A primitive may not use a control, so the glass material never depends on a button. Controls may import each other, and so may primitives.

`src/lib/test-setup.ts` is the global Vitest setup. It is test code, so it sits in no ring and is not scanned. A library file that imports it is a violation.

## What the test checks

`__tests__/architecture/architecture.test.ts` reads every `.ts`, `.js`, `.svelte` and `.css` file under `src/lib` as raw text, through an eager `import.meta.glob` with `?raw`, and passes them to `findLayerViolations` in `scripts/architecture/`. The test expects no violations. It also checks that the scan found a plausible number of files, including a known file from several rings. It then plants a new top-level folder, and an import of `Button` in a copy of the real `Glass.svelte`, and checks that each is reported.

`findLayerViolations` is pure: it takes the scanned files and returns the violations. All file reading stays in the test. The glob is expanded on every run, so a new file is always scanned, and the test needs no Node types. The logic lives in `scripts/`, outside `src/lib`, so it is not shipped in the package. It is TypeScript so Stryker mutates it.

It finds `import`, `export ... from`, side-effect `import`, dynamic `import()` and CSS `@import` by regex. A static statement is found at the start of a line, or after `;`, a block comment or a `<script>` tag, and may hold comments among its bindings. Then it resolves each specifier:

- `$lib/x` resolves to `src/lib/x`, and a bare `$lib` to `src/lib`.
- `./`, `../`, `.` and `..` resolve from the importing file's folder.
- A leading `/` resolves from the repo root.
- Anything else, such as `svelte` or `svelte/motion`, is a package and is not checked.

The resolved path is matched against the scanned files. The first candidate that is a scanned file wins: the path as written, then `.ts`, `.js` and `.svelte` appended, then `/index.ts` and `/index.js`, then a `.js` specifier swapped to `.ts`. When none is scanned, the path as written is kept. A ring also owns its folder, so an unresolved `src/lib/actions` is behaviour.

Each file and import gives at most one violation:

- `unclassified-file`: a scanned file that no ring covers, such as a file directly in `src/lib`, a file directly in `src/lib/components`, or a file in a new folder.
- `unclassified-import`: an import that lands where no ring covers. That includes test code, anything outside `src/lib` (which would not be in the package), and a path that climbs above the repo root.
- `outward-import`: an import into an outer ring.
- `non-literal-import`: a dynamic `import()` whose first argument is not one quoted string, or any `import.meta.glob`. The check never guesses what such a call loads. The package is built by each consumer's bundler, so it does not use Vite globs.
- `empty-scan`: no library file was scanned, so the check can never pass on nothing.

Violations are ordered by file path, then by place in the file.

The scan is a regex over the source text, not a parse. A comment that holds `import(` followed by something other than a quoted path is reported too. Reword the comment.

## Placing a new folder

A new folder under `src/lib` or `src/lib/components` fails the test until it is placed in a ring. Add it to the ring that matches what it may depend on, by editing `ringTable` in `scripts/architecture/findLayerViolations.ts`. Add the path to the ring cases in `__tests__/architecture/findLayerViolations.test.ts`, and update the table above.
