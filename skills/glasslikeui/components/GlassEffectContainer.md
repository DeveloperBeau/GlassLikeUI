# GlassEffectContainer

Groups adjacent glass surfaces so they read as one merged chrome, as SwiftUI's `GlassEffectContainer`.

## Props

- `children` (`Snippet`), required.
- `spacing` (`Spacing`), default `'xs'`.
- `direction` (`'horizontal' | 'vertical'`), default `'horizontal'`.
- `merge` (`boolean`), default `true`.
- `class` (`string`), default `''`.

## Example

```svelte
<GlassEffectContainer spacing="xs">
  <IconButton label="Bold" variant="glass" type="button" onclick={save}><SymbolImage name="textformat" /></IconButton>
  <IconButton label="Link" variant="glass" type="button" onclick={share}><SymbolImage name="link" /></IconButton>
</GlassEffectContainer>
```

For a toolbar with keyboard support, use [Toolbar](Toolbar.md) instead.
