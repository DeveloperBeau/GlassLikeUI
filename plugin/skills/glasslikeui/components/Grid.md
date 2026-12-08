# Grid

A responsive grid of equal columns, like a SwiftUI LazyVGrid with adaptive columns. Use it for tiles and card galleries.

## Props

- `children` (`Snippet`), required.
- `columns` (`number | 'auto'`), default `'auto'`.
- `minItemWidth` (`string`), default `'300px'`.
- `spacing` (`'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'`), default `'md'`.
- `class` (`string`), default `''`.

## Example

```svelte
<script>
  import { Grid, GlassCard } from 'glasslikeui';
</script>

<Grid minItemWidth="240px" spacing="lg">
  <GlassCard>First</GlassCard>
  <GlassCard>Second</GlassCard>
  <GlassCard>Third</GlassCard>
</Grid>
```
