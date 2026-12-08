# TabView

The iOS 26 floating tab bar with its content panel, as SwiftUI's `TabView`. Supports badges, a search tab, a bottom accessory and minimise on scroll.

## Props

- `tabs` (`Tab[]`), required.
- `activeTab` (`string`), default `tabs[0]?.id || ''`. Bindable.
- `children` (`Snippet<[string]>`), no default. Receives the active tab id.
- `position` (`'top' | 'bottom'`), default `'bottom'`.
- `inline` (`boolean`), default `false`.
- `onchange` (`(id: string) => void`), no default.
- `label` (`string`), no default.
- `bottomAccessory` (`Snippet<[{ placement: AccessoryPlacement }]>`), no default.
- `minimizeBehavior` (`TabBarMinimizeBehavior`), default `'never'`.
- `class` (`string`), default `''`.

`tabs` items: `{ id, label, icon?, badge?, badgeLabel?, role?: 'search' }`. `icon` is a snippet. `badge` is a count, a short text or `true` for a dot. `children` receives the active tab id. `bottomAccessory` receives `{ placement }`, `'expanded'` or `'inline'`.

## Accessibility

A WAI-ARIA tabs pattern: a `tablist` named by `label`, roving focus, Left and Right to move (swapped under `dir="rtl"`), Home and End. Pass `label`. The content panel is a Tab stop.

## Layout

- The bar is `position: fixed` at the bottom (or top). Keep `transform`, `filter` and `contain` off its ancestors.
- With a search tab, an accessory or `minimizeBehavior`, the bar sits in `.tab-dock`. Position `.tab-dock`, not `.tab-bar-container`. The fixed dock pads the end of the content by its own height, accessory included, as the single bar does.
- Tabs on glass follow the adaptive tone. The selected tab reads `--glass-fg-accent`.

## Example

```svelte
<TabView
  bind:activeTab
  label="Sections"
  minimizeBehavior="onScrollDown"
  tabs={[
    { id: 'home', label: 'Home' },
    { id: 'inbox', label: 'Inbox', badge: 3 },
    { id: 'search', label: 'Search', role: 'search' }
  ]}
>
  {#snippet children(id)}<p>Showing {id}</p>{/snippet}
</TabView>
```

## Mistakes

- Using `TabView` to pick a value: use [SegmentedControl](SegmentedControl.md).
- Moving `.tab-bar-container` with page CSS when the dock is in use.
