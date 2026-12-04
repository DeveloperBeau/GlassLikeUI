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
| `Popover`                | Panel anchored to its source; a sheet on compact widths. |
| `Alert`                  | Centred alert with roles and an optional field.  |
| `ActionSheet`            | Confirmation dialog that grows from its source.  |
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
| `Menu` / `MenuItem` / `MenuSection` / `MenuSubmenu` | Pull-down menu with sections, submenus, checkable and disabled items. |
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
close button (`aria-label="Close"`) at the leading side, as on iOS 26 sheets.
The sheet is a modal `dialog`, labelled by its title (or by an `aria-label`
when there is none).

- `closePlacement` picks the side of the close button: `'leading'` (the
  default) or `'trailing'`, the placement before 1.9. The sides are logical:
  under `dir="rtl"` leading is the right. The button moves in the DOM as well,
  so Tab reaches it first in the header when it leads. The title stays centred
  either way. The header carries `data-close-placement` with the value in use.
  Either way the button sits 4px in from the header's padding, so the two
  placements are mirror images.
- The title and the close button glyph use `--color-text` and
  `--color-text-secondary` when the page sets them. Unset, they fall back to
  `--glass-text-color-default`: `#f5f5f7` in the dark theme and `#1d1d1f` in
  the light one.

```svelte
<Sheet bind:isOpen title="Options" closePlacement="trailing">
  {#snippet children()}...{/snippet}
</Sheet>
```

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

## Popover

```svelte
<Popover title="Share">
  {#snippet label()}Share{/snippet}
  <p>Anyone with the link can view.</p>
</Popover>
```

`Popover` renders a trigger from `label` and shows its content in a glass
panel anchored to it. To anchor to a control of your own, leave out `label`
and pass the element as `anchor`, then open it with `bind:isOpen`.

- On a regular width the panel sits 8px below its source (above when there is
  no room), lined up by `align` (`'start' | 'center' | 'end'`, default
  `'center'`, logical so swapped under `dir="rtl"`), and kept 8px inside the
  viewport. It grows out of the source, as popovers do on iOS 26. It follows
  the source as the page scrolls or resizes.
- It is a non-modal `dialog` named by `title`, else by the trigger. Focus moves
  to its first focusable element (or the panel). Escape, with focus in the
  panel or on the source, closes it and returns focus to the source. Escape
  elsewhere on the page is left alone, and so is an Escape that something
  inside handled first, such as a `Menu` or a nested `Popover`. A press outside
  closes it.
- Under 600px wide it becomes a modal sheet inset from the screen edges, as on
  iPhone: the page behind is inert, Tab stays inside, and a tap on the dimmed
  backdrop or Escape closes it. Set `compactAdaptation="popover"` to keep the
  anchored popover instead.
- Where the browser supports the `popover` attribute the panel goes in the top
  layer, so no ancestor's `overflow` or stacking clips it.
- `onClose` fires once each time it closes. Under reduced motion it fades in
  with no grow or slide.

## Menu

```svelte
<Menu morph>
  {#snippet label()}Options{/snippet}
  {#snippet children()}
    <MenuSection title="Edit" size="medium">
      <MenuItem icon="doc.on.doc" onclick={copy}>Copy</MenuItem>
      <MenuItem icon="trash" destructive disabled>Delete</MenuItem>
    </MenuSection>
    <MenuSection>
      <MenuItem checked={grid} onclick={() => (grid = !grid)}>Show grid</MenuItem>
      <MenuSubmenu label="Sort by">
        <MenuItem checked={sort === 'name'} onclick={() => (sort = 'name')}>Name</MenuItem>
        <MenuItem checked={sort === 'date'} onclick={() => (sort = 'date')}>Date</MenuItem>
      </MenuSubmenu>
    </MenuSection>
  {/snippet}
</Menu>
```

