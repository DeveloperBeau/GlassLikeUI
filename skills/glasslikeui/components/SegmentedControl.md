# SegmentedControl

A row of mutually exclusive segments on a glass track with a sliding thumb, as the iOS 26 segmented Picker. Use it to pick one value. To switch between views, use [TabView](TabView.md).

## Props

- `segments` (`Segment[]`), required.
- `value` (`string`), no default. Bindable.
- `label` (`string`), required.
- `disabled` (`boolean`), default `false`.
- `onchange` (`((value: string) => void) | undefined`), no default.
- `class` (`string`), default `''`.

`segments` items are `Segment` objects: `{ value, label, icon?, hidesLabel?, disabled? }`. `hidesLabel` keeps the label as the accessible name of an icon-only segment.

## Accessibility

A WAI-ARIA radio group. Tab reaches the chosen segment only. Arrow keys move and choose, wrapping and skipping disabled segments, swapped under `dir="rtl"`. `onchange` fires on a real change only, never on render.

## Glass and tone

The labels read `--glass-fg` first. On a page with no `--color-text` set, they fall back to the library default and can fail contrast on a light page: set the page colours from [setup.md](../setup.md). It sets `touch-action: pan-y`. Tokens: `--glass-segmented-track`, `--glass-segmented-thumb`.

## Example

```svelte
<SegmentedControl
  label="Range"
  bind:value={range}
  segments={[
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month', disabled: true }
  ]}
/>
```
