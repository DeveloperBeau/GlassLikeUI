# List

Rows of content in SwiftUI's list styles. Every style but `plain` draws the rows on an opaque card (`#1c1c1e` dark, `#ffffff` light), not on glass: the HIG keeps glass for floating controls.

## Props

- `children` (`Snippet`), required.
- `style` (`'plain' | 'inset' | 'grouped' | 'insetGrouped'`), default `'insetGrouped'`.
- `class` (`string`), default `''`.

## Behaviour

- `'insetGrouped'`: a card inset 16px with 26px corners. `'inset'`: the same with smaller corners. `'grouped'`: edge to edge, square corners. `'plain'`: no card. On toned glass a plain list's rows follow the tone: text, and hover and press shading that leans away from the label.
- Set the page background yourself (`#000000` dark, `#f2f2f7` light in iOS). See [setup.md](../setup.md).
- Tokens: `--glass-list-background`, `--glass-list-separator`, `--glass-list-row-highlight`, `--glass-list-inset`, `--glass-list-radius`.

## Example

```svelte
<List style="insetGrouped">
  <ListRow subtitle="Connected">Wi-Fi</ListRow>
  <ListRow href="/bluetooth">Bluetooth</ListRow>
</List>
```
