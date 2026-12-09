# Popover

A glass panel anchored to its source that grows out of it, as SwiftUI's `.popover`. Under 600px wide it becomes a modal sheet unless `compactAdaptation="popover"`.

## Props

- `isOpen` (`boolean`), default `false`. Bindable.
- `label` (`Snippet | undefined`), no default.
- `anchor` (`HTMLElement | undefined`), no default.
- `title` (`string | undefined`), no default.
- `align` (`AnchorAlignment`), default `'center'`.
- `compactAdaptation` (`PopoverCompactAdaptation`), default `'sheet'`.
- `onClose` (`(() => void) | undefined`), no default.
- `children` (`Snippet`), required.
- `class` (`string`), default `''`.

## Behaviour

- Give `label` (a snippet) and it renders its own trigger button. Or leave `label` out, pass `anchor` and open it with `bind:isOpen`.
- A non-modal `dialog` named by `title`, else by the trigger. Pass `title`. Escape (in the panel or on the source) and a press outside close it and return focus.
- As a sheet it is a modal `<dialog>`, the `dialog` role itself, its dim the `::backdrop`. Anchored, it floats in place at `--glass-floating-z`, or in the top layer where `popover` is supported and something around it would clip it, by the rule `Menu` follows.
- The panel measures its adaptive tone, as `Glass` does, so its text follows the backdrop.

## Example

```svelte
<Popover title="Share">
  {#snippet label()}Share{/snippet}
  <p>Anyone with the link can view.</p>
</Popover>
```
