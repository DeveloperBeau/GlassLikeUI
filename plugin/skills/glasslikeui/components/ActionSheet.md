# ActionSheet

A confirmation dialog, as SwiftUI's `.confirmationDialog` on iOS 26. With an `anchor` it grows out of that control, and on a regular width it then sits beside it. Without one, or on a compact width, it is centred with Cancel last. A detached or hidden anchor counts as none.

## Props

- `isOpen` (`boolean`), default `false`. Bindable.
- `title` (`string | undefined`), no default.
- `message` (`string | undefined`), no default.
- `actions` (`readonly AlertAction[]`), required.
- `anchor` (`HTMLElement | null | undefined`), default `null`.
- `label` (`string | undefined`), default `'Actions'`.
- `onClose` (`(() => void) | undefined`), no default.
- `class` (`string | undefined`), default `''`.

Takes the same `AlertAction` objects as [Alert](Alert.md).

## Behaviour

- It is a modal `<dialog>`, the `alertdialog` itself, with its dim on `::backdrop`, so Safari's toolbar strip takes the dim. Anything the page adds to the body while it is open is blocked. Anchored, its `::backdrop` is clear, and Safari shows a solid bar under its toolbar while it is open.
- Escape and a click outside run the cancel action, or just close it when there is none.
- Anchored, Cancel is not drawn but stays for screen readers and the keyboard.
- Focus never starts on a destructive action. When every visible action is destructive, as in a sheet with only Delete, focus starts on the sheet itself, so one Return never deletes.

- The sheet measures its adaptive tone, as the `Alert` does: centred on the sheet, and by its anchor on each glass group. Text, capsules and the destructive label follow it, and the glass is veiled where no tone holds on both. `--color-danger-text` wins.

## Accessibility

A modal `alertdialog` named by `title`, else by `label` (default `'Actions'`). Give it a `title` or a meaningful `label`.

## Example

```svelte
<button bind:this={source} type="button" onclick={() => (isOpen = true)}>Discard</button>
<ActionSheet
  bind:isOpen
  anchor={source}
  title="Discard this draft?"
  actions={[
    { label: 'Discard Draft', role: 'destructive', onclick: discard },
    { label: 'Save Draft', onclick: save },
    { label: 'Cancel', role: 'cancel' }
  ]}
/>
```
