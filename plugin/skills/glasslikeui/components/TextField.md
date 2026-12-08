# TextField

A labelled text field over a native `<input>`, as SwiftUI's `TextField` in a form: a filled rounded box with the label above and help or error text below.

## Props

- `value` (`string`), default `''`. Bindable.
- `label` (`string`), required.
- `hidesLabel` (`boolean`), default `false`.
- `placeholder` (`string | undefined`), no default.
- `type` (`'text' | 'email' | 'password' | 'url' | 'tel' | 'number'`), default `'text'`.
- `help` (`string | undefined`), no default.
- `error` (`string | undefined`), no default.
- `disabled` (`boolean`), default `false`.
- `readonly` (`boolean`), default `false`.
- `required` (`boolean`), default `false`.
- `clearable` (`boolean`), default `false`.
- `clearLabel` (`string`), default `'Clear'`.
- `name` (`string | undefined`), no default.
- `autocomplete` (`FullAutoFill | undefined`), no default.
- `oninput` (`((value: string) => void) | undefined`), no default.
- `onchange` (`((value: string) => void) | undefined`), no default.
- `onsubmit` (`((value: string) => void) | undefined`), no default.
- `onclear` (`(() => void) | undefined`), no default.
- `class` (`string`), default `''`.

## Behaviour

- The value stays a string for every `type`, `number` included.
- `onsubmit` fires on Return, as SwiftUI's `onSubmit`. It does not stop the form around the field from submitting.
- A non-blank `error` sets `aria-invalid="true"`, outlines the box in the danger colour and is announced from a polite live region. Blank means valid.
- `aria-describedby` points at the error, then the help.
- `clearable` shows a clear button while the field has text and can be edited. It is the next Tab stop after the input, with its own focus ring, and is removed while there is nothing to clear. Escape clears too, and keeps that Escape from a sheet around the field. Clearing puts focus back in the input and sends a native `input` event, so listeners on the form see it. Escape on the focused clear button clears too.
- A form reset puts the first value back, in the field and the binding.

## Accessibility

The label is a real `<label for>`. Use `hidesLabel` to keep it for assistive technology only; a `placeholder` is never a label. A `placeholder` that repeats the label is drawn but not set on the input, so it is not read twice. The box is at least 44px tall and draws the shared focus ring, inside it when a container would clip it.

## Glass and tone

Text reads `--glass-fg` first, so on glass it follows the tone. The fill is `--glass-field-fill`, else `--glass-fg-wash` on toned glass, else a grey of the theme. Under more contrast the edge darkens to hold 3:1.

## Example

```svelte
<TextField label="Email" type="email" autocomplete="email" bind:value={email} help="For the receipt only." clearable />
```

## Mistakes

A bare `<input>` with only a placeholder. Use `TextField`: it brings the label, the description wiring, the touch target and the focus ring.
