# Button

A push button or link, mirroring SwiftUI's button styles, `controlSize`, `buttonBorderShape` and ButtonRole.

## Props

- `children` (`Snippet`), required.
- `variant` (`ButtonVariant`), default `'filled'`.
- `size` (`ButtonSize`), default `'md'`.
- `shape` (`ButtonShape`), default `'capsule'`.
- `buttonRole` (`ButtonRoleInput | undefined`), no default.
- `loading` (`boolean`), default `false`.
- `loadingLabel` (`string | undefined`), no default.
- `fullWidth` (`boolean`), default `false`.
- `disabled` (`boolean`), default `false`.
- `href` (`string | undefined`), no default.
- `target` (`'_blank' | '_self' | '_parent' | '_top' | undefined`), no default.
- `rel` (`string | undefined`), no default.
- `onclick` (`((e: MouseEvent) => void) | undefined`), no default.
- `type` (`'button' | 'submit' | 'reset' | undefined`), no default.
- `class` (`string`), default `''`.

## Behaviour

- `variant`: `'filled'`, `'outlined'`, `'plain'`, `'tinted'`, `'destructive'`, `'glass'` (iOS 26 GlassButtonStyle) or `'glassProminent'`. Over photos or busy backdrops use `filled`, `glass` or `glassProminent`. `outlined`, `plain` and `tinted` hold 4.5:1 only over the theme's own surfaces. On toned glass, such as a `NavigationBar`, `plain`, `outlined` and `tinted` labels and outlines take the accent the glass measured for its backdrop (`--glass-fg-accent`), and the `outlined` and `tinted` fills lean away from the label, so they hold 4.5:1 there too. A destructive one takes the danger text the glass measures for it (`--glass-fg-danger`). Inside a wrapper with its own `--color-accent` (inline, or marked `glass-accent-scope`) the label keeps that accent, and its contrast is yours to check.
- `size`: `'sm'`, `'md'`, `'lg'` or `'xl'`. `shape`: `'capsule'`, `'circle'` (a short label) or `'roundedRect'`.
- `buttonRole`: `'cancel'`, `'destructive'` (the accent becomes `--color-danger` within the variant), `'confirm'` (semibold) or its alias `'primary'`. It shows as `data-role`, not an ARIA role.
- `loading` shows a spinner, sets `aria-busy` and `aria-disabled`, keeps focus and blocks clicks and form submission. `loadingLabel` is read instead of the label.
- `href` renders a link. `href` with `disabled` renders a link without `href`, marked `aria-disabled="true"`.
- `type` is left unset, so inside a `<form>` the button submits it. Pass `type="button"` for any button that is not a submit button.
- Glass variants keep their theme label over any backdrop. The plain `glass` label holds 4.5:1 only when the page sets `--color-text` (see [setup.md](../setup.md)).

## Example

```svelte
<HStack spacing="sm">
  <Button variant="glass" type="button" onclick={discard}>Cancel</Button>
  <Button variant="glassProminent" buttonRole="confirm" type="submit">Save</Button>
  <Button variant="tinted" buttonRole="destructive" type="button" onclick={remove}>Delete</Button>
  <Button href="/docs" variant="plain">Read the docs</Button>
</HStack>
```

## Mistakes

- An icon-only `Button`: use [IconButton](IconButton.md), which takes a `label`.
- No `type` on a button inside a form: it submits the form.
- Styling `::before` for a custom fill: set `--glass-button-fill` (and `-hover`, `-active`) instead.
