# IconButton

A circular icon button, as the iOS 26 toolbar buttons. Put a `SymbolImage` inside.

## Props

- `children` (`Snippet`), required.
- `variant` (`'plain' | 'filled' | 'glass' | 'glassProminent'`), default `'plain'`.
- `size` (`'sm' | 'md' | 'lg'`), default `'md'`.
- `label` (`string | undefined`), no default. The accessible name and tooltip.
- `onclick` (`((e: MouseEvent) => void) | undefined`), no default.
- `disabled` (`boolean`), default `false`.
- `type` (`'button' | 'submit' | 'reset' | undefined`), no default.
- `class` (`string`), default `''`.

## Accessibility

An icon-only button needs a name. Pass `label`, which becomes `aria-label` and `title`, or `aria-label` when the name should differ from the tooltip, or `aria-labelledby` pointing at visible text. All three are optional in the types so a wrapper can forward an optional label. A button with none of them, or a blank `label`, gets no `aria-label` at all and logs a warning in development.

`type` is left unset, so inside a `<form>` it submits. Pass `type="button"`.

Other button attributes, such as `aria-expanded`, `aria-controls` or `id`, pass through to the `<button>`.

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
