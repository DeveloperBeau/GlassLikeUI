# Stepper

A minus and plus capsule beside its label and value, as SwiftUI's `Stepper` and UIStepper. The value is a WAI-ARIA spin button.

## Props

- `value` (`number`), default `0`. Bindable.
- `label` (`string`), required.
- `hidesLabel` (`boolean`), default `false`.
- `min` (`number`), default `0`.
- `max` (`number`), default `100`.
- `step` (`number`), default `1`.
- `wraps` (`boolean`), default `false`.
- `autorepeat` (`boolean`), default `true`.
- `valueText` (`((value: number) => string) | undefined`), no default.
- `decrementLabel` (`string`), default `'Decrease'`.
- `incrementLabel` (`string`), default `'Increase'`.
- `disabled` (`boolean`), default `false`.
- `name` (`string | undefined`), no default.
- `onchange` (`((value: number) => void) | undefined`), no default.
- `class` (`string`), default `''`.

## Behaviour

- A value outside the bounds is shown at the nearest bound. The binding changes only when the user steps. It is not snapped to the step, as on iOS.
- Bad bounds are replaced: a max below min becomes min, and a step that is not a positive number becomes 1.
- Minus is disabled at min and plus at max, unless `wraps`, where a step past one end goes to the other.
- Holding a button steps again after 400ms, then every 100ms, until it reaches a bound.
- `onchange` fires once per step, never on render.
- `valueText` sets the shown value and `aria-valuetext`, such as "2 nights". The value stays on one line. The label wraps first, and a value still too long for the row is cut short with an ellipsis, so the stepper never grows past its container.
- With `name`, a hidden input sends the shown value with its form, unless the stepper is disabled. A form reset puts the first value back.
- A bound value outside the bounds is written back clamped by the first key or step that lands on a bound.
- A hold stops when the pointer comes up or is cancelled anywhere, leaves the button, or the window loses focus or the page is hidden. As with a native button, a press dragged off the button and let go outside does not step.

## Accessibility

Tab reaches the spin button, which carries `aria-valuenow`, `aria-valuemin` and `aria-valuemax`. Up and Down step, Page Up and Page Down step ten, Home and End go to the bounds. The buttons are out of the Tab order, as the pattern asks, and are 47 by 44 targets. The shared focus ring is drawn on the capsule.

## Glass and tone

Text and glyphs read `--glass-fg` first. The capsule fill is `--glass-stepper-fill`, else `--glass-fg-wash` on toned glass.

## Example

```svelte
<Stepper label="Guests" bind:value={guests} min={1} max={12} valueText={(n) => `${n} guests`} />
```
