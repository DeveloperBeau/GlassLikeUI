# Glass

The Liquid Glass material, as SwiftUI's glassEffect(_:in:). It blurs and saturates what is behind it, lays a tinted fill and a lens rim on top, and flips its text dark or light to suit the backdrop. Use it for any floating chrome of your own. Prefer a dedicated component (`GlassCard`, `Toolbar`, `Sheet`) when one fits.

Needs `glasslikeui.css` and `lens.css` imported. `variant="clear"` needs a `GlassDimLayer` (see [GlassDimLayer](GlassDimLayer.md)).

## Props

- `children` (`Snippet`), required.
- `variant` (`GlassVariant`), default `'regular'`.
- `intensity` (`GlassIntensity`), default `'standard'`.
- `tint` (`string`), default `''`.
- `cornerRadius` (`CornerRadius`), default `'lg'`.
- `shape` (`GlassShape`), default `'rect'`.
- `padding` (`Padding`), default `'md'`.
- `shadow` (`boolean`), default `true`.
- `interactive` (`boolean`), default `false`.
- `motion` (`boolean`), default `false`.
- `tone` (`GlassTone`), default `'auto'`.
- `floatInPlace` (`boolean`), default `false`.
- `class` (`string`), default `''`.
- `style` (`string`), default `''`.

## Behaviour

- `variant`: `'regular'` or `'clear'`. `intensity`: `'subtle'`, `'standard'` or `'prominent'`, which sets blur and saturation together.
- `shape`: `'rect'` uses `cornerRadius`. `'capsule'` and `'circle'` override it and centre their content. A `rect` centres content only when it holds a single text-level child (`span`, `label`, `strong`, `b`, `em`, `small`, `svg` or `img`).
- `tone`: see [adaptive-tone.md](../adaptive-tone.md). A forced `'light'` or `'dark'` is in the server-rendered markup.
- Content gets `color: var(--glass-fg, currentColor)`, so plain text inside follows the tone.
- `motion` ties the highlight to device tilt. Call `requestMotionPermission()` from a click handler first.
- `floatInPlace` lets a `Menu` or anchored `Popover` inside float in place instead of in the top layer, so Safari on iOS 26 shows no solid bar under its toolbar while it is open. While one is open the card stops isolating its content, so leave it off on a card holding a child with a `z-index` other than 0, a `mix-blend-mode`, a `GlassDimLayer` or a `NavigationLink`: those would paint against the page. Every `Glass` around the menu needs it. No effect on an `interactive` card or without `:has()`.
- Under reduced transparency the surface turns solid `--glass-surface-color`. Recolour all surfaces with `--glass-surface-color` on `:root`, or one with `tint`.

## Example

```svelte
<Glass shape="capsule" intensity="prominent">
  <span>Now playing</span>
</Glass>

<Glass tone="dark" padding="lg">
  <h2>Over the night photo</h2>
</Glass>
```

## Mistakes

- `opacity`, `filter`, `clip-path` or `mask` on the surface, or `mix-blend-mode` on `.glass-content`: the blur stops reaching the page. See [glass-rules.md](../glass-rules.md).
- A class that sets `position: static`: the frost and rim layers are placed against the surface.
- Bare text in a `rect` expecting it centred: wrap it in a `span`.
- `floatInPlace` on a card holding a badge, a `GlassDimLayer` or anything with a `z-index` or blend mode: while a menu is open those paint against the page.
