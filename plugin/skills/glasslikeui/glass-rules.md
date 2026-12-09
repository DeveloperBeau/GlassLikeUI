# Glass rules

The blur comes from a `backdrop-filter` layer inside each surface. These rules keep it working.

## Never

- `opacity`, `filter`, `clip-path` or `mask` on a glass surface: `Glass`, anything built on it, and glass buttons.
- `mix-blend-mode` on `.glass-content`.
- `transform`, `filter` or `contain` on an ancestor of `TabView` or other fixed chrome: it re-anchors `position: fixed`.
- A static position on a glass surface. Keep it `relative`, `absolute`, `fixed` or `sticky`.
- A rebuilt component made of `div`s with your own `backdrop-filter`. Wrap your element in `Glass` instead.
- `backdrop-filter`, `filter`, `opacity` under 1, `mask`, `clip-path` or `mix-blend-mode` on any ancestor of a glass surface, such as a blurred page panel of your own or a fading route wrapper. Each makes that ancestor the backdrop root, so every surface inside it blurs only the ancestor's own paint and the page shows through sharp. Put the panel's blur on a pseudo element or a sibling layer, or make the panel a `Glass`.

## Nested glass

- A `Glass` inside a `Glass` blurs the page: `Glass` blurs on its `::before`, so the outer surface is not a backdrop root.
- Glass inside a floating panel that blurs on its own element (`Sheet`, `Menu`, `Popover`, `Alert`, the centred `ActionSheet`) blurs the panel's fill, not the page. The panel is already blurred, so this reads as a stronger fill. Expected, not a bug.
- `Sheet` draws its dimmed backdrop beside the sheet, in a `.sheet-root` wrapper that is a fixed layer per sheet. Do not style `.sheet-backdrop .sheet-container`: the sheet is not inside the backdrop. Move the layer with `--glass-sheet-z`, not `z-index` on `.sheet-backdrop`.
- While an overlay fades in, its `opacity` is under 1, so its glass reaches full blur when the fade ends.

## Restyle through tokens

- Do not target library pseudo-elements (`::before`, `::after`) or internal class chains.
- Do not select library children by position (`:first-child`, `:nth-child`). Use a prop, a documented class such as `.sheet-close-btn`, or a `data-*` attribute such as `data-close-placement`.
- Tokens: `--color-accent`, `--color-on-accent`, `--color-danger`, `--color-text`, `--glass-radius-lg` (and `-sm`, `-md`, `-xl`, `-full`), `--glass-surface-color`, `--glass-button-fill`, `--glass-track`, `--glass-slider-fill`, `--glass-segmented-thumb`, `--glass-list-background`, `--glass-sheet-max-width`, `--glass-sheet-z`, `--glass-focus-ring-color`. Set them on `:root` or an ancestor.
- A wrapper that sets `--color-accent` or `--color-danger` from a stylesheet needs `class="glass-accent-scope"`, so hover and press shades follow it, and accent text inside it on toned glass keeps that accent.

## Clear glass

`variant="clear"` needs a `GlassDimLayer` in the same positioned, isolated container, and a `data-glass-backdrop` hint. The dim layer sits at `z-index: -1`, so the media must sit below it (`position: absolute; z-index: -2`, or a `background-image`): an in-flow `<img>` paints over the scrim. See [GlassDimLayer](components/GlassDimLayer.md).

## Examples

```svelte
<!-- Incorrect: opacity on the surface stops the blur -->
<Glass style="opacity: 0.8"><span>Faded</span></Glass>

<!-- Correct: a lighter material -->
<Glass intensity="subtle"><span>Lighter</span></Glass>
```

```css
/* Incorrect */
.sheet-header > :first-child { color: red; }
.button::before { background: rgba(255, 255, 255, 0.4); }

/* Correct */
.sheet-close-btn { --glass-focus-ring-color: #ffcc00; }
:root { --glass-button-fill: rgba(255, 255, 255, 0.4); }
```
