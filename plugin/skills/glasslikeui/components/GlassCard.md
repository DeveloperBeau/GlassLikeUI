# GlassCard

A `Glass` card with optional header and footer areas. Use it for grouped content on a page.

## Props

- `children` (`Snippet`), required.
- `header` (`Snippet`), no default.
- `footer` (`Snippet`), no default.
- `variant` (`GlassVariant`), default `'regular'`.
- `intensity` (`GlassIntensity`), default `'standard'`.
- `padding` (`'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'`), default `'none'`.
- `interactive` (`boolean`), default `false`.
- `floatInPlace` (`boolean`), default `false`.
- `class` (`string`), default `''`.

## Behaviour

Renders a `Glass` with the given `variant`, `intensity`, `padding` and `interactive`. Text inside follows the adaptive tone of that glass. `floatInPlace` is passed to that `Glass`: a `Menu` or anchored `Popover` inside floats in place instead of in the top layer (see [Glass](Glass.md)). Leave it off when it holds a child with a `z-index` other than 0, a `mix-blend-mode`, a `GlassDimLayer` or a `NavigationLink`. No effect with `interactive`.

## Example

```svelte
<GlassCard padding="md">
  {#snippet header()}<strong>Storage</strong>{/snippet}
  <p>12 GB of 50 GB used.</p>
  {#snippet footer()}<Button variant="glass" type="button" onclick={manage}>Manage</Button>{/snippet}
</GlassCard>
```
