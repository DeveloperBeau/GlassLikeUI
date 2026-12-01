# GlassLikeUI

Svelte component library with frosted glass materials. Pseudo-element
lensing, two-axis variant API, drag-snap sheets, View Transitions morph,
accessibility-aware out of the box, cross-platform typography.

Svelte 5 only. MPL-2.0 licensed.

## Install

```sh
npm install glasslikeui
```

Peer dependency: `svelte ^5.0.0`.

## Setup

Mount `LensFilters` once near the root of your app, and import the
stylesheets you want:

```svelte
<script>
  import { LensFilters } from 'glasslikeui';
  import 'glasslikeui/glasslikeui.css';
  import 'glasslikeui/lens.css';
  import 'glasslikeui/squircle.css';
  import 'glasslikeui/typography.css';
</script>

<LensFilters />
<!-- rest of app -->
```

Optional: wire browser accessibility prefs into the library's fallback
attributes on non-Safari browsers:

```svelte
<script>
  import { onMount } from 'svelte';
  import { syncAccessibilityPreferences } from 'glasslikeui';
  onMount(() => syncAccessibilityPreferences());
</script>
```

## Basic use

```svelte
<script>
  import { Glass, Button } from 'glasslikeui';
</script>

<Glass variant="regular" intensity="standard">
  {#snippet children()}
    <h2>Frosted card</h2>
    <Button variant="filled">Action</Button>
  {/snippet}
</Glass>
```

## Variants and intensity

`Glass` (and its consumers: `GlassCard`, `GlassSection`, `List`,
`TabView`) takes two orthogonal props:

- `variant` -- `regular` (default) or `clear`. Clear requires a
  `<GlassDimLayer />` companion for legibility.
- `intensity` -- `subtle`, `standard` (default), or `prominent`.
  Controls blur, edge displacement, and saturation together.

## Components

| Component                | Purpose                                          |
| ------------------------ | ------------------------------------------------ |
| `Glass`                  | Core frosted surface.                            |
| `GlassCard`              | Header / body / footer card.                     |
| `GlassSection`           | Titled section block.                            |
| `GlassEffectContainer`   | Groups glass siblings with shared shadow.        |
| `GlassDimLayer`          | Required under `variant="clear"`.                |
| `GlassMorph`             | Tag a subtree for View Transitions morph.        |
| `LensFilters`            | SVG filter defs (mount once).                    |
| `Sheet`                  | Bottom sheet with detents + drag-to-snap.        |
| `NavigationBar`          | Top chrome; supports `largeTitle` collapse.      |
| `NavigationLink`         | Pill-style link.                                 |
| `TabView`                | Floating tab bar.                                |
| `Button`                 | `filled` / `outlined` / `plain` / `tinted` / `destructive` / `glass` / `glassProminent`. |
| `IconButton`             | `plain` / `filled`.                              |
| `Toggle`                 | iOS-style switch over a native checkbox.         |
| `Badge`                  | `default` / `accent`.                            |
| `Text`                   | Dynamic-Type-aware text.                         |
| `Label`                  | Icon + title pair with SwiftUI label styles.     |
| `List` / `ListRow`       | Grouped list with insets and swipe actions.      |
| `HStack` / `VStack` / `ZStack` / `Grid` / `Spacer` / `Divider` / `ScrollView` | Layout primitives. |
| `SymbolImage`            | SVG icon renderer.                               |

## Glass shape

`Glass` takes a `shape` prop mirroring SwiftUI's
`glassEffect(_:in:)`. It overrides `cornerRadius` entirely.

```svelte
<Glass shape="capsule">...</Glass>
<Glass shape="circle">...</Glass>
```

- `rect` (default) -- uses the `cornerRadius` token.
- `capsule` -- fully rounded ends.
- `circle` -- 50% radius, locked to a 1:1 box.

