# SymbolImage

An SVG icon from the library's SF Symbol style set, as SwiftUI's Image(systemName:).

## Props

- `name` (`string`), required.
- `size` (`IconSize`), default `'md'`.
- `color` (`TextColor`), default `'primary'`.
- `class` (`string`), default `''`.

## Behaviour

- `name` is a key of `ICONS`, such as `'trash'` or `'square.and.arrow.up'`. `hasIcon()` tells whether a name exists.
- Icons are stroke paths, drawn with the `color` as the stroke. Add your own with `registerIcons()` before the first render: the registry is not reactive.
- `size`: `'xs'` 12, `'sm'` 16, `'md'` 20, `'lg'` 24, `'xl'` 32 pixels.
- `color` `'primary'`, `'secondary'` and `'tertiary'` read `--glass-fg` first, so they follow glass. Under forced colours the icon takes the system colour of the text around it. `'accent'` icons are non-text and need 3:1: the default blue is below that on some dark greys.
- It is decorative. Name the control around it, such as `IconButton` `label`.

## Example

```svelte
<SymbolImage name="heart" size="lg" color="accent" />
```

```ts
import { registerIcons } from 'glasslikeui';
// Stroke-style path data, registered before the first render.
registerIcons({ 'custom.wave': '<path d="M2 12c3-4 5-4 8 0s5 4 8 0" />' });
```
