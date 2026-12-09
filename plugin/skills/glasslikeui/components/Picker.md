# Picker

A menu picker over a native `<select>`, in the iOS Settings style: the label at the start, and the bare chosen value with up and down chevrons at the end, in the accent text colour. The platform opens its own list, with full keyboard and screen reader support. For two to five choices shown at once, use [SegmentedControl](SegmentedControl.md).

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

No fill or edge at rest. The label reads `--glass-fg` first. The value and chevrons read `--glass-fg-accent` on toned glass, else `--color-accent-text`, else the accent mixed toward the theme's text, so they hold 4.5:1 with the default colours. Hover and press show `--glass-hover-bg` and `--glass-active-bg`, or `--glass-tone-hover-subtle` and `--glass-tone-press-subtle` on toned glass, which keep the label at 4.5:1. It shrinks by 3% while pressed, except under reduced motion. Under more contrast it gets an edge. The list opens in the theme's colour scheme.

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
