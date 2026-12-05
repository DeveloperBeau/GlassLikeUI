# ProgressView

The iOS spinner, a linear bar or a ring, as SwiftUI's `ProgressView`. Determinate with a `value`, indeterminate without.

## Props

- `value` (`number | null | undefined`), no default.
- `total` (`number`), default `1`.
- `progressViewStyle` (`ProgressViewStyle`), default `'automatic'`.
- `size` (`ProgressSize`), default `'md'`.
- `label` (`string | undefined`), no default.
- `children` (`Snippet | undefined`), no default.
- `currentValueLabel` (`string | undefined`), no default.
- `accessibilityLabel` (`string | undefined`), no default.
- `glass` (`boolean`), default `false`.
- `class` (`string`), default `''`.

## Accessibility

A `progressbar`. Named by `label` (or `children`), else `accessibilityLabel`, else "Loading". Give it a name that says what is loading. `currentValueLabel` is the `aria-valuetext` when determinate.

## Example

```svelte
<ProgressView accessibilityLabel="Loading messages" />
<ProgressView value={progress} label="Downloading" currentValueLabel="40%" />
<ProgressView value={3} total={10} progressViewStyle="circular" size="lg" glass />
```
