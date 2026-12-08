# Deprecated APIs

Do not use these in new code. They still work in 1.x and go in the next major version. `LensFilters` itself is not deprecated: it still supplies the squircle clip path.

| Component | Deprecated | Replacement |
| --- | --- | --- |
| `ListRow` | `swipeActions`, `swipeEdge` | `leadingSwipeActions` or `trailingSwipeActions` |
| `ListRow` | `allowsFullSwipe` | `leadingAllowsFullSwipe`, `trailingAllowsFullSwipe`. The new ones default to `true`. Pass `false` to keep the old behaviour. |
| `ListRow` | `onFullSwipe` | `onLeadingFullSwipe`, `onTrailingFullSwipe`. Without one, a full swipe clicks the edge-most action. |
| `NavigationBar` | `transparent` | Nothing. The bar is transparent at rest. Pass `scrolled` for content that scrolls in its own container. |
| `LensFilters` | `#glass-lens-refract` | Nothing. `Glass` no longer applies it. |
| `Glass` | `has-lensing` | Nothing. No rule styles the class. |
| `INTENSITY_CONFIG` | `displacementScale` | Nothing reads it. Use `blur` and `saturation`. |
| tokens | `--glass-displacement-scale` | Nothing reads it. |
| tokens | `--glass-shadow-inner` | Nothing. |

## Swipe migration

The old API had full swipe off. The new edges have it on, and with no callback a full swipe clicks the edge-most button. Keep the old behaviour explicitly:

```svelte
<!-- Before (deprecated) -->
<ListRow swipeEdge="trailing">
  {item.title}
  {#snippet swipeActions()}<button onclick={remove}>Delete</button>{/snippet}
</ListRow>

<!-- After, same behaviour -->
<ListRow trailingAllowsFullSwipe={false}>
  {item.title}
  {#snippet trailingSwipeActions()}
    <button style="background: var(--color-danger)" onclick={remove}>Delete</button>
  {/snippet}
</ListRow>
```
