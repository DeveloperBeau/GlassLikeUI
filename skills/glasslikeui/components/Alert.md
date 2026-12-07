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
- Escape runs the cancel action, or the only action of a one-button alert. With two or more actions and no cancel, Escape does nothing by design. A click outside never closes it.
- The alert measures its adaptive tone, as `Glass` does. The title, message and buttons follow it. The button capsules take the fill of the theme that suits the tone. The destructive label is measured on the glass and its capsule and keeps as much danger colour as holds 4.5:1 over the backdrop the tone can read. Set the `--glass-theme-*` tokens, not `--glass-highlight` on `:root`, to change the capsule for a theme.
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
