---
name: glasslikeui
description: Use when building or editing Svelte 5 UI with the glasslikeui package, or when asked for an Apple Liquid Glass, iOS 26 or frosted glass look in a Svelte app. Covers setup, which component to use, the rules that keep the glass blur and adaptive text working, accessibility, and deprecated APIs.
---

# GlassLikeUI

Svelte 5 component library that mirrors iOS 26 Liquid Glass controls. Components are named after their SwiftUI counterparts (`VStack`, `Toggle`, `Sheet`). Reach for a library component and its tokens before writing UI by hand. Full prop tables are in [references/components.md](references/components.md).

## Setup

```sh
npm install glasslikeui   # peer dependency: svelte ^5.0.0
```

In the root layout, import the stylesheets once and mount `LensFilters` once:

```svelte
<script>
  import { onMount } from 'svelte';
  import { LensFilters, syncAccessibilityPreferences } from 'glasslikeui';
  import 'glasslikeui/glasslikeui.css'; // tokens, themes, adaptive tone
  import 'glasslikeui/lens.css';        // the glass surface layers
  import 'glasslikeui/squircle.css';    // .glass-squircle corners
  import 'glasslikeui/typography.css';  // --font-system font tokens
  let { children } = $props();
  onMount(() => syncAccessibilityPreferences()); // returns its cleanup
</script>

<LensFilters />
{@render children()}
```

- Import `glasslikeui.css` and `lens.css` or glass renders without its tokens or its blur layers.
- `LensFilters` supplies the clip path that `.glass-squircle` uses. Mount it once, near the root, not per component.
- The default theme is dark. Set `data-theme="light"` on `<html>` for light. Override tokens on `:root`, such as `--color-accent`.
- `syncAccessibilityPreferences()` mirrors `prefers-reduced-transparency`, `prefers-contrast: more` and `prefers-reduced-motion` onto `<html>` as `data-reduced-transparency="true"`, `data-contrast="more"` and `data-reduced-motion="true"`. Set those attributes yourself only to force a mode.
- `typography.css` does not restyle the page. Opt in with `body { font-family: var(--font-system); }`.

## Component map

| Need | Use | Key props |
| --- | --- | --- |
| Row, column, overlay | `HStack`, `VStack`, `ZStack` | `spacing`, `alignment`, `padding`; `HStack` also `justify`, `wrap` |
| Grid, gap, rule | `Grid`, `Spacer`, `Divider` | `columns`, `minItemWidth`; `minLength`; `orientation` |
| Scrolling, pull to refresh | `ScrollView` | `axis`, `edgeEffect`, `onRefresh` |
| Glass surface | `Glass` | `variant`, `intensity`, `shape`, `tone`, `tint`, `padding`, `interactive` |
| Card, titled block | `GlassCard`, `GlassSection` | `header`/`footer` snippets; `title`, `subtitle` |
| Clear glass over media | `Glass variant="clear"` + `GlassDimLayer` | `opacity`, `gradient` |
| Merge adjacent glass | `GlassEffectContainer` | `spacing`, `direction`, `merge` |
| Morph between views | `GlassMorph` + `withGlassTransition()` | `id` |
| Action | `Button` | `variant`, `size`, `shape`, `buttonRole`, `loading`, `href` |
| Icon action | `IconButton` + `SymbolImage` | `label`, `variant` (`plain`, `filled`, `glass`, `glassProminent`) |
| On/off | `Toggle` | `label`, `bind:checked`, `appearance`, `knob` |
| Pick one of a few | `SegmentedControl` | `label`, `segments`, `bind:value` |
| Pick a number | `Slider` | `label`, `bind:value`, `min`, `max`, `step`, `valueText` |
| Busy or progress | `ProgressView` | `value`, `total`, `progressViewStyle`, `label` |
| Count, dot, tag | `Badge` | `count`, `dot`, `label`, `variant` |
| Rows of content | `List` + `ListRow` | `style`; `subtitle`, `leading`, `trailing`, swipe snippets |
| Top bar | `NavigationBar` | `title`, `largeTitle`, `leading`, `trailing`, `scrolled` |
| Nav link pill | `NavigationLink` | `href`, `active` |
| Tab bar | `TabView` | `tabs`, `bind:activeTab`, `label`, `minimizeBehavior`, `bottomAccessory` |
| Toolbar of controls | `Toolbar`, `ToolbarItemGroup`, `ToolbarSpacer` | `label`; `label`, `variant`; `sizing` |
| Bottom sheet | `Sheet` | `bind:isOpen`, `title`, `detents`, `modal`, `inset` |
| Anchored panel | `Popover` | `label` snippet or `anchor`, `title`, `align` |
| Pull-down menu | `Menu`, `MenuItem`, `MenuSection`, `MenuSubmenu` | `label` snippet; `icon`, `checked`, `disabled`, `destructive` |
| Decision dialog | `Alert` | `bind:isOpen`, `title`, `message`, `actions`, `textField` |
| Confirmation list | `ActionSheet` | `bind:isOpen`, `title`, `actions`, `anchor` |
| Text, icon with title | `Text`, `Label` | `size`, `weight`, `color`; `title`, `systemImage`, `labelStyle` |
| Icon | `SymbolImage` | `name` (SF Symbol style, such as `trash`), `size`, `color` |