- `MenuSection` groups items (`role="group"`, named by `title`) and is set off
  from its neighbours by a wider band. `size` mirrors UIMenu's element sizes:
  `'large'` (the default list), `'medium'` (a row, icon over title) or
  `'small'` (a row of icons, the title kept as the accessible name).
- `MenuItem` takes `checked` to become a `menuitemcheckbox` with a checkmark,
  and `disabled` to dim it. A disabled item stays focusable, as the menu
  pattern asks, but does nothing and does not close the menu. A disabled link
  item drops its `href`.
- `MenuSubmenu` opens its items in place under it, as on iOS. Click, Enter,
  Space or ArrowRight opens it and focuses its first item; ArrowLeft or Escape
  closes only the submenu and returns focus to its item. The arrows swap
  under `dir="rtl"`. Up and Down move within the menu that has focus.
- `morph` grows the panel out of the trigger instead of the default scale and
  fade. Under reduced motion it only fades.

## Alert and ActionSheet

Both take a list of `AlertAction`s, mirroring SwiftUI's `.alert` and
`.confirmationDialog` with button roles:

```ts
interface AlertAction {
  label: string;
  role?: 'cancel' | 'destructive';
  preferred?: boolean; // drawn filled; Return in the text field runs it
  disabled?: boolean;
  onclick?: () => void;
}
```

```svelte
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

- `Alert` is a modal `alertdialog`, named by its title and described by its
  message. The page behind is inert, Tab stays inside, and focus returns to
  the element that had it when the alert closes.
- One or two short buttons sit in a row, the cancel button leading. Three or
  more, or a label longer than 14 characters, stack, with the cancel button
  last. With no actions the alert shows a single OK button.
- Focus starts on the text field if there is one, else on the cancel button,
  else on the first button that is not destructive (the least destructive
  choice, as the WAI-ARIA alertdialog pattern asks).
- Escape runs the cancel action. An alert with one button and no cancel, such
  as an OK alert, runs that button. An alert with two or more actions and no
  cancel ignores Escape by design: the WAI-ARIA alertdialog pattern lets an
  alert that needs a decision stay open, and iOS does the same. Give it a
  `cancel` action if Escape should dismiss it. A click outside never closes an
  alert: the choice has to be made.
- `textField` (`{ label, placeholder?, type? }`) adds a field above the
  buttons, its text bound through `bind:value`. Return in the field runs the
  `preferred` action.
- Choosing an action sets `isOpen` to `false`, runs its `onclick`, then calls
  `onClose`. A disabled action does nothing.

```svelte
<button bind:this={source} onclick={() => (isOpen = true)}>Discard</button>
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

- `ActionSheet` is a modal `alertdialog`, named by its `title`, or by `label`
  (`'Actions'` by default) when there is none.
- With an `anchor` on a regular width (600px and up) it grows out of that
  control, as iOS 26 does, and does not draw its Cancel button: a click
  outside or Escape cancels instead. The button is still there for screen
  readers (touch VoiceOver has no Escape key) and the keyboard, hidden from
  sight until it has focus. Focus starts on the least destructive visible
  action. When every visible action is destructive (a "Delete Photo, Cancel"
  sheet), focus starts on the sheet itself, so one Return never deletes and
  the sheet opens without Cancel, as on iOS. Tab still reaches Cancel.
  Cancel shows beside the sheet, on the side away from the anchor, without
  pushing the sheet's rows. The side the sheet takes is chosen when it opens,
  with room for Cancel on the far side where the window allows, and kept
  until it closes, so nothing moves under the pointer. Without an
  anchor, or on a compact width, it rises from the bottom edge with the
  cancel action in a group of its own.
- Escape and a click outside run the cancel action. With no cancel action they
  just close the sheet. While the cancel action is disabled they do nothing.
- Under `prefers-reduced-motion` or `data-reduced-motion="true"` the alert and
  the action sheet fade in, with no scale, slide or grow. Under reduced
  transparency their panels turn opaque, like the sheet.
