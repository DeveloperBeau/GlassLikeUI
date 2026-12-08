# ScrollView

A scroll container, as SwiftUI's `ScrollView`, with optional edge fades where content meets glass chrome and pull to refresh (`.refreshable`).

## Props

- `children` (`Snippet`), required.
- `axis` (`'vertical' | 'horizontal' | 'both'`), default `'vertical'`.
- `showsIndicators` (`boolean`), default `true`.
- `edgeEffect` (`'none' | ScrollEdgeEffect`), default `'none'`.
- `edges` (`ScrollEdgeWhich`), default `'bottom'`.
- `edgeSize` (`string`), no default.
- `onRefresh` (`(() => void | Promise<void>) | undefined`), no default.
- `refreshThreshold` (`number | undefined`), no default.
- `class` (`string`), default `''`.

## Behaviour

- `onRefresh` turns on pull to refresh, with a mouse or a finger. The indicator stays up until the returned promise settles, including when it rejects. At the top, a finger that goes mostly down over its first 10px is kept from becoming a scroll, also on a carousel. A finger that goes sideways or up first, a scrolled list, and a touch inside an inner scroller that is scrolled down still scroll.
- `edgeEffect` fades the content at the chosen `edges` (`'soft'` or `'hard'`), for content that scrolls under a bar.
- A scroll container clips focus rings and glass shadows. Give it padding on every side if it holds glass or buttons.

## Example

```svelte
<ScrollView edgeEffect="soft" onRefresh={reload}>
  <List>
    <ListRow>{item.title}</ListRow>
  </List>
</ScrollView>
```