Choosing:

- `Button` variants: `filled` (default), `outlined`, `plain`, `tinted`, `destructive`, `glass`, `glassProminent`. Over photos or busy backdrops use `filled`, `glass` or `glassProminent`. The see-through `outlined`, `plain` and `tinted` only hold contrast on plain theme surfaces.
- For a destructive action prefer `buttonRole="destructive"` on the variant you want. `buttonRole="confirm"` sets the label semibold.
- Use `SegmentedControl` to pick a value. Use `TabView` to switch between views with their own content.
- `List` draws rows on an opaque card, not on glass, as the HIG keeps glass for floating controls. Set the page background yourself.
- `Alert` and `ActionSheet` take `AlertAction` objects: `{ label, role?: 'cancel' | 'destructive', preferred?, disabled?, onclick? }`. Give one `cancel` action so Escape can dismiss.
- Icons: `SymbolImage` knows a set of names in `ICONS`. Add your own with `registerIcons()` before rendering.
- Svelte 5 only: pass content as snippets (`{#snippet trailing()}...{/snippet}`), callbacks as props (`onclick`, `onchange`), and two-way state with `bind:`.

## Glass rules

The blur comes from a `backdrop-filter` layer inside each surface. These break it, so never do them:

- Never put `opacity`, `filter`, `clip-path` or `mask` on a glass surface (`Glass` or anything built on it, glass buttons included).
- Never put `mix-blend-mode` on `.glass-content`.
- Never put `transform`, `filter` or `contain` on an ancestor of `TabView` or other fixed chrome: it re-anchors `position: fixed`.
- Keep a glass surface positioned (`relative`, `absolute`, `fixed` or `sticky`). A class you pass may change which one.
- `variant="clear"` needs a `GlassDimLayer` companion for legibility over busy media.
- Restyle through tokens, not internals. Do not target library pseudo-elements (`::before`, `::after`) or internal class chains. Do not select library children by position (`:first-child`, `:nth-child`). Select documented classes such as `.sheet-close-btn`, or use a prop.
- Tokens worth knowing: `--color-accent`, `--color-on-accent`, `--color-danger`, `--color-text`, `--glass-radius-sm|md|lg|xl|full`, `--glass-surface-color`, `--glass-button-fill`, `--glass-track`, `--glass-slider-fill`, `--glass-segmented-thumb`, `--glass-list-background`, `--glass-sheet-max-width`, `--glass-focus-ring-color`. Set them on `:root` or an ancestor.
- A wrapper that sets `--color-accent` or `--color-danger` from a stylesheet needs `class="glass-accent-scope"` so hover and press shades follow it.
- Do not rebuild a component from `div`s with your own `backdrop-filter`. If you need glass on your own element, wrap it in `Glass`.

