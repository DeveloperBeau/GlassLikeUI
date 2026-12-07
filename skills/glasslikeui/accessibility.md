# Accessibility

The library implements the ARIA roles and keyboard patterns. Give it names and do not fight it.

## Names

- Required by the types: `Toggle` `label`, `Slider` `label`, `SegmentedControl` `label`, `TextField` `label`, `Stepper` `label`, `Picker` `label`, `Toolbar` `label`, `Alert` `title`, `MenuSubmenu` `label`.
- Always pass, though the types allow leaving them out: `IconButton` `label` (or `aria-label` or `aria-labelledby`; without any it has no name and warns in development), `TabView` `label`, `Sheet` `title`, `Popover` `title`.
- Name meaningfully where a generic fallback exists: `ActionSheet` falls back to `'Actions'`, `SearchField` to `'Search'` and `ProgressView` to "Loading". Give a `title` or `label` that says what it is.
- `Badge` with `count` or `dot`: `label` is what is read aloud.
- Never use `placeholder` as the only label of a `TextField`. Pass `label`, with `hidesLabel` if it must not show.
- Images in your content need `alt`. `SymbolImage` is decorative: name the control around it.

## Keyboard and focus

- Built in: roving focus in `TabView`, `SegmentedControl` and `Toolbar`. Arrow keys in `Menu` and the `Stepper` spin button. Escape clears a `SearchField` or a `clearable` `TextField`. Focus traps in modal `Sheet`, `Alert`, `ActionSheet` and compact `Popover`, which Escape closes, with focus returned to the opener.
- Safari's default Tab skips buttons and links. The library covers its own patterns: the modal trap takes each Tab step itself in Safari, and a `ListRow` with swipe actions gives its row and actions `tabindex="0"`. Do not remove those `tabindex` values.
- Do not add `tabindex`, `keydown` handlers or `role` to these parts.
- `Button` and `IconButton` leave `type` unset, so inside a `<form>` they submit. Pass `type="button"` to any that should not.
- The shared focus ring is drawn for you. Restyle with `--glass-focus-ring-color` and `--glass-focus-ring-halo-color`, at least 9:1 apart. Never remove `outline` on focus.

## Preferences

- Reduced motion, reduced transparency, more contrast and forced colours are handled in the library CSS. Safari and Firefox do not report reduced transparency, so give users an in-app setting for `data-reduced-transparency="true"`. See [setup.md](setup.md) for the `data-*` fallbacks.
- Do not add motion to library parts that ignores `prefers-reduced-motion`. Do not re-add blur or see-through fills under reduced transparency.
- `requestMotionPermission()` (for `Glass` `motion`) must run inside a click or tap handler, never in `onMount`.

## Contrast

- Paint the page first ([setup.md](setup.md)): several labels depend on `--color-text`.
- If you change `--color-accent` or `--color-danger`, check `--color-on-accent` and `--color-on-danger` for 4.5:1.
- Over photos use `filled`, `glass` or `glassProminent` buttons.
