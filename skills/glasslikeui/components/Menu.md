# Menu

A pull-down menu, as SwiftUI's `Menu` with the iOS 26 layout. Fill it with [MenuItem](MenuItem.md), [MenuSection](MenuSection.md) and [MenuSubmenu](MenuSubmenu.md).

## Props

- `label` (`Snippet`), required.
- `children` (`Snippet`), required.
- `align` (`'start' | 'end'`), default `'start'`.
- `morph` (`boolean`), default `false`.
- `class` (`string`), default `''`.

`label` is the content of the trigger button. `class` goes on the trigger. `morph` grows the panel out of the trigger.

The panel floats in place, `position: fixed` at `--glass-floating-z` (default `100000`), unless an ancestor of the menu would clip it, move it or let later content cover it: a transform, filter or `backdrop-filter`, `contain`, a `container-type`, a `clip-path` or mask, or a stacking context (`opacity` under 1, `isolation: isolate`, a blend mode, `will-change` of one of those, a `view-transition-name`, `position: fixed` or `sticky`, a `z-index` on a positioned, flex or grid item). `overflow` alone does not count. `NavigationBar`, the `TabView` bar, a swipeable `ListRow`, a `ScrollView` with pull to refresh and an `interactive` `Glass` all count. Then the panel goes in the top layer (`data-layer="top"`), and while it is open Safari on iOS 26 and later shows a solid bar in the page background colour under its toolbar. Keep a menu out of such containers to avoid the bar. A plain `Glass` or `GlassCard` does not count: it isolates its content, but lets go of that while a panel floats in place inside it, so the panel is drawn over later cards and fixed bars and the glass looks the same. It keeps its isolation, and the panel goes in the top layer, when something else in the card has a `z-index` other than 0 (a `GlassDimLayer`, a badge, a `Slider`, `DisclosureGroup` or `NavigationLink`) or a `mix-blend-mode`.

The panel opens below the trigger, or above it when there is no room below. Taller than the room on that side, it is capped to the room and scrolls inside, so it never covers the trigger. It keeps at least about one row, and flips when its side gets smaller than that.

The panel measures its adaptive tone, as the `Popover` does, and an open submenu takes it. Rows, section titles and destructive items follow it. A destructive item stays red: under the light tone, where its red would not hold 4.5:1 on the glass, as over a mid grey, the panel veils its glass a little (`data-glass-tone-veil`) until it is clearly red. Under the dark tone it keeps the theme's pink danger text. `--color-danger-text` wins.

## Accessibility

The trigger has `aria-haspopup="menu"`. The panel is a `menu` with arrow key movement. Escape closes it. Make the `label` content say what the menu is, or put text in it next to any icon.

## Example

```svelte
<Menu morph>
  {#snippet label()}Options{/snippet}
  <MenuSection title="Edit" size="medium">
    <MenuItem icon="doc.on.doc" onclick={copy}>Copy</MenuItem>
    <MenuItem icon="trash" destructive onclick={remove}>Delete</MenuItem>
  </MenuSection>
  <MenuSection>
    <MenuItem checked={grid} onclick={() => (grid = !grid)}>Show grid</MenuItem>
    <MenuSubmenu label="Sort by">
      <MenuItem checked={sort === 'name'} onclick={() => (sort = 'name')}>Name</MenuItem>
      <MenuItem checked={sort === 'date'} onclick={() => (sort = 'date')}>Date</MenuItem>
    </MenuSubmenu>
  </MenuSection>
</Menu>
```