## Adaptive tone

As on iOS 26, text and glyphs on glass flip between dark and light to suit what is behind the glass, not the theme. Every `Glass` does this by default (`tone="auto"`), and so does everything built on it.

- Do not hard-code a text colour on glass (`color: white`, `color: #1d1d1f`, `Text color="white"`). Plain text inside `Glass` already inherits the right colour.
- For your own styled text or icons on glass, read the tone tokens with the theme colour as fallback:
  - `color: var(--glass-fg, var(--color-text))` for primary text
  - `color: var(--glass-fg-secondary, var(--color-text-secondary))` for secondary text
  - `color: var(--glass-fg-accent, var(--color-accent))` for accent text
- `Text` sets its colour from `--color-text` and its siblings, so it keeps the theme colour on glass. On glass, prefer plain elements, `Label` (which inherits), or a class that reads `--glass-fg`.
- The tone is estimated from the CSS colours behind the glass. Images, video, canvas, iframes and inline SVG are not read. Mark them, or the section that holds them, with `data-glass-backdrop="dark"` or `data-glass-backdrop="light"`. Leave a mid-grey image unmarked: the glass then keeps the theme colours.
- An overlay with `pointer-events: none` is invisible to the estimate. Put `data-glass-backdrop` on the element under it.
- After script swaps what is behind fixed glass with nothing scrolling (a route change, a new hero image), call `refreshAdaptiveTone()`.
- Force a tone when you know the backdrop: `tone="dark"` (dark backdrop, light text) or `tone="light"`. Use `tone="theme"` for a surface whose fill is opaque enough or that sits over a backdrop running dark to light.
- Turn it off for a page or region with `data-glass-adaptive="off"` on `<html>` or a wrapper.
- For a surface of your own, use the action: `<div use:adaptiveTone={{ tone: 'auto' }}>`.

## Accessibility

The library implements the ARIA roles and keyboard patterns. Give it names and do not fight it.

- Always name controls. Required: `Toggle` `label`, `Slider` `label`, `SegmentedControl` `label`, `Toolbar` `label`, `Alert` `title`, `MenuSubmenu` `label`. Effectively required: `IconButton` `label` (else the button has no name), `TabView` `label`, `ActionSheet` `title` or `label`, `Popover` `title`, `ProgressView` `label` or `accessibilityLabel`, `Badge` `label` with `count` or `dot`.
- Keyboard handling is built in: roving focus in `TabView`, `SegmentedControl` and `Toolbar`, arrow keys in `Menu`, focus traps in modal `Sheet`, `Alert` and `ActionSheet`, Escape to close, focus return to the opener. Do not add your own `tabindex`, `keydown` handlers or `role` to these parts.
- Reduced motion, reduced transparency, more contrast and forced colours are handled in the library CSS. Do not add animations to library parts that ignore `prefers-reduced-motion`. Do not re-add blur or see-through fills under reduced transparency.
- The shared focus ring is drawn for you. Restyle it with `--glass-focus-ring-color` and `--glass-focus-ring-halo-color` (keep them at least 9:1 apart). Never remove `outline` on focus.
- A `Sheet` is modal by default: the rest of the page goes `inert` while it is open. Use `modal={false}` when the page must stay usable.
- If you change `--color-accent` or `--color-danger`, check the label pairs (`--color-on-accent`, `--color-on-danger`) for 4.5:1.
- `requestMotionPermission()` (for `Glass motion`) must run inside a click or tap handler, never in `onMount`.

## Deprecated APIs

Do not use these in new code. They still work in 1.x and go in the next major version.