`capsule` and `circle` always centre their content on both axes. A `rect`
centres its content the same way only when it holds a single text-level
child (`span`, `label`, `strong`, `b`, `em`, `small`, `svg` or `img`), so
panels and cards built from stacks, paragraphs and grids keep their layout.
Bare text directly inside a `rect` is not centred, wrap it in a `span`.

Buttons get the same treatment through the `glass` and
`glassProminent` variants, which read their blur and saturation from
the shared intensity tokens rather than duplicating them.

## Swipe actions and pull to refresh

`ListRow` accepts a `swipeActions` snippet, mirroring SwiftUI's
`.swipeActions(edge:allowsFullSwipe:)`:

```svelte
<ListRow allowsFullSwipe onFullSwipe={() => remove(item)}>
  {#snippet children()}{item.title}{/snippet}
  {#snippet swipeActions()}
    <button onclick={() => remove(item)}>Delete</button>
  {/snippet}
</ListRow>
```

`ScrollView` accepts an `onRefresh` handler, mirroring
`.refreshable`. The indicator stays up until the returned promise
settles -- including when it rejects:

```svelte
<ScrollView onRefresh={async () => await reload()}>
  ...
</ScrollView>
```

Dragging past the width of the action strip is damped by a rubber band
and never travels further than the row is wide. The strip grows to fill
exactly the space the row has uncovered, so it stays attached to the row
and the edge-most action (the last for trailing, the first for leading)
keeps its label centred as it stretches. Both rules use `:where()`, so
your own styles on the buttons still win.

Both are also available as standalone actions for your own markup.
They drive `--swipe-x` / `--refresh-pull` and `data-swipe-state` /
`data-refresh-phase`. Style off those. `swipeActions` also writes the
unsigned distance travelled to `--swipe-reveal` and sets
`data-swipe-dragging` while a drag is in progress. Pass `stateElement`
to mirror all of these onto an ancestor that your strip can read.

## Sheet

```svelte
<Sheet bind:isOpen title="Options" onClose={() => (selected = null)}>
  {#snippet children()}...{/snippet}
</Sheet>
```

A sheet with a `title` shows a header with the title centred and an icon-only
close button (`aria-label="Close"`) at the trailing side. The sheet is a modal
`dialog`, labelled by its title (or by an `aria-label` when there is none).

- Dragging the handle or the header moves the sheet between its detents.
  Presses on the close button or on interactive content never start a drag.
- The body drags too. A press in the content starts a drag once it pulls down
  with the content scrolled to the top. Taps, scrolling and controls in the
  content keep working, and a press on a button or field never drags. Under
  reduced motion the snap back and the exit are instant. On engines without
  directional `touch-action` (for example Safari on iOS), a touch pull on
  content that scrolls is a scroll, so touch users dismiss from the handle or
  the header there. Mouse and pen are not affected.
- Dragging down below the smallest detent follows the finger. Releasing past
  30% of that detent's height below it, or flicking down quickly, dismisses
  the sheet. Anything shorter snaps back. Set `interactiveDismissDisabled`
  to turn this off, mirroring SwiftUI. The close button, Escape and the
  backdrop still close the sheet.
- The sheet is a viewport tall and slides down to its detent. The content area
  ends at the bottom of the screen at every detent, so the end of long content
  can be scrolled into view. It resizes when a drag snaps. Remove any
  `margin-bottom` you added to `.sheet-content` to work around this.
- Every close path (button, Escape, backdrop, drag, or the parent setting
  `isOpen` to `false`) slides the sheet down and fades the backdrop before
  it unmounts. `isOpen` turns false and `onClose` fires when the close
  starts, and reopening during the slide cancels it. With
  `prefers-reduced-motion` or `data-reduced-motion="true"` the sheet
  unmounts immediately.

## Actions

