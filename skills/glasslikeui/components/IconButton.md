# IconButton

A circular icon button, as the iOS 26 toolbar buttons. Put a `SymbolImage` inside.

## Props

- `children` (`Snippet`), required.
- `variant` (`'plain' | 'filled' | 'glass' | 'glassProminent'`), default `'plain'`.
- `size` (`'sm' | 'md' | 'lg'`), default `'md'`.
- `label` (`string | undefined`), default `''`. The accessible name. Always pass it.
- `onclick` (`((e: MouseEvent) => void) | undefined`), no default.
- `disabled` (`boolean`), default `false`.
- `type` (`'button' | 'submit' | 'reset' | undefined`), no default.
- `class` (`string`), default `''`.

## Accessibility

`label` becomes `aria-label` and `title`. It defaults to `''`, so without it the button has an empty name. Always pass a `label` that says what the button does.

`type` is left unset, so inside a `<form>` it submits. Pass `type="button"`.

## Glass and tone

`plain` icon buttons on glass read `--glass-fg` and follow the backdrop. `glass`, `glassProminent` and `filled` keep their theme label. Pressed glass variants grow 4% and settle back, except under reduced motion.

## Example

```svelte
<IconButton label="Share" variant="glass" type="button" onclick={share}>
  <SymbolImage name="square.and.arrow.up" />
</IconButton>
```

## Mistakes

```svelte
<!-- Incorrect: no accessible name -->
<IconButton onclick={share}><SymbolImage name="square.and.arrow.up" /></IconButton>
```