| Deprecated | Use instead |
| --- | --- |
| `ListRow` `swipeActions`, `swipeEdge`, `allowsFullSwipe`, `onFullSwipe` | `leadingSwipeActions`, `trailingSwipeActions`, `leadingAllowsFullSwipe`, `trailingAllowsFullSwipe`, `onLeadingFullSwipe`, `onTrailingFullSwipe` |
| `NavigationBar` `transparent` | Nothing. The bar is transparent at rest by default. Pass `scrolled` for content that scrolls in its own container. |
| `#glass-lens-refract` filter | Nothing. `Glass` no longer applies it. Do not apply it yourself. |
| `has-lensing` class | Nothing. No rule styles it. |
| `displacementScale` in `INTENSITY_CONFIG` | Nothing reads it. Use `blur` and `saturation`. |
| `--glass-displacement-scale` token | Nothing reads it. |
| `--glass-shadow-inner` token | Nothing. |

`LensFilters` itself is not deprecated: it still supplies the squircle clip path.

## Common mistakes

Glass with a fade:

```svelte
<!-- Incorrect: opacity on the surface kills the blur -->
<Glass style="opacity: 0.8">...</Glass>

<!-- Correct: pick a lighter material, or tint it -->
<Glass intensity="subtle">...</Glass>
```

Hard-coded text colour on glass:

```svelte
<!-- Incorrect: unreadable when the backdrop turns light -->
<Glass><h2 style="color: white">Now playing</h2></Glass>

<!-- Correct: inherits the adaptive tone -->
<Glass><h2>Now playing</h2></Glass>

<style>
  .caption { color: var(--glass-fg-secondary, var(--color-text-secondary)); }
</style>
```

Glass over a photo:

```svelte
<!-- Incorrect: the image is not read, so the tone guesses from the page -->
<section><img src={hero} alt="" /><Glass>...</Glass></section>

<!-- Correct -->
<section data-glass-backdrop="dark"><img src={hero} alt="" /><Glass>...</Glass></section>
```

Icon button without a name:

```svelte
<!-- Incorrect -->
<IconButton onclick={share}><SymbolImage name="square.and.arrow.up" /></IconButton>

<!-- Correct -->
<IconButton label="Share" variant="glass" onclick={share}>
  <SymbolImage name="square.and.arrow.up" />
</IconButton>
```

Hand-rolled switch:

```svelte
<!-- Incorrect -->
<input type="checkbox" class="my-switch" bind:checked={wifi} />

<!-- Correct: role="switch", focus ring, reduced motion, drag knob -->
<Toggle label="Wi-Fi" bind:checked={wifi} />
```

Deprecated swipe API:

```svelte
<!-- Incorrect -->
<ListRow swipeEdge="trailing">
  {#snippet swipeActions()}<button onclick={remove}>Delete</button>{/snippet}
  {item.title}
</ListRow>

<!-- Correct -->
<ListRow>
  {item.title}
  {#snippet trailingSwipeActions()}
    <button style="background: #d70015" onclick={remove}>Delete</button>
  {/snippet}
</ListRow>
```

Alert actions:

```svelte
<!-- Incorrect: two actions and no cancel, so Escape does nothing -->
<Alert bind:isOpen title="Delete photo?" actions={[{ label: 'Keep' }, { label: 'Delete', onclick: remove }]} />

<!-- Correct -->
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

Route swap behind a fixed bar:

```ts
// SvelteKit; any router hook that runs after the swap works
import { afterNavigate } from '$app/navigation';
import { refreshAdaptiveTone } from 'glasslikeui';
afterNavigate(() => refreshAdaptiveTone());
```

Restyling internals:

```css
/* Incorrect */
.sheet-header > :first-child { color: red; }
.button::before { background: rgba(255, 255, 255, 0.4); }

/* Correct */
.sheet-close-btn { --glass-focus-ring-color: #ffcc00; }
:root { --glass-button-fill: rgba(255, 255, 255, 0.4); }
```

## More

- Props for every component: [references/components.md](references/components.md)
- The package README covers each component in depth: `node_modules/glasslikeui/README.md`
- Upgrade notes per version: `node_modules/glasslikeui/UPGRADING.md`