| Export                           | Purpose                                                |
| -------------------------------- | ------------------------------------------------------ |
| `scrollEdge`                     | Fade a scroll container at edges meeting glass chrome. |
| `dragSnap`                       | Detent-based drag gesture (used by `Sheet`). Pass `onDismiss` to let a long pull or flick below the smallest detent dismiss. |
| `startSheetExit`                 | Slide a sheet down and out, then report completion.    |
| `swipeActions`                   | Swipe a row aside to reveal actions.                   |
| `refreshable`                    | Pull-to-refresh gesture.                               |
| `deviceMotion`                   | Ties the glass highlight angle to device tilt.         |
| `withGlassTransition`            | Wraps a DOM update in a view transition.               |
| `syncAccessibilityPreferences`   | Bridges `prefers-*` media to data-attrs at `:root`.    |
| `requestMotionPermission`        | Triggers the iOS user-gesture permission flow.         |

## Device motion (opt-in)

The `motion` prop on `Glass` ties the highlight angle to the device's
tilt. iOS Safari requires a **user-gesture permission grant** before
tilt events fire. You MUST call `requestMotionPermission()` from a
click or tap handler -- not from `onMount`, an effect, or module init.

```svelte
<script>
  import { Glass, requestMotionPermission } from 'glasslikeui';

  let permission = $state('pending');

  async function enable() {
    permission = await requestMotionPermission();
    // 'granted' | 'denied' | 'unavailable'
  }
</script>

{#if permission === 'pending'}
  <button onclick={enable}>Enable tilt effect</button>
{/if}

<Glass motion={permission === 'granted'}>
  {#snippet children()}...{/snippet}
</Glass>
```

Requirements:

- **User gesture** -- call inside `onclick` / `ontap` / form handler.
  Called outside a gesture, iOS silently returns `denied` without
  showing the prompt.
- **HTTPS** -- `http://localhost` works for dev; plain HTTP on a real
  device does not expose the API.
- **Per-origin** -- granted or denied once, then remembered. A denied
  decision can only be reset by the user in
  Settings -> Safari -> Advanced.
- **Non-iOS browsers** (Android Chrome, desktop Chrome / Firefox /
  Safari) grant access implicitly; the helper returns `'granted'`
  without any prompt on those.
- **Unsupported browsers** (no `DeviceOrientationEvent`) -- helper
  returns `'unavailable'` and the action is a no-op.

## Icons

A small SF-symbol-inspired set ships in `ICONS`. Register your own
before rendering:

```ts
import { registerIcons } from 'glasslikeui';
registerIcons({
  'custom-symbol': '<path d="..." />'
});
```

## Accessibility

Native preference handling with zero config:

- `prefers-reduced-transparency` -- surfaces go opaque, blur off
- `prefers-contrast: more` -- thicker borders, higher opacity
- `prefers-reduced-motion` -- transitions and motion highlights off

Cross-browser fallback attributes (flip at `:root`):

- `data-reduced-transparency="true"`
- `data-contrast="more"`
- `data-reduced-motion="true"`

Call `syncAccessibilityPreferences()` to manage these automatically.

`Sheet` is a modal dialog. While it is open or sliding out, the siblings of the
sheet and of each ancestor up to `body` get the `inert` attribute, and are
restored exactly when it closes. Ancestors are never made inert, and anything
you had already made inert stays inert. Tab and Shift+Tab wrap inside the
sheet, and focus returns to the element that opened it.

Under reduced transparency (the media query or
`data-reduced-transparency="true"` on `:root`, in both themes):

- `Glass`, and everything built on it, becomes solid: no blur, no lens filter
  and no blended highlight. The surface is `--glass-surface-color` with
  `--glass-surface-bg` (your `tint` included) painted over it, so recolour it
  with those two tokens.
- Glass `Button`s lose their blur and get a solid fill. `glassProminent`
  becomes solid accent.
- `Sheet` turns its blur off, including the backdrop blur
  (`--glass-backdrop-blur`), and its background becomes near opaque
  (`--glass-sheet-bg` at 0.98 alpha). `Menu` goes opaque with it.