- Text uses `--color-text` when the page sets it, else
  `--glass-text-color-default`. Destructive labels use the danger text colour.
  `--glass-alert-radius` (34px) and `--glass-action-sheet-radius` (28px) set
  the corners.
- A list with two cancel actions or an empty label logs a console warning.
- Where the browser supports the `popover` attribute, the alert and the
  action sheet are shown in the top layer, so one opened from a `Popover` is
  drawn above it and is not clipped by it. Elsewhere they sit at `z-index`
  1100.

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

Under reduced transparency (the media query, or
`data-reduced-transparency="true"` on `:root` or on any element around the
parts, in both themes):

- `Glass`, and everything built on it, loses its blur, lens filter and blended
  highlight. `--glass-opacity` becomes 1, so the default background is solid
  `--glass-surface-color`, and a `tint` is painted over a solid base of that
  colour. A background of your own that works normally works here too, and so
  does your own `--glass-surface-bg`: both are left as you set them, see-through
  ones included, so keep them opaque enough for their text.
- To recolour surfaces, set `--glass-surface-color` on `:root`. To recolour one
  surface, set `--glass-surface-bg` or `tint` on it. `--glass-surface-color` set
  on a single surface does not change its default background, with or without
  reduced transparency, because `--glass-surface-bg` is resolved on `:root`.
- Glass `Button`s lose their blur and get a solid fill. `glassProminent`
  becomes solid accent with its `--color-on-accent` label.
- `Sheet` turns its blur off, including the backdrop blur
  (`--glass-backdrop-blur`), and its background becomes near opaque
  (`--glass-sheet-bg` at 0.98 alpha). `Menu` goes opaque with it.
- `NavigationBar` becomes near opaque too (`--glass-nav-bg` at 0.98 alpha).

The empty `::before` layer is removed from `Glass` and glass `Button`s, so a
`::before` rule of your own for the fill cannot cover the solid one, and
contrast checkers can read the background. A tinted `Glass` keeps the layer to
paint its tint, so a checker may report its text as incomplete.

On an element inside the page, the attribute also makes `--glass-surface-bg`
solid `--glass-surface-color` there, in place of a value you set on `:root`, and
the light theme is still read from `:root`. To switch the preference for the
whole page, put the attribute on `:root`.

With the media query, the library's values (`--glass-opacity`, the blurs,
`--glass-sheet-bg` and `--glass-nav-bg`) are declared on `:root:root`, so your
plain `:root` values for them do not keep sheets and bars see-through before any
script has run. A selector of the same weight loaded later, such as
`:root[data-theme='dark']`, or a heavier one, still wins, so give such rules
solid values under the media query. To use your own solid colours there,
outrank the library:

```css
@media (prefers-reduced-transparency: reduce) {
  :root:root:root {
    --glass-sheet-bg: #101820;
    --glass-nav-bg: #101820;
  }
}
```

No `!important` is needed. `Glass` still sets `--glass-blur` and the other
effect values inline; the rules replace the properties that read them. Asking
for more contrast at the same time leaves surfaces solid.

Under reduced motion, `withGlassTransition` runs the update with no view
transition and returns `{ supported: false }`, and `GlassMorph` elements do not
animate even in a view transition you start yourself.

A `Button` with `href` and `disabled` renders a link with no `href`, marked
`aria-disabled="true"`. It cannot be focused or followed and does not call
`onclick`.

### Focus ring

The library's buttons, links, rows, tabs, menu items and switch draw one shared
ring for keyboard users. Restyle the rings with these tokens, set on `:root` or
on any ancestor:

| Token                           | Default                              |
| ------------------------------- | ------------------------------------ |
| `--glass-focus-ring-color`      | `#9ecbff` dark, `#00408a` light      |
| `--glass-focus-ring-halo-color` | `#000000` dark, `#ffffff` light      |
| `--glass-focus-ring-width`      | `2px`                                |
| `--glass-focus-ring-offset`     | `2px`                                |

