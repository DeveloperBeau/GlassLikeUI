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
- `class` (`string`), default `''`.

## Behaviour

Renders a `Glass` with the given `variant`, `intensity`, `padding` and `interactive`. Text inside follows the adaptive tone of that glass.

## Example

```svelte
<GlassCard padding="md">
  {#snippet header()}<strong>Storage</strong>{/snippet}
  <p>12 GB of 50 GB used.</p>
  {#snippet footer()}<Button variant="glass" type="button" onclick={manage}>Manage</Button>{/snippet}
</GlassCard>
```
