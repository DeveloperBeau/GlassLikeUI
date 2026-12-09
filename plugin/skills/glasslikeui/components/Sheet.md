# Sheet

A bottom sheet with detents and drag to snap, as a SwiftUI `.sheet` with `presentationDetents`. Modal by default. Below full height it floats inset from the screen edges, as on iOS 26.

## Props

- `isOpen` (`boolean`), default `false`. Bindable.
- `title` (`string`), default `''`.
- `children` (`Snippet`), required.
- `onClose` (`() => void`), no default.
- `onDetentChange` (`(detent: D) => void`), no default.
- `detents` (`readonly D[]`), default `['medium', 'large']`.
- `initialDetent` (`D`), default `'medium'`.
- `showHandle` (`boolean`), default `true`.
- `draggable` (`boolean`), default `true`.
- `interactiveDismissDisabled` (`boolean`), default `false`.
- `closePlacement` (`'leading' | 'trailing'`), default `'leading'`.
- `modal` (`boolean`), default `true`.
- `inset` (`boolean`), default `true`.
- `labels` (`Partial<SheetLabels>`), no default.
- `class` (`string`), default `''`.

`D` is `SheetDetent`: `'small'`, `'medium'`, `'large'`, `'fullscreen'`, `{ fraction }` or `{ height }`.

## Behaviour

- With a `title` the header shows the title and a glass close button (`aria-label="Close"`), leading by default.
- Every close path slides the sheet out. `isOpen` turns false and `onClose` fires when the close starts.
- Drag below the smallest detent, or flick down, to dismiss, unless `interactiveDismissDisabled`.
- With more than one detent the grabber is a keyboard `slider` and the first Tab stop. `labels` translates its words.
- The sheet measures its adaptive tone, as `Glass` does, so its title and content follow the backdrop. The close button keeps the theme colour on its own glass.
- The dimmed backdrop is a sibling of the sheet, not its parent, so the sheet blurs the page. Both sit in a `.sheet-root` wrapper, a fixed layer over the viewport that ignores the pointer. A sheet opened from another covers it. For a modal sheet the wrapper is a modal `<dialog>`, and the dim and blur are its `::backdrop`; `--glass-sheet-z` (default `1000`) places it only where the browser has no modal dialogs, and a non-modal sheet.

## Accessibility

A modal `dialog` named by its title (pass `title`). While open, the rest of the page is `inert`, Tab is trapped (in Safari the trap takes each step itself, as its default Tab would leave for the toolbar), and focus returns to the opener. `modal={false}` keeps the page usable: no trap, no inert, Escape only while focus is inside.

## Example

```svelte
<Button type="button" onclick={() => (isOpen = true)}>Options</Button>
<Sheet bind:isOpen title="Options" detents={[{ height: 240 }, 'large']} initialDetent={{ height: 240 }}>
  <p>Sheet content</p>
</Sheet>
```

## Mistakes

- Selecting header children by position: use `.sheet-close-btn`, `.sheet-title` or `data-close-placement`.
- Adding `margin-bottom` to `.sheet-content` to reach the end of the content: the content already ends at the screen bottom.
- Setting `z-index` on `.sheet-backdrop`, or styling `.sheet-backdrop .sheet-container`: the sheet is beside the backdrop. Set `--glass-sheet-z`.