The ring has two tones, because no single colour holds 3:1 against every
backdrop: the outline, and a halo that fills the gap inside it (inside the
outline on `ListRow` and `MenuItem`). With the defaults, one tone or the other
holds 3:1 against any backdrop. If you change either colour, keep the two at
least 9:1 apart, or set the halo to `transparent` and check the single ring
against your backgrounds. The four tokens are unset by default (the per theme
colours live in the `-default` tokens), so a value you set wins in both themes.
The halo is a `box-shadow`. On `Button` it has to outrank the variant shadows, so
a `box-shadow` of yours needs more than two classes to replace it there. `ListRow` and `MenuItem` sit in clipping containers, so their ring
is always drawn inside, offset by minus the width. The colour, width and style
rules have zero specificity, so any focus rule of your own beats them. The
inward offsets are the exception, so that an ordinary
`:focus-visible { outline-offset: 2px }` of yours cannot push a ring out where
it is cut off. Their selectors weigh two classes on `ListRow` and `MenuItem`,
three on a part marked `data-focus-ring="inset"` and four on a `Toggle` track
marked that way. To change one on purpose, use a heavier selector.

A container that clips can also cut off the ring of a part flush against its
edge: a full width `Button` in `<Glass padding="none">`, in a `ScrollView` or at
the top of `Sheet` content. When `Button`, `IconButton`, a `TabView` item,
`NavigationLink`, the `Menu` trigger or `Toggle` takes focus with no room for
its ring, it sets `data-focus-ring="inset"` and draws the ring inside, in its
label colour unless `--glass-focus-ring-color` is set. A colour you set should
then stand out on the part's own fill as well as on the page. This is measured
when the part takes focus.

The `Sheet` close button focus ring is two tones, so it holds 3:1 on both the
dark and the light sheet. It follows the shared width and offset, and
`--glass-focus-ring-color`, when set on any ancestor, replaces its outer tone.
Without that, `--sheet-focus-ring-outer` colours the outline, and
`--sheet-focus-ring-inner` the ring against the button. To give this button its
own colour while a shared one is set, set `--glass-focus-ring-color` on
`.sheet-close-btn`.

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
| `--color-text`            | Text, including the `Sheet` title and header.     | the page's; the `Sheet` header falls back to `--glass-text-color-default` (`#f5f5f7` dark, `#1d1d1f` light) |
| `--glass-button-fill`     | The resting fill of the plain `glass` `Button`. You own its contrast. | see below |
| `--glass-button-fill-hover` | Its hover fill.                                 | `--glass-button-fill`, else the library hover fill |
| `--glass-button-fill-active` | Its pressed fill.                              | `--glass-button-fill`, else the library pressed fill |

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

The plain `glass` `Button` is see-through, and its default label holds 4.5:1
(WCAG 2.2 AA) at rest, on hover and when pressed, over any backdrop, in both
themes: smoked glass under a light label in the dark theme, and white glass,
55% opaque or more, under a dark label in the light one. This takes your
`--color-text` to be light in the dark theme (about `#f5f5f7`) and dark in the
light theme (about `#1d1d1f`); the library does not set it. The button's edge
can be faint against a backdrop of a similar grey.

Change the fill with `--glass-button-fill` and, if you want hover and press
feedback with it, the `-hover` and `-active` tokens. A fill of your own owns its
contrast: check the label against it over your lightest and darkest backdrops.
Reduced transparency ignores all three. Use them instead of styling the
button's `::before`.

### Text and fill colours (WCAG 2.2 AA)

With the default colours, the labels of these hold 4.5:1 (WCAG 2.2 AA 1.4.3) at
rest, on hover and when pressed, measured from painted pixels in Chromium and
WebKit.

Solid fills, over any backdrop: `filled` `Button` and `IconButton` (4.70 rest,
5.38 hover and press at the lowest), `destructive` `Button` (4.72, 5.43, 6.11),
`glassProminent` and the plain `glass` `Button` (see above).

