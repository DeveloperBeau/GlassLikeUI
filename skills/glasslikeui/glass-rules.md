# Glass rules

The blur comes from a `backdrop-filter` layer inside each surface. These rules keep it working.

## Never

- `opacity`, `filter`, `clip-path` or `mask` on a glass surface: `Glass`, anything built on it, and glass buttons.
- `mix-blend-mode` on `.glass-content`.
- `transform`, `filter` or `contain` on an ancestor of `TabView` or other fixed chrome: it re-anchors `position: fixed`.
- A static position on a glass surface. Keep it `relative`, `absolute`, `fixed` or `sticky`.
- A rebuilt component made of `div`s with your own `backdrop-filter`. Wrap your element in `Glass` instead.

## Restyle through tokens

- Do not target library pseudo-elements (`::before`, `::after`) or internal class chains.
- Do not select library children by position (`:first-child`, `:nth-child`). Use a prop, a documented class such as `.sheet-close-btn`, or a `data-*` attribute such as `data-close-placement`.
- Tokens: `--color-accent`, `--color-on-accent`, `--color-danger`, `--color-text`, `--glass-radius-lg` (and `-sm`, `-md`, `-xl`, `-full`), `--glass-surface-color`, `--glass-button-fill`, `--glass-track`, `--glass-slider-fill`, `--glass-segmented-thumb`, `--glass-list-background`, `--glass-sheet-max-width`, `--glass-focus-ring-color`. Set them on `:root` or an ancestor.
- A wrapper that sets `--color-accent` or `--color-danger` from a stylesheet needs `class="glass-accent-scope"`, so hover and press shades follow it.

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
