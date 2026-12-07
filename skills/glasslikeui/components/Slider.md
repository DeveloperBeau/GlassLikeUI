# Slider

A slider with an accent fill and a knob that grows into clear glass while dragged, as the iOS 26 `Slider`. A native range input underneath provides the role, keys and pointer.

## Props

- `value` (`number | undefined`), no default. Bindable.
- `min` (`number`), default `0`.
- `max` (`number`), default `100`.
- `step` (`number`), default `1`.
- `label` (`string`), required.
- `valueText` (`((value: number) => string) | undefined`), no default.
- `disabled` (`boolean`), default `false`.
- `oninput` (`((value: number) => void) | undefined`), no default.
- `onchange` (`((value: number) => void) | undefined`), no default.
- `ticks` (`boolean | readonly number[] | undefined`), no default.
- `neutralValue` (`number | undefined`), no default.
- `class` (`string`), default `''`.

## Behaviour

- Unset, `value` starts at the midpoint. A max below min becomes min. A step that is not a positive number becomes 1.
- `oninput` fires during a drag. `onchange` fires on release or after a key press.
- `valueText` sets `aria-valuetext`, such as "40 percent".
- `ticks` draws tick marks: `true` for one at every step (none when there would be more than 51), or a list of values to mark.
- `neutralValue` is the point the fill grows from, as SwiftUI's `neutralValue`: the fill runs from it to the knob, on either side. The value reported does not change.
- Tokens: `--glass-slider-track`, `--glass-slider-fill`, `--glass-slider-knob`, `--glass-slider-tick`, `--glass-slider-tick-filled`.

## Example

```svelte
<Slider label="Volume" bind:value={volume} min={0} max={100} step={5} valueText={(v) => `${v} percent`} />
<Slider label="Balance" bind:value={balance} min={-50} max={50} step={10} ticks neutralValue={0} />
```