See-through variants, over the surfaces of their theme: `outlined`, `plain` and
`tinted` `Button`s, accent `Badge`, the active `TabView` item, `Text` with
`color="accent"` or `"danger"`, and a destructive `MenuItem`. The lowest measured
over the dark theme's black, `rgb(28, 28, 30)`, `rgb(53, 53, 55)` and
`rgb(64, 64, 66)`, and the light theme's white, `rgb(242, 242, 247)` and
`rgb(224, 224, 224)`, is 4.87:1. They do not hold over every backdrop, and no
colour can: text that contrasts with both black and white fails against a grey
or saturated colour in between. Over white in the dark theme, black in the light
theme or a saturated colour they measure from 1.0 to 1.3:1. Use `filled`,
`glassProminent` or `glass` over busy backdrops.

Text in the accent or danger colour is the colour mixed toward white in the dark
theme and toward black in the light one, worked out from `--color-accent` or
`--color-danger` where the part is, so it follows a wrapper's own colour with
nothing to mark:

| Token                                | Default                                  |
| ------------------------------------ | ---------------------------------------- |
| `--color-accent-text`                | the accent, 33% (dark) or 72% (light) toward white or black |
| `--color-accent-text-hover`          | the same at 26% (dark) or 62% (light)    |
| `--color-danger-text`                | the danger colour, 30% (dark) or 78% (light) |

They are unset by default. The strengths and direction are
`--glass-accent-text-strength`, `--glass-accent-text-strength-hover`,
`--glass-danger-text-strength` and `--glass-text-toward`. If you set an accent
that suits the other theme, such as a pale accent in the light theme, set
`--color-accent-text` yourself.

**What an override owns.** The numbers above are for the library's default
colours. A `--color-accent`, `--color-danger`, `--color-on-accent`,
`--color-on-danger`, `--color-accent-text`, `--color-danger-text` or glass fill
token of your own makes its contrast yours to check. Your values on `:root` for
`--color-accent-hover`, `--color-danger-hover` and the other shades still apply.
`--color-accent-hover` and `--color-danger-hover` default to the colour mixed 92%
with black, because a white label on a lighter shade falls below 4.5:1. The
default `--color-danger` is `#d23c3c`, the lightest red a white label holds 4.5:1
on.

The active `NavigationLink` has an accent fill of its own and a `--color-on-accent`
label, like a filled `Button`, so it holds over any page or bar: 4.70 at rest,
5.38 on hover and 6.10 when pressed, in both themes and in the reduced-transparency
and increased-contrast modes. It was white with no fill, 1.00:1 on a light page.

Not met: `SymbolImage` icons in the accent colour are non-text and need 3:1: the default blue is 2.2:1
on `rgb(64, 64, 66)`.

### A wrapper with its own accent

`--color-accent-hover`, `-active`, `-10`, `-15`, `-25`, `-50` and
`--color-danger-hover` and `-active` are worked out on `:root`, where you can
still override them. Text in the accent or danger colour is worked out in the
part itself, so a wrapper's colour reaches it without a mark. A wrapper that sets `--color-accent` or `--color-danger`
inline works them out again from its own colour. A wrapper that sets either
from a stylesheet cannot be detected, so mark it:

```svelte
<div class="my-theme glass-accent-scope">...</div>
```

```css
.my-theme {
  --color-accent: #dcdff0;
  --color-on-accent: #0f1014;
}
```

Without the mark, the fills for hover and press of a filled or destructive
button keep the root's colour: with a pale accent and a dark label they measure
3.1 to 3.6:1, against 5.2 and above with the mark or an inline colour. Inside
such a scope the shades follow the wrapper, in place of overrides on
`:root`. A shade you set on the wrapper itself wins. Without the mark, hover,
press and wash colours keep the root's colour, which can put your label below
4.5:1. `glassProminent` follows the wrapper without a mark.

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