- `NavigationBar` becomes near opaque too (`--glass-nav-bg` at 0.98 alpha).

No `!important` is needed. `Glass` still sets `--glass-blur` and the other
effect values inline; the rules replace the properties that read them.

Under reduced motion, `withGlassTransition` runs the update with no view
transition and returns `{ supported: false }`, and `GlassMorph` elements do not
animate even in a view transition you start yourself.

A `Button` with `href` and `disabled` renders a link with no `href`, marked
`aria-disabled="true"`. It cannot be focused or followed and does not call
`onclick`.

### Focus ring

Every focusable part draws one shared ring for keyboard users. Restyle all of
them, anywhere in the page, with these tokens:

| Token                       | Default                                  |
| --------------------------- | ---------------------------------------- |
| `--glass-focus-ring-color`  | `#3b8eea` dark, `#0071e3` light          |
| `--glass-focus-ring-width`  | `2px`                                    |
| `--glass-focus-ring-offset` | `2px`                                    |

The defaults hold 3:1 against the default dark and light surfaces; keep that if
you change the colour. The three tokens are unset by default (the per theme
colour lives in `--glass-focus-ring-color-default`), so a value you set wins in
both themes. `ListRow` and `MenuItem` sit in clipping containers, so their ring
is drawn inside, offset by minus the width. The ring rules have zero
specificity: any focus rule of your own beats them.

The `Sheet` close button focus ring is two tones, so it holds 3:1 on both the
dark and the light sheet. The outline follows the shared width and offset, and
follows `--glass-focus-ring-color` when that is set on `:root`. Override
`--sheet-focus-ring-inner` (the ring against the button) and
`--sheet-focus-ring-outer` (the outline) to rebrand it alone.

## Theming

All design tokens are CSS custom properties. Toggle dark / light with
the `data-theme` attribute on `:root`:

```html
<html data-theme="light">...</html>
```

Override any token via your own stylesheet, e.g.:

```css
:root {
  --color-accent: #FF6A00;
  --glass-radius-lg: 28px;
}
```

### Component tokens

These are unset by default, so you can set them on `:root` or on any ancestor.

| Token                     | Used by                                           | Default               |
| ------------------------- | ------------------------------------------------- | --------------------- |
| `--glass-track-checked`   | The checked `Toggle` track.                       | `--color-accent`      |
| `--color-on-accent`       | Labels on accent fills: filled `Button`, filled `IconButton` and `glassProminent`. | `white` |
| `--color-on-danger`       | The `destructive` `Button` label.                 | `white`               |
| `--glass-sheet-max-width` | `Sheet` width cap on viewports from 769px.        | `900px`               |

```css
.my-sheet {
  --glass-sheet-max-width: 1100px;
}
```

If you change `--color-accent` or `--color-danger` to a light colour, set the
matching label token and check for 4.5:1.

`glassProminent` fills with `--color-accent`, shaded toward black and slightly
see-through (84% opaque, a little darker on hover and again when pressed), with
a `--color-on-accent` label. With the default colours the label holds at least
4.5:1 over any backdrop. Your own pair needs more room than on a solid fill:
the shade darkens the accent and the backdrop shows through, so check it over
both black and white.

## Browser support

| Browser                | Support                                               |
| ---------------------- | ----------------------------------------------------- |
| Chrome / Edge 111+     | Full.                                                 |
| Safari 16.4+           | Full, including native `prefers-reduced-transparency`.|
| Firefox 115+           | Full. 103-114 works without edge lensing.             |
| Older                  | Opaque fallback via `@supports not`.                  |
| SSR                    | All actions guard `typeof window`.                    |

## Build / test

```sh
npm run package        # svelte-package build
npm test               # vitest once
npm run test:watch     # vitest watch
npm run test:coverage  # with v8 coverage
```

## License

Mozilla Public License 2.0 (MPL-2.0). Copyright (c) 2026 Beau Ayres. See `LICENSE`.
