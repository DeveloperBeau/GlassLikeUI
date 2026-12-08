# NavigationBar

The iOS 26 top bar: no fill or divider of its own, with a scroll edge effect (blur and tint) once content scrolls under it. Supports a large title that collapses.

## Props

- `title` (`string`), default `''`.
- `leading` (`Snippet`), no default.
- `trailing` (`Snippet`), no default.
- `largeTitle` (`boolean`), default `false`.
- `transparent` (`boolean`), default `false`. Deprecated. Changes nothing but a class.
- `scrolled` (`boolean`), default `false`. Bindable.
- `class` (`string`), default `''`.

## Behaviour

- It watches the window scroll. If content scrolls in its own container, set `scrolled` while it is scrolled.
- `transparent` is deprecated and changes nothing but a class.
- The bar measures its adaptive tone, as `Glass` does, so its title and plain controls follow the backdrop. Titles read `--glass-fg`, then `--color-text`, then the library default.
- Under reduced transparency the effect is a solid bar. Token: `--glass-nav-bg`, `--glass-nav-edge-fade`.

## Example

```svelte
<NavigationBar title="Inbox" largeTitle>
  {#snippet trailing()}
    <IconButton label="Compose" variant="glass" type="button" onclick={save}><SymbolImage name="pencil" /></IconButton>
  {/snippet}
</NavigationBar>
```
