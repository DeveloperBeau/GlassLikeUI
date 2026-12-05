# Label

An icon and title pair, as SwiftUI's `Label` and its label styles.

## Props

- `title` (`string`), required.
- `systemImage` (`string | undefined`), no default.
- `labelStyle` (`LabelStyle`), default `'automatic'`.
- `size` (`'sm' | 'md' | 'lg'`), default `'md'`.
- `class` (`string`), default `''`.

- `systemImage` is a `SymbolImage` name.
- `labelStyle`: `'automatic'`, `'titleAndIcon'`, `'iconOnly'` (the title is hidden visually and still read) or `'titleOnly'`.
- It inherits its colour, so on glass it follows the adaptive tone.

## Example

```svelte
<Label title="Favourites" systemImage="star" />
<Label title="Settings" systemImage="gear" labelStyle="iconOnly" />
```
