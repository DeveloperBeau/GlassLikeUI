# Alert

A centred modal `alertdialog`, as SwiftUI's `.alert` on iOS 26: title, message, optional text field and actions.

## Props

- `isOpen` (`boolean`), default `false`. Bindable.
- `title` (`string`), required.
- `message` (`string | undefined`), no default.
- `actions` (`readonly AlertAction[] | undefined`), default `[{ label: 'OK' }]`.
- `textField` (`AlertTextField | undefined`), no default.
- `value` (`string`), default `''`. Bindable.
- `onClose` (`(() => void) | undefined`), no default.
- `class` (`string | undefined`), default `''`.

`actions` are `AlertAction` objects: `{ label, role?: 'cancel' | 'destructive', preferred?, disabled?, onclick? }`. `textField` is `{ label, placeholder?, type? }`.

## Behaviour

- One or two short actions sit in a row, cancel leading. Three or more, or a label over 14 characters, stack with cancel last.
- Choosing an action sets `isOpen` to false, runs its `onclick`, then calls `onClose`.
- It is a modal `<dialog>`, the `alertdialog` itself, with its dim on `::backdrop`, so Safari's toolbar strip takes the dim. A `Menu` or `Popover` inside it is drawn above it. Anything the page adds to the body while it is open is blocked: render a toast or picker inside it. If the browser closes the dialog itself, the alert runs its Escape action, or just closes.
- Escape runs the cancel action, or the only action of a one-button alert. With two or more actions and no cancel, Escape does nothing by design. A click outside never closes it.
- The alert measures its adaptive tone, as `Glass` does. The title, message and buttons follow it. The tone is chosen so labels hold on their lighter capsules too, and where no tone would, the alert veils its glass a little (`data-glass-tone-veil`). The destructive label keeps the theme's danger strength where it holds 4.5:1 on its capsule, and steps toward the tone colour, keeping its hue, where it does not. `--color-danger-text` wins, and is used as given: its contrast is not checked, so check it yourself. Your `--glass-highlight` and `--glass-danger-text-strength` apply to an alert toned for the theme. The `--glass-theme-*` tokens set them for an alert toned for the other theme.
- Focus starts on the text field, else cancel, else the first non-destructive action. Return in the field runs the `preferred` action.

## Example

```svelte
<Alert
  bind:isOpen
  title="Delete photo?"
  message="This photo will be deleted from all your devices."
  actions={[
    { label: 'Cancel', role: 'cancel' },
    { label: 'Delete', role: 'destructive', onclick: remove }
  ]}
/>
```

## Mistakes

- No `cancel` action when Escape should dismiss.
- Two `cancel` actions or an empty label: both log a console warning.
