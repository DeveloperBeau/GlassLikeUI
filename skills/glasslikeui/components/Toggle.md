# Toggle

An on/off switch over a native checkbox with `role="switch"`, as SwiftUI's `Toggle`. The default is the iOS 26 switch with a glass knob that can be dragged.

## Props

- `checked` (`boolean`), default `false`. Bindable.
- `label` (`string`), required.
- `disabled` (`boolean`), default `false`.
- `appearance` (`'glass' | 'classic'`), default `'glass'`.
- `knob` (`'solid' | 'glass'`), no default. Resolves to `'glass'`, or `'solid'` with `appearance="classic"`.
- `onchange` (`((checked: boolean) => void) | undefined`), no default.
- `class` (`string`), default `''`.

## Behaviour

- `knob` has no default of its own: it resolves to `'glass'`, or to `'solid'` with `appearance="classic"`.
- `onchange` fires once per change, after a tap, a drag that flipped it, or Space.
- While the glass knob is dragged, the track shows the side the knob is on and turns over at the middle, as on iOS. `checked`, `aria-checked` and `onchange` change only on release; a `pointercancel` keeps the value.
- The label colour is `var(--glass-fg, var(--color-text))`, so it follows glass when it sits on glass.
- Under more contrast the off track darkens to hold 3:1. Tokens: `--glass-track`, `--glass-track-checked`.

## Example

```svelte
<Toggle label="Wi-Fi" bind:checked={wifi} />
<Toggle label="Airplane mode" appearance="classic" bind:checked={wifi} />
```

## Mistakes

A hand-made switch from a checkbox and CSS. Use `Toggle`: it brings the role, focus ring, reduced motion, drag and contrast handling.
