# ListRow

One row of a `List`, with leading and trailing slots and swipe actions on either edge, as SwiftUI's .swipeActions(edge:).

## Props

- `children` (`Snippet`), required.
- `leading` (`Snippet`), no default.
- `trailing` (`Snippet`), no default.
- `subtitle` (`string`), default `''`.
- `showDivider` (`boolean`), default `true`.
- `interactive` (`boolean`), default `false`.
- `href` (`string`), no default.
- `onclick` (`() => void`), no default.
- `leadingSwipeActions` (`Snippet`), no default.
- `trailingSwipeActions` (`Snippet`), no default.
- `leadingAllowsFullSwipe` (`boolean`), default `true`.
- `trailingAllowsFullSwipe` (`boolean`), default `true`.
- `onLeadingFullSwipe` (`() => boolean | void`), no default.
- `onTrailingFullSwipe` (`() => boolean | void`), no default.
- `swipeActions` (`Snippet`), no default. Deprecated.
- `swipeEdge` (`SwipeEdge`), default `'trailing'`. Deprecated.
- `allowsFullSwipe` (`boolean`), default `false`. Deprecated.
- `onFullSwipe` (`() => void`), no default. Deprecated.
- `class` (`string`), default `''`.

The last four are deprecated. See [deprecated.md](../deprecated.md).

## Swipe actions

- `leadingSwipeActions` and `trailingSwipeActions` take `<button>`s. Each is its own capsule. Give each a background that holds 4.5:1 with its label, such as `var(--color-danger)` for delete.
- A full swipe, past half the row, runs the edge-most action. It is on by default for both edges. With no `onLeadingFullSwipe` or `onTrailingFullSwipe`, it clicks the edge-most button. Pass `trailingAllowsFullSwipe={false}` to turn it off. Return `true` from the callback to keep the row swiped away, such as when the action removes it.
- The actions follow the row in the reading order, so keyboard and screen reader users reach them without a swipe. While the row is closed each strip is moved off screen, clipped out of sight, so a screen reader's tap on an action lands on the action and not on the row or a control beside it.
- The row's button or link and each action get `tabindex="0"` unless they have one, so Safari's default Tab, which skips buttons and links, reaches them too. Leave it in place.

## Example

```svelte
<List>
  <ListRow subtitle="Yesterday" onclick={copy}>
    {item.title}
    {#snippet leading()}<SymbolImage name="envelope" />{/snippet}
    {#snippet trailingSwipeActions()}
      <button style="background: var(--color-danger)" onclick={remove}>Delete</button>
    {/snippet}
  </ListRow>
</List>
```

## Mistakes

- Using the deprecated `swipeActions` snippet in new code.
- Moving from `swipeActions` to `trailingSwipeActions` without checking the full swipe: the old API had it off, the new one has it on and clicks the edge-most button. Pass `trailingAllowsFullSwipe={false}` to keep the old behaviour.
