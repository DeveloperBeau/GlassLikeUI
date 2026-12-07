# Picker

A menu picker over a native `<select>`, as SwiftUI's `Picker` with the menu style: the label, then the chosen value with up and down chevrons. The platform opens its own list, with full keyboard and screen reader support. For two to five choices shown at once, use [SegmentedControl](SegmentedControl.md).

## Props

- `value` (`string`), default `''`. Bindable.
- `label` (`string`), required.
- `hidesLabel` (`boolean`), default `false`.
- `options` (`readonly PickerOption[]`), required.
- `placeholder` (`string | undefined`), no default.
- `disabled` (`boolean`), default `false`.
- `required` (`boolean`), default `false`.
- `name` (`string | undefined`), no default.
- `onchange` (`((value: string) => void) | undefined`), no default.
- `class` (`string`), default `''`.

`options` items are `PickerOption` objects: `{ value, label, disabled? }`. A disabled option is listed but cannot be chosen.

## Behaviour

- A value that matches no option chooses nothing and shows `placeholder`, or a blank. It never falls back to the first option.
- `onchange` fires when the user chooses, never on render.
- In development it warns about an empty label, no options, a repeated value or an empty option label.

## Glass and tone

The text reads `--glass-fg` first. The fill is `--glass-field-fill`, else `--glass-fg-wash` on toned glass. The list opens in the theme's colour scheme.

## Example

```svelte
<script lang="ts">
  import { Picker } from 'glasslikeui';
  import type { PickerOption } from 'glasslikeui';
  let flavour = $state('vanilla');
  const flavours: PickerOption[] = [
    { value: 'vanilla', label: 'Vanilla' },
    { value: 'chocolate', label: 'Chocolate' },
    { value: 'pistachio', label: 'Pistachio', disabled: true }
  ];
</script>

<Picker label="Flavour" bind:value={flavour} options={flavours} />
```
