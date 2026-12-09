# DisclosureGroup

A row of a `List` that opens to show more, as SwiftUI's DisclosureGroup. The header is drawn as a `ListRow`, with a chevron on the trailing edge that turns down while open. It is a native `<details>` element.

## Props

- `children` (`Snippet`), required. The content shown under the header while open.
- `title` (`string`), default `''`.
- `label` (`Snippet`), no default. A header of your own in place of `title` and `subtitle`, such as a heading with an `id`.
- `subtitle` (`string`), default `''`.
- `leading` (`Snippet`), no default.
- `open` (`boolean`), default `false`. Bindable.
- `name` (`string`), no default. Groups with the same name open one at a time.
- `showDivider` (`boolean`), default `true`.
- `class` (`string`), default `''`.

## Behaviour

- It opens and closes with no script: a click or a tap on the header, Enter or Space on it. The browser's find in page opens a closed group that holds a match.
- A screen reader hears the header as a control that is expanded or collapsed. Give it a name with `title` or `label`.
- `bind:open` follows the user. Set `open` alone to choose how it starts.
- The header is at least 44px, 52px with a subtitle. On toned glass (a `plain` list on `Glass`) the text follows the tone and hover and press shade away from it.
- Under reduced motion the chevron does not turn and a held header does not shrink. In a right to left layout the chevron points left while closed.
- The content has no padding of its own. Put `ListRow`s in it, or pad your own content.
- Opening a group from a link to an `id` in its `label` is yours to do: the header is always in view, so the browser does not open it.

## Example

```svelte
<List>
  <DisclosureGroup title="Advanced" subtitle="3 settings" bind:open={advancedOpen}>
    <ListRow>Proxy</ListRow>
    <ListRow>Private relay</ListRow>
  </DisclosureGroup>
  <DisclosureGroup>
    {#snippet label()}<h2 id="notes">Release notes</h2>{/snippet}
    <p>What changed.</p>
  </DisclosureGroup>
</List>
```

## Mistakes

- Putting a button or a link in the header. The whole header is the control, so a control inside it cannot be reached on its own.
- Leaving out both `title` and `label`, which leaves the header with no name.
