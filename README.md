# GlassLikeUI

Svelte component library with frosted glass materials. Pseudo-element
lensing, two-axis variant API, drag-snap sheets, View Transitions morph,
accessibility-aware out of the box, cross-platform typography.

Svelte 5 only. MPL-2.0 licensed.

## Install

```sh
npm install glasslikeui
```

Peer dependency: `svelte ^5.32.0`.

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

`LensFilters` supplies the squircle clip path used by `.glass-squircle`. It
also still defines the deprecated `#glass-lens-refract` filter, which `Glass`
no longer applies.

Optional: wire browser accessibility prefs into the library's fallback
attributes (see Accessibility for which browsers report which preference):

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

## Using with AI assistants

The package ships an agent skill, in the Agent Skills format, that tells
coding assistants how to use the library. It is in `skills/glasslikeui/`:

- `SKILL.md`: the entry point, with the rules that always apply and an index.
- `setup.md`, `glass-rules.md`, `adaptive-tone.md`, `accessibility.md` and
  `deprecated.md`: one topic each.
- `components/`: one file per component (the stacks share `Stacks.md`), with
  every prop, its type and default, examples and common mistakes.

Install it with your assistant's own command. The repository is its own
plugin marketplace, so there is nothing else to add. The plugin lives in
`plugin/`, a copy of `skills/glasslikeui` with no packages to install.

Claude Code:

```sh
/plugin marketplace add DeveloperBeau/GlassLikeUI
/plugin install glasslikeui@glasslikeui
```

GitHub Copilot CLI:

```sh
copilot plugin marketplace add DeveloperBeau/GlassLikeUI
copilot plugin install glasslikeui@glasslikeui
```

Codex:

```sh
codex plugin marketplace add DeveloperBeau/GlassLikeUI
codex plugin add glasslikeui@glasslikeui
```

Gemini CLI:

```sh
gemini extensions install https://github.com/DeveloperBeau/GlassLikeUI
```

Cursor, OpenCode and other assistants that read Agent Skills, through the
`skills` CLI (`-a` names the assistant, such as `cursor`, `opencode` or
`claude-code`):

```sh
npx skills add DeveloperBeau/GlassLikeUI --skill glasslikeui -a cursor
```

Or copy the folder from the package into your assistant's skills folder. For
Claude Code:

```sh
mkdir -p .claude/skills
cp -R node_modules/glasslikeui/skills/glasslikeui .claude/skills/
```

`npx skills sync` does the same for every assistant, as a link into
`node_modules`, so it follows each upgrade. Copy the folder again after an
upgrade if you copied it by hand. For an assistant without skill support,
point it at `node_modules/glasslikeui/skills/glasslikeui/SKILL.md` from its
rules or instructions file.

Installed from GitHub, the skill tracks the latest release, which can be newer
than the package your app runs. The Claude Code and Codex plugins update
when a release raises the plugin version. Gemini CLI and `npx skills`
follow the `release` branch.

- Install from GitHub for the latest skill in every project.
- Use `npx skills sync` or the copy when the skill must match your installed package.

To pin a GitHub install instead, name the tag of your package version,
`vX.Y.Z`:

```sh
/plugin marketplace add DeveloperBeau/GlassLikeUI#vX.Y.Z          # Claude Code
copilot plugin marketplace add DeveloperBeau/GlassLikeUI#vX.Y.Z
codex plugin marketplace add DeveloperBeau/GlassLikeUI@vX.Y.Z
gemini extensions install https://github.com/DeveloperBeau/GlassLikeUI --ref vX.Y.Z
npx skills add DeveloperBeau/GlassLikeUI@vX.Y.Z --skill glasslikeui -a cursor
```

Then install the plugin as above, with `glasslikeui@glasslikeui`.

The plugin and extension installs need a tag from the first release with the
plugin manifests or later. `npx skills` works with any tag from 1.11.0.

`llms.txt` at the package root follows the llmstxt.org format and links the
README, the skill files and UPGRADING.md.

## Variants and intensity

`Glass` (and its consumers: `GlassCard`, `GlassSection`, `TabView`)
blurs the page behind it and lays a tinted fill on top. Its edge
has a smooth lens rim: a thin specular line and a soft glow inside every
side. Nothing displaces the surface's shape, so the edge stays crisp and the
same on all four sides.

Avoid opacity, filter, clip-path or mask on a glass surface, or a blend mode
on `.glass-content`: any of them stops the blur reaching the page. For the
same reason, where `corner-shape` is missing (such as Firefox), a
`.glass-squircle` glass surface keeps rounded corners instead of being
clipped.

`Glass` takes two orthogonal props:

- `variant` -- `regular` (default) or `clear`. Clear requires a
  `<GlassDimLayer />` companion for legibility.
- `intensity` -- `subtle`, `standard` (default), or `prominent`.
  Controls blur and saturation together.

`List` is not glass. Its rows sit on an opaque card, as iOS lists do.

### Where GlassDimLayer goes

`GlassDimLayer` is `position: absolute; inset: 0`, with no pointer events. It
covers its nearest positioned ancestor, so put it inside the element that holds
the media and give that element `position: relative`. Without a positioned
container it stretches over the nearest positioned ancestor instead, which may
be the whole page.

Over an `img`, `video` or `canvas`, pass `media` and place the layer after the
media and before the clear `Glass`:

```svelte
<div class="hero" style="position: relative">
  <img src="/lake.jpg" alt="A lake at dawn" />
  <GlassDimLayer media />
  <Glass variant="clear">...</Glass>
</div>
```

With `media` the layer sits at `z-index: 0`. That paints it over in-flow
content before it, such as the image, and under positioned content after it,
such as the `Glass`, so the glass blurs the dimmed media. Two things follow:

- The media must be in flow before the layer, or positioned under it. Media
  nested in a positioned wrapper that comes later, or has its own `z-index`
  above 0, is painted over the layer and is not dimmed.
- In-flow content after the layer, such as a caption that is not positioned,
  is painted under the layer too, so it is dimmed. Position it, or put it in
  the `Glass`.

Without `media` (the default) the layer stays at `z-index: -1`, as in 1.10. Use
that where the media is the container's own `background-image`. Give the
container `isolation: isolate` (or any other stacking context), so the layer
paints over its background and under the text and icons in it. Without one it
drops behind the container's background and dims nothing.

## Components

| Component                | Purpose                                          |
| ------------------------ | ------------------------------------------------ |
| `Glass`                  | Core frosted surface.                            |
| `GlassCard`              | Header / body / footer card.                     |
| `GlassSection`           | Titled section block.                            |
| `GlassEffectContainer`   | Groups glass siblings with shared shadow.        |
| `GlassDimLayer`          | Required under `variant="clear"`.                |
| `GlassMorph`             | Tag a subtree for View Transitions morph.        |
| `LensFilters`            | Squircle clip path (mount once).                 |
| `Sheet`                  | Bottom sheet with detents + drag-to-snap.        |
| `Popover`                | Panel anchored to its source; a sheet on compact widths. |
| `Alert`                  | Centred alert with roles and an optional field.  |
| `ActionSheet`            | Confirmation dialog that grows from its source.  |
| `NavigationBar`          | Top bar with no fill of its own, and a scroll edge effect under it once content scrolls beneath. Supports `largeTitle` collapse. |
| `NavigationLink`         | Pill-style link.                                 |
| `TabView`                | Floating tab bar with badges, a search tab, a bottom accessory and minimise on scroll. |
| `SegmentedControl`       | iOS-style segmented picker with a sliding thumb. |
| `Toolbar` / `ToolbarItemGroup` / `ToolbarSpacer` | Toolbar of grouped glass capsules with roving focus. |
| `Button`                 | `filled` / `outlined` / `plain` / `tinted` / `destructive` / `glass` / `glassProminent`. |
| `IconButton`             | `plain` / `filled` / `glass` / `glassProminent`. |
| `Toggle`                 | iOS-style switch over a native checkbox.         |
| `ProgressView`           | Spinner, bar or ring; determinate or not.        |
| `Badge`                  | `default` / `accent` / `notification`; text, count or dot. |
| `Slider`                 | iOS-style slider over a native range input.      |
| `TextField`              | Labelled text field with help, error and an optional clear button. |
| `SearchField`            | Search capsule, filled or on glass, in a search landmark. |
| `Stepper`                | Minus and plus capsule over a WAI-ARIA spin button. |
| `Picker`                 | Menu picker over a native select.                |
| `Text`                   | Dynamic-Type-aware text. `leading` and `trailing` alignment follow the writing direction. |
| `Label`                  | Icon + title pair with SwiftUI label styles.     |
| `List` / `ListRow`       | `plain`, `inset`, `grouped` or `insetGrouped` list on an opaque card, with swipe actions on either edge. |
| `DisclosureGroup`        | A list row that opens to show more, over a native `details` element. |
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

A class you pass to `Glass` can set the surface's `position`, because its own
`position: relative` has zero specificity. Keep the surface positioned
(relative, absolute, fixed or sticky): its frost and rim layers are placed
against it.

Buttons get the same treatment through the `glass` and
`glassProminent` variants, which read their blur and saturation from
the shared intensity tokens rather than duplicating them.

## Adaptive text on glass

Glass is see-through, so text on it must suit what is behind it, not only the
theme. As on iOS 26, `Glass` flips its text between dark and light to suit the
backdrop: dark glyphs over a white page, light glyphs over a dark photo. Every
component built on `Glass` gets this, including the `TabView` bar and
`ToolbarItemGroup` capsules. The `NavigationBar`, the `Sheet`, the `Popover`
panel, the `Alert`, `Menu` panels and the `ActionSheet` measure their own tone
in the same way, so their text and the controls on them follow the backdrop
too. An open `MenuSubmenu` takes its panel's tone. An `ActionSheet` by its
anchor tones each of its glass groups.

```svelte
<Glass>...</Glass>                <!-- tone="auto", the default -->
<Glass tone="dark">...</Glass>    <!-- the backdrop is dark: light text -->
<Glass tone="light">...</Glass>   <!-- the backdrop is light: dark text -->
<Glass tone="theme">...</Glass>   <!-- the theme's text colours, as before -->
```

`auto` is the default because Liquid Glass is chrome that floats over content
it does not control. Use `theme` for a surface whose own fill is opaque enough,
or `light` and `dark` when you know the backdrop. A forced `light` or `dark` is
written into the markup, so server-rendered pages have it before any script
runs.

The estimate reads the fill each surface has in the computed style, its
background and its `::before` and `::after`, so it follows the fill the
engine paints, including a heavier one you set for one engine, such as
`--glass-opacity: 0.55` on `:root` for Safari. Leave the text colour to
`--glass-fg` under `prefers-contrast: more` and reduced transparency too. The
library makes glass near opaque there through `--glass-opacity` on `:root`; a
page rule that outranks it keeps the glass see-through, and theme text forced
over it can fall under 4.5:1 (a dark theme glass at 0.55 over a light backdrop
is mid grey, where white text reaches 4.0 to 4.4:1 and the adaptive black
4.8 to 5.1:1).

How it works:

- The surface gets `data-glass-tone="light"` over a light backdrop and
  `data-glass-tone="dark"` over a dark one. `glasslikeui.css` turns that into
  `--glass-fg` (black or white), `--glass-fg-secondary` (the same at 60%, as
  iOS secondary labels) and `--glass-fg-accent` (the accent, mixed toward black
  or white as far as it must be to hold 4.5:1). Read them for text of your own
  on glass, with the theme colour as the fallback:
  `color: var(--glass-fg, var(--color-text))`. Outside a toned surface the
  fallback is used, so nothing changes where the feature is off.
- A page cannot read the pixels behind an element, so the backdrop is
  estimated. A few points on the surface are hit tested with
  `elementsFromPoint`, open shadow roots included. The surface and its content
  are skipped, the background colours below it are painted together, alpha and
  opacity included, and the surface's own fill is painted on top. A gradient
  is read as the glass blur paints it: a Gaussian average along its line, so
  fine stripes count as their mix. Radial and conic gradients count each of
  their colours instead, which is stricter. The content beside the gradient
  is not blurred in. A linear
  gradient is read at each point; other gradients are read as their stops.
  Colours in any CSS colour space (`oklch()`, `lab()` and the rest) are
  converted to sRGB. The tone is the one whose text holds 4.5:1 over the result.
- The glass `saturate()` backdrop filter is modelled. Chromium saturates the
  fill and the page under it together, which clips channels and changes how
  light a colour is: dark glass over red shows pure red, and over green a
  darker green. This is checked by pixel in Chromium. Safari and Firefox,
  which also paint `backdrop-filter`, are taken to paint it the same way. Where `CSS.supports()` reports `backdrop-filter` or
  `-webkit-backdrop-filter`, the tone is measured over that saturated painting.
  Where neither is supported, the page shows through with the fill over it,
  and that is what is measured.
- Accent text is measured over the glass and over the glass under the
  selection fill (`--glass-active-bg`), as the selected tab sits on it. Where
  no accent holds, the selected label is black or white and the selection
  pill leans the other way (`--glass-tone-active-bg`), so the label stands out
  from the pill too.
- `data-glass-tone-secondary` is `80` or `100` when 60% would not hold 4.5:1,
  and `data-glass-tone-accent` holds how much accent the selected `TabView` tab
  keeps (`100`, `75`, `50`, `25` or `0`).
- It does not flicker. A tone is kept while its text still holds 4.5:1, so a
  backdrop near the middle does not flip it back and forth.
- It re-checks floating surfaces (fixed or sticky, or inside a fixed or sticky
  element) on scroll, once per frame at most, and every 500ms while one of them
  is on screen and the page is shown. A scroll inside an element also
  re-checks every surface outside it, such as a bar positioned over an inner
  scroller. A surface in the page flow is re-checked as more of it comes on
  screen. Every surface is re-checked on resize, on a change to its own size,
  on a theme or preference change, when a CSS transition or animation on the
  page ends, on `popstate` and `hashchange`, and when you call
  `refreshAdaptiveTone()`. Surfaces on screen are re-checked 100ms after the
  page stops changing size, as when content loads above them. Only surfaces on
  screen do work. Reads for every surface come before any write, so a check
  forces one layout at most.
- An app that scrolls an inner element rather than the page, or swaps what is
  under in-flow glass by script, should call `refreshAdaptiveTone()` after the
  change. The page size may not change, so nothing else tells the action.
- Secondary and accent text are checked over the glass as modelled, over the
  same surface lit by the rim glow and sheen, which Chrome paints up to 5%
  lighter, and over the same surface up to 3% darker, as it can paint away
  from the rim, so the painted text holds 4.5:1 too.
- The first tone is written before the first paint, and the text does not fade
  into it. A forced tone is ready in the markup, so its transitions run
  without script. Later flips cross-fade, and switch at once under reduced motion.
- Under reduced transparency or more contrast the fill is solid, so the tone
  follows the fill. Under forced colours the tone is off and the system colours
  win.
- To turn the automatic tone off for a whole page, or a part of it, put
  `data-glass-adaptive="off"` on `<html>` or the element around it.
- Untoned `Glass`, glass and filled `Button`s and `IconButton`s, the `Sheet`
  close button, the opaque `List` card, the `ProgressView` glass platter, and
  floating layers
  (`[popover]`, `role="dialog"`, `role="alertdialog"`, `role="menu"`,
  `role="listbox"`, `role="tooltip"`) start afresh, so they do not take the tone
  of glass they sit in. The navigation bar, sheet, popover panel, alert, menu
  panel and action sheet then measure a tone of their own. A glass button's smoked fill already holds
  its theme label at 4.5:1 over any backdrop. On a toned `Alert` the tone is
  chosen so the labels hold on their button capsules too. The capsules keep
  the theme's highlight, a little lighter than the glass. Where no tone would
  hold on both, the alert veils its glass, up to 40%: darker under white
  labels, lighter under black ones (`data-glass-tone-veil`). The
  `ActionSheet` does the same with its capsules. A `Menu` names the deepest
  row tint under its labels, a pressed row in an open submenu, so its labels
  hold there too. Its destructive item sits on the glass, so where its red
  would not hold, as over a mid grey, the menu veils its glass, in the same
  5% steps up to 40% and on whichever tone needs the least, until the label
  is clearly red under the light tone, or the theme's danger text under the
  dark one. The destructive
  label keeps the danger strength
  where that holds 4.5:1 on its capsule, all that is behind it. Where it does not,
  the label steps toward the tone colour, 5% at a time, and is the tone colour
  where no red holds (`data-glass-tone-danger`, read through
  `--glass-fg-danger`). A page's `--color-danger-text` wins, used as given:
  the library does not check its contrast. Like every tone,
  that holds over the backdrop the estimate can read, not over images it
  cannot. A modal `Sheet` or `Alert` makes the page inert, and the estimate
  walks the inert page under each point, since hit testing skips it.
- The library's text follows the tone: `Text` (`primary`, `secondary`,
  `tertiary` and `accent`; `white` and `danger` stay as set), `Label`,
  `SymbolImage`, a plain `IconButton`, `NavigationLink`, the default `Badge`
  (its fill too, through `--glass-fg-wash`), `ProgressView`, `Toggle`,
  `TabView`, menus and dialogs. Gradient text (`Text`
  with `gradient` and the `GlassSection` title) reads `--glass-fg-gradient`,
  which runs from `--glass-fg` to `--glass-fg-secondary`, so it does not vanish
  when the backdrop is the opposite of the theme.
- Hover and press on toned glass keep the label at 4.5:1 (3:1 for a glyph).
  On the `dark` tone they darken the control, away from its light label, so
  the label only gains contrast. On the `light` tone the glass is often near
  white, where a lighter shade cannot show, so they darken it faintly: 2%
  and 3% black on a control on the glass, 6% and 10% on an `Alert` or
  `ActionSheet` capsule. That keeps a dark label that holds 4.5:1 at rest
  over the backdrops the tests cover at 4.5:1 or more (a label right at
  4.5:1 at rest can dip just under it while held). The `Alert` and
  `ActionSheet` capsules (hover and press, the `Alert` press newly filled
  too), `Menu` rows and submenu triggers, the rows of an open submenu,
  `Picker`, `Stepper`, `SegmentedControl` and plain `IconButton` read
  `--glass-tone-hover-bg`,
  `--glass-tone-press-bg`, `--glass-tone-hover-subtle` and
  `--glass-tone-press-subtle`, with the theme's `--glass-hover-bg`,
  `--glass-active-bg`, `--glass-hover-subtle` and `--glass-active-subtle` as
  the fallback off toned glass. Each of them also shrinks by 3% while held,
  as on iOS, and not under reduced motion, whether the root or any section
  of the page carries `data-reduced-motion="true"`. The `Picker` shrinks
  its select and chevrons together. The shrink keeps the hit area, so
  a press near the edge still lands. A held `SegmentedControl` segment is
  shaded and shrinks, not faded.

What it cannot see, and what to do:

- Images, video, canvas, iframes and inline SVG are not read: the browser does
  not expose their pixels cheaply, and not at all across origins. Mark them, or
  a section that holds them, with `data-glass-backdrop="light"` or `"dark"`. A
  point over an unmarked one is skipped, and a surface with nothing readable
  keeps the theme colours. A hint covers a range: `dark` is anything from black
  to a dark grey (`#444444`), and `light` anything from white to a light grey
  (`#aaaaaa`), so lighter patches in a dark photo still get readable text.
  Text holds 4.5:1 over images inside those ranges. An image between
  `#444444` and `#aaaaaa` fits neither hint: leave it unmarked, and the
  surface keeps the theme colours.
- Elements with `pointer-events: none` are invisible to hit testing, so an
  overlay like that (a scrim, a decorative layer) is not seen. Put
  `data-glass-backdrop` on the element under it that the hit test does reach,
  such as its section.
- A closed shadow root cannot be read. A custom element with no open shadow
  root and no background of its own is treated as unknown, so give it, or its
  section, a `data-glass-backdrop` hint.
- A backdrop changed by script with nothing scrolling, and no transition or
  animation ending, waits for the next 500ms check on a floating surface. Call
  `refreshAdaptiveTone()` after such a change, such as a route swap.
- Blur and `mix-blend-mode` are not modelled. The estimate is of the colours
  at a few points, which blur averages. A backdrop that runs from dark to light
  under one surface, such as a black to white gradient across a toolbar, or
  busy stripes, has no single tone that holds 4.5:1 everywhere. The tone that
  does best is used. Give such a surface a fill of its own, or `tone="theme"`.

The `adaptiveTone` action is exported for surfaces of your own:
`<div use:adaptiveTone={{ tone: 'auto' }}>`.

## Button sizes, shapes, roles and loading

`Button` mirrors SwiftUI's `controlSize`, `buttonBorderShape` and
`ButtonRole`. All of these are opt in; a Button without them is unchanged.

```svelte
<Button variant="glass" size="xl">Continue</Button>
<Button variant="glassProminent" shape="circle">Go</Button>
<Button variant="glass" shape="roundedRect">Edit</Button>
<Button variant="tinted" buttonRole="destructive">Delete</Button>
<Button variant="filled" buttonRole="confirm">Done</Button>
<Button variant="filled" loading loadingLabel="Saving">Save</Button>
```

- `size`: `sm`, `md` (default), `lg` or `xl`, the iOS 26 extra large size.
- `shape`: `capsule` (default), `circle` (square, for a short label; for an icon alone use `IconButton`, which takes a `label`) or
  `roundedRect` (`--glass-radius-sm`). Works with every variant.
- `buttonRole`: `cancel`, `destructive` or `confirm` (`primary` is accepted
  as an alias of `confirm`). `destructive` swaps the accent for
  `--color-danger` within the variant (fill, text and wash; the plain `glass`
  label stays neutral, since red text cannot hold 4.5:1 over every backdrop).
  `confirm` sets the label in semibold. `cancel` carries no look of its own.
  The resolved role shows as `data-role`. It is not an ARIA role: the element
  stays a button or link.
- `loading`: shows the iOS spinner over the label, in the label colour. The
  label stays in place, transparent, so the width does not jump and the
  accessible name is kept (or replaced by `loadingLabel`). The button gets
  `aria-busy="true"` and `aria-disabled="true"`, stays focusable, and ignores
  clicks, including form submission. A link drops its `href` while loading,
  as when disabled, but gets `tabindex="0"`, so it stays in the Tab order and
  keeps focus if it had it.

`IconButton` takes `variant="glass"` and `variant="glassProminent"`, the
iOS 26 toolbar glass buttons. It is already a circle at every size, and its
glass layers are the same rules as the glass `Button`.

An `IconButton` shows only a glyph, so it needs a name. Give `label`, which is
also its tooltip, or `aria-label`, or `aria-labelledby` pointing at visible
text. An empty name is never written, and in development a button with none
logs a warning. The props stay optional in the type, so a wrapper can forward
an optional `label` and a page can spread a record of attributes. Other attributes, such as
`aria-expanded`, `aria-controls`, `id` or `data-*`, are passed to the button.
`Button` passes them on too, to its button or link.

```svelte
<IconButton label="Share"><SymbolImage name="square.and.arrow.up" /></IconButton>
<IconButton aria-label="Menu" aria-expanded={open} aria-controls="site-menu">
  <SymbolImage name="menu" />
</IconButton>
```

Pressed, a `glass` or `glassProminent` `Button` or `IconButton`, and the
`Sheet` close button, grows by 4% and settles back with a small overshoot on
release, as iOS 26 glass does. The fill still deepens as before. Under
`prefers-reduced-motion` or `data-reduced-motion="true"` it does not grow.

## Progress

`ProgressView` mirrors SwiftUI's `ProgressView`. Leave `value` unset for an
indeterminate view; give it a `value` (out of `total`, default 1) for a
determinate one.

```svelte
<ProgressView accessibilityLabel="Loading" />
<ProgressView value={0.4} label="Downloading" currentValueLabel="40%" />
<ProgressView value={3} total={10} progressViewStyle="circular" size="lg" />
<ProgressView progressViewStyle="linear" label="Syncing" glass />
```

- `progressViewStyle`: `automatic` (default) draws a linear bar when
  determinate and the eight spoke iOS spinner when not. `linear` and
  `circular` force either shape, so an indeterminate bar and a determinate
  ring are both available.
- `size`: `sm`, `md` (default, the 20pt iOS indicator) or `lg` (37pt).
- `label` (or a `children` snippet) names the progressbar and sits above a
  bar or below a spinner. Without one, pass `accessibilityLabel`; with
  neither, the progressbar is named "Loading", so it is never nameless.
- `currentValueLabel` shows under the view. When determinate it is also the
  `aria-valuetext`; when indeterminate it describes the progressbar through
  `aria-describedby`.
- `glass` sets the view on a blurred glass platter.

It renders `role="progressbar"`. Determinate views carry `aria-valuemin`
(0), `aria-valuemax` (the total) and `aria-valuenow` (clamped into range);
indeterminate ones carry `aria-busy="true"` and no value. The bar fills with
logical sizing, so it grows from the right under `dir="rtl"`. Under reduced
motion the spinner and the indeterminate bar stop moving and fade slowly
instead, and a determinate fill jumps to its value. Under reduced
transparency the glass platter turns solid. The fill uses `--color-accent`;
restyle the track with `--glass-progress-track` and the spinner with
`--progress-spinner-color`. Text follows `--color-text` and `--color-text-secondary`,
falling back to `--glass-text-color-default` when the page sets neither.

## List

`List` mirrors SwiftUI's list styles. Rows are content, so every style but
`plain` draws them on an opaque card, the iOS grouped background
(`#1c1c1e` dark, `#ffffff` light), not on Liquid Glass: the HIG keeps glass for
the controls and navigation that float above the content.

- `insetGrouped` (the default): a card inset 16px from each side, with 26px
  corners.
- `inset`: the same inset card with smaller corners (`--glass-radius-sm`).
- `grouped`: a card that runs edge to edge, with square corners.
- `plain`: no card. The rows sit on the page, or on the glass around them. On
  toned glass the title, subtitle and trailing text follow the tone, and hover
  and press shade away from the label.

A `ListRow` is 44px tall, or 52px with a `subtitle`, with the title at 17px and
the subtitle at 13px. Its separator starts where the text starts, after any
`leading` icon, and runs to the trailing edge. The last row has none. A pressed
interactive row fills with the iOS cell highlight. Set your page background
(`#000000` dark, `#f2f2f7` light in iOS) yourself.

The title and the library's subtitle colour hold 4.5:1 on the card and on the
pressed highlight, in both themes. The subtitle uses `--color-text-secondary`
when your page sets it, and then its contrast is yours to check: a typical
secondary grey holds 4.5:1 on the card but can fall to about 3.3:1 on the
pressed highlight.

A swipeable row slides on the card colour inside a `List`, even when your page
sets `--color-bg`. Outside a card, or in a `plain` list, it slides on
`--color-bg`.

## DisclosureGroup

`DisclosureGroup` mirrors SwiftUI's `DisclosureGroup` in a `List`: a row that
opens to show more. Its header is drawn as a `ListRow`, with a title, an
optional `subtitle` and `leading` icon, and a chevron on the trailing edge
that points down while the group is open.

```svelte
<List>
  <DisclosureGroup title="Advanced" subtitle="3 settings" bind:open={advancedOpen}>
    <ListRow>Proxy</ListRow>
    <ListRow>Private relay</ListRow>
  </DisclosureGroup>
</List>
```

It is a native `<details>` element with the header as its `<summary>`, so it
opens and closes with no script, by a click, a tap, Enter or Space. The
browser's find in page opens a closed group that holds a match, and a screen
reader hears the header as expanded or collapsed. `bind:open` follows the
user. Set `open` on its own to choose how a group starts. Groups that share a
`name` open one at a time, as native `details` elements do.

Pass a `label` snippet in place of `title` and `subtitle` for a header of
your own, such as text with a `Badge`. Do not put a button or a link in it:
the whole header is the control.

Keep headings out of the header. Chromium exposes a heading inside a
`<summary>` as a heading, but Firefox and Safari expose the summary as a
button, and a screen reader there can read what is inside it as plain text,
so heading navigation may skip it. Only Chromium's accessibility tree is
checked in the tests: Playwright cannot read the native trees of Firefox and
WebKit. Put the heading just before the group instead. When the title already
says it, hide the heading visually and leave it in the flow, so a link to its
`id` scrolls to the group:

```svelte
<List>
  <h3 id="version-2" class="visually-hidden">Version 2</h3>
  <DisclosureGroup title="Version 2" bind:open={versionTwoOpen}>
    <ListRow>Release notes</ListRow>
  </DisclosureGroup>
</List>

<style>
  .visually-hidden {
    width: 1px;
    height: 1px;
    margin: -1px 0 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
```

The browser does not open a group when the page scrolls to an `id` before
it, or inside its always visible header. Open it yourself, for example by
setting the bound `open` when the URL hash names it.

The header is at least 44px tall, 52px with a subtitle, and the content has
no padding of its own. The title and subtitle hold 4.5:1 and the chevron
3:1 on the card, hovered and pressed, in both themes. In a `plain` list on
toned glass the text follows the tone, and hover and press shade the header
away from it. Under reduced motion the chevron does not turn and a held
header does not shrink. In a right to left layout the chevron points left
while closed. Under more contrast the chevron takes the text colour, and
under forced colours it takes `CanvasText`.

## Swipe actions and pull to refresh

`ListRow` takes swipe actions on either edge or both, mirroring SwiftUI's
`.swipeActions(edge: .leading)` and `.swipeActions(edge: .trailing)` on one
row. Dragging right reveals the leading actions and dragging left the trailing
ones (the other way round in a right to left layout, from `dir="rtl"` or CSS
`direction: rtl`). Dragging back past the resting point closes one side and
opens the other. Only one row is open at a time. A tap on an open row closes
it and does nothing else, and the click a browser sends after a swipe never
reaches the row.

```svelte
<ListRow>
  {#snippet children()}{item.title}{/snippet}
  {#snippet leadingSwipeActions()}
    <button style="background: #0a84ff" onclick={() => pin(item)}>Pin</button>
  {/snippet}
  {#snippet trailingSwipeActions()}
    <button onclick={() => more(item)}>More</button>
    <button style="background: #d70015" onclick={() => remove(item)}>Delete</button>
  {/snippet}
</ListRow>
```

As in iOS 26, each action is its own capsule, inset from the row with a gap
between them. The default capsule is grey (`#636366`) with a white 15px
semibold label. The capsule rules use `:where()`, so your own colours and
shapes on the buttons win. Give each a colour that holds 4.5:1 with its label.
With forced colours each capsule gets a `ButtonText` outline.

A full swipe, past half the row, runs the edge-most action: the first leading
action or the last trailing one, which is the first in SwiftUI's order. Its
capsule stretches across the row as you drag. It is on for both edges by
default, as in SwiftUI. Turn it off with `leadingAllowsFullSwipe={false}` or
`trailingAllowsFullSwipe={false}`, or pass `onLeadingFullSwipe` or
`onTrailingFullSwipe` to run something else instead. After the action the row
springs back closed, as in iOS. For a row the action removes, return `true`
from the callback to leave it swiped away until it goes.

The actions need no swipe. They follow the row in the reading order (leading
first, then the row, then trailing), so a screen reader reads them and Tab
reaches them. Focus on an action opens its edge, so it is on screen, and the
edge closes when focus leaves.

While the row is closed, each strip is moved 100000px to the left, past any
row however wide, still clipped out of sight, in either direction. The row's
`overflow: clip` keeps it out of the page's scrollable area. VoiceOver on iOS activates a web control by tapping the centre of
its box, and with the strip under the row, or just past it in a narrow list,
that tap landed on the row or on a control beside it. Off screen it finds
nothing, and WebKit clicks the action itself. The strip comes back at once,
with no slide, when the row opens, a drag starts or an action takes focus. The
row clips with `overflow: clip`, so focus on an action cannot scroll it
sideways.

Safari's default Tab stops only on text fields and on elements with an
explicit `tabindex`, so it skipped the row's buttons and links and never
reached the actions. A swipe row now gives its own button or link and every
control in its action strips `tabindex="0"`, unless the control already has a
`tabindex`, and takes it back when the row goes. Tab from the row reaches the
trailing actions and Shift+Tab reaches the leading ones, in Safari, Chrome and
Firefox alike. The `swipeActions` action does the same for the node it is on,
the node itself included when it is a button or link, and the strips you give
it. Controls added to the row or a strip later are marked as they arrive.

`swipeActions` with `swipeEdge` and `allowsFullSwipe` still works and is
deprecated. It fills its edge when that edge has no snippet of its own. Its full
swipe stays off by default, runs only `onFullSwipe` and leaves the row swiped
away, as before. Unlike before, it follows a right to left layout: a leading
strip sits on the right there.

`ScrollView` accepts an `onRefresh` handler, mirroring
`.refreshable`. The indicator stays up until the returned promise
settles -- including when it rejects:

```svelte
<ScrollView onRefresh={async () => await reload()}>
  ...
</ScrollView>
```

A pull works with a finger too. The default is prevented only in this case:
one finger, the scroller at its top, the touch not inside an inner scroller
that is scrolled down (a list or a text area), and the finger, once it has
moved 10px from where it started, gone mostly down. Then every move of that
touch has its `touchmove` cancelled, so the browser does not take it over for
a scroll and send `pointercancel`, which ended the pull. The active
`touchmove` listener is added only for such a touch and taken off when it
lifts, so every other touch keeps the browser's passive scrolling. A touch
that goes sideways, diagonally or up first is left to the browser. The 10px
keeps a pixel of jitter at the start from deciding. A touch on a carousel
follows the same rule: a straight pull refreshes, as on iOS, and a swipe
scrolls the carousel. The `refreshable` action does the same on its own node.

Dragging past the width of the action strip is damped by a rubber band
and never travels further than the row is wide. The strip grows to fill
exactly the space the row has uncovered, so it stays attached to the row
and the edge-most action keeps its label centred as it stretches. Only the
uncovered part of a strip shows, so it never shows through the row at rest.

Both are also available as standalone actions for your own markup.
They drive `--swipe-x` / `--refresh-pull` and `data-swipe-state` /
`data-refresh-phase`. Style off those. `swipeActions` also writes the
unsigned distance travelled to `--swipe-reveal`, the same distance for the
open edge to `--swipe-reveal-leading` or `--swipe-reveal-trailing` (the
other is `0px`), the open edge to `data-swipe-open-edge`, the direction it
read to `data-swipe-direction`, and sets `data-swipe-dragging` while a drag is
in progress. Pass `stateElement` to mirror all of these onto an ancestor that
your strip can read. Pass `leading` and `trailing` (each with
`actionsElement` or `actionsWidth`, `allowsFullSwipe` and `onFullSwipe`) for
both edges, and `direction` to override the computed CSS direction it reads at
the start of each gesture. In that form a full swipe springs back after
`onFullSwipe` unless it returns `true`.

## Navigation bar

As in iOS 26, `NavigationBar` has no background and no divider of its own:
the title and the glass buttons float over the content. Once content scrolls
under the bar, a scroll edge effect fades in behind it, a blur and a tint
(`--glass-nav-bg`) that fade out over 24px below the bar, so the title stays
readable over busy content without a hard edge.

The bar watches the window's scroll position. If your content scrolls in a
container of its own, pass `scrolled` while it is scrolled. With `largeTitle`,
the effect also shows once the large title collapses.

`transparent` is kept for compatibility. It used to hide the bar until
`scrolled` was set. The default now does that, so `transparent` changes
nothing but the `transparent` class.

The titles use `--glass-fg` when it is set, then `--color-text`, then
`--glass-text-color-default`, so they follow the adaptive glass text colour.

Under reduced transparency the effect becomes a solid bar with no blur and no
fade. With more contrast it is a 98% opaque bar (black or white) with no blur
and a `#8e8e93` divider. With forced colours it is `Canvas` with a
`CanvasText` divider.

## Sheet

```svelte
<Sheet bind:isOpen title="Options" onClose={() => (selected = null)}>
  {#snippet children()}...{/snippet}
</Sheet>
```

A sheet with a `title` shows a header with the title centred and an icon-only
glass close button (`aria-label="Close"`) at the leading side, as on iOS 26
sheets. The header has no divider under it. The close button has the same
glass layers and fills as a `glass` `IconButton`, including the
`--glass-button-fill` tokens and the reduced transparency fill.
The sheet is a modal `dialog`, labelled by its title (or by an `aria-label`
when there is none).

- `closePlacement` picks the side of the close button: `'leading'` (the
  default) or `'trailing'`, the placement before 1.9. The sides are logical:
  under `dir="rtl"` leading is the right. The button moves in the DOM as well,
  so Tab reaches it first in the header when it leads. The title stays centred
  either way. The header carries `data-close-placement` with the value in use.
  Either way the button sits 4px in from the header's padding, so the two
  placements are mirror images.
- The title and the close button glyph use `--color-text` when the page sets
  it. Unset, they fall back to
  `--glass-text-color-default`: `#f5f5f7` in the dark theme and `#1d1d1f` in
  the light one.

```svelte
<Sheet bind:isOpen title="Options" closePlacement="trailing">
  {#snippet children()}...{/snippet}
</Sheet>
```

- `detents` takes the named sizes (`small`, `medium`, `large`,
  `fullscreen`) and custom ones: `{ fraction: 0.3 }` is a share of the
  viewport height and `{ height: 320 }` a height in CSS pixels, capped at the
  viewport. The sheet sorts them smallest first and counts detents that come
  to the same size once (the first one given), worked out again when the
  viewport resizes. `initialDetent` matches a custom one by value, and
  `onDetentChange` gets the detent you passed.

```svelte
<Sheet bind:isOpen detents={[{ height: 240 }, 'medium', 'large']} initialDetent={{ height: 240 }}>
  {#snippet children()}...{/snippet}
</Sheet>
```

- With more than one detent, the grabber is a keyboard `slider` ("Sheet
  size"): Up and Right grow the sheet a detent, Down and Left shrink it,
  Page Up and Page Down do the same, and Home and End go to the smallest and
  largest. It is the first Tab stop in the sheet. `labels` translates what it
  reads out: `size` (its name, "Sheet size"), `small`, `medium`, `large`,
  `fullscreen` and `pixels(n)` for a height detent. Any left out stay in
  English.
- The sheet remembers the detent picked, not its place in the list, so a
  resize that reorders height detents against the others keeps it on the
  same detent. It opens at `initialDetent` (the smallest detent when that is
  not offered) and goes back to it only when its value changes, so a new
  object with the same value, such as an inline literal, does not reset it.
  If `detents` stops offering the picked size, the sheet moves to the nearest
  one and reports it through `onDetentChange`.
- `modal={false}` shows a non-modal sheet: no dimmed backdrop, and the page
  behind stays usable. It is a `dialog` without `aria-modal`; Tab is not
  trapped, the page is not made inert or scroll locked, Escape closes it only
  while focus is inside it, and focus returns to the opener on close only if
  it was still in the sheet.
- `inset` (default `true`) floats the sheet in from the sides and bottom of
  the screen with rounded lower corners below full height, as on iOS 26. At
  `large` or taller it meets the edges and turns more opaque. Pass
  `inset={false}` for an edge to edge sheet, the default before this
  release. Tune it with `--glass-sheet-inset` (8px),
  `--glass-sheet-inset-radius` (`--glass-radius-xl`) and
  `--glass-sheet-full-height-alpha` (0.94).

```svelte
<Sheet bind:isOpen title="Directions" modal={false}>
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

## Tab bar

`TabView` mirrors the iOS 26 tab bar. With none of the options below it is
the single floating glass capsule it has always been.

```svelte
<TabView
	tabs={[
		{ id: 'home', label: 'Home', icon: homeIcon },
		{ id: 'inbox', label: 'Inbox', icon: inboxIcon, badge: 3 },
		{ id: 'updates', label: 'Updates', icon: bellIcon, badge: true, badgeLabel: 'New updates' },
		{ id: 'search', label: 'Search', role: 'search' }
	]}
	bind:activeTab
	label="Sections"
	minimizeBehavior="onScrollDown"
>
	{#snippet bottomAccessory({ placement })}
		<NowPlaying compact={placement === 'inline'} />
	{/snippet}
	{#snippet children(id)}...{/snippet}
</TabView>
```

- `badge` on a tab: a count (below 1 shows nothing, above 99 reads `99+`), a
  short text, or `true` for a dot. The badge is the notification red with
  white text (4.7:1 on the default `--color-danger`; set
  `--glass-badge-notification-bg` and `--glass-badge-notification-text` to
  change it). It is added to the tab's accessible name, as "Inbox, 3".
  `badgeLabel` sets the words read instead, and a dot reads "New" without one.
- `role: 'search'` sets the tab apart at the trailing end of the bar in its own
  glass circle, showing its icon alone (a magnifying glass when it has none).
  It stays in the same tab list, last in the arrow key order.
- `bottomAccessory` renders in its own glass capsule above the bar. It gets
  `placement`: `'expanded'` above the bar, `'inline'` when the bar is
  minimised and the accessory sits between the collapsed tab and the search
  tab. It is outside the tab list, so its controls keep their own Tab stops.
- `minimizeBehavior`: `'never'` (default), `'onScrollDown'` or `'onScrollUp'`.
  The bar follows every scroll on the page: the window, the tab content and
  any scroll container of your own, each on its own run. Text areas and
  anything inside a dialog or popover over the page (a `Sheet`, `Alert` or
  `Popover`, or any `dialog`, `role="dialog"`, `role="alertdialog"` or
  `aria-modal="true"` element) are ignored, as on iOS. A container that leaves
  the page is forgotten. A run of 24px one way
  changes it, so small jitter does not, and it is always expanded within 8px of
  the top. Minimised, it shows only the selected tab's icon (the first tab's
  when the search tab is selected). The labels leave the layout, so the bar
  shrinks to its icons (44px tabs, the height of the inline accessory) with
  each icon centred, and the height change plays with the minimise
  transition (not under reduced motion). Clicking that tab or moving focus into the
  bar expands it, and so do the arrow keys, which move to the next tab as
  usual. The other tabs are hidden from sight only, so screen readers still
  list them. The root carries `data-minimized="true"` or `"false"`.

Any of these options lays the bar out as a dock: one fixed (or, with `inline`,
static) wrapper, `.tab-dock`, holding the glass groups. The main capsule keeps
its `.tab-bar-container` class but is placed by the dock, so page CSS that
moves `.tab-bar-container` no longer applies. Position `.tab-dock` instead.
The fixed dock sits at the bottom of the viewport, clear of the safe area,
whatever `position` is. The tab content is padded at the bottom by the dock's
height, the accessory included, so its end scrolls clear of the dock. A
minimised dock keeps the padding of the expanded one.

Without them the bar is fixed to the bottom of the viewport (the top with
`position="top"`), clear of the safe area. The tab content is padded by the
bar's height, so its end scrolls clear of the bar. A fixed element is
placed against its nearest ancestor with a `transform`, `filter` or `contain`,
not against the viewport, so keep those off the elements around a `TabView`.

`Badge` takes the same forms on its own:

```svelte
<Badge count={5} variant="notification" label="5 unread messages" />
<Badge count={120} max={99} variant="notification" />  <!-- 99+ -->
<Badge dot variant="notification" label="New" />
```

With `count` or `dot`, `label` is the text read aloud rather than shown.

Every badge is a filled capsule with no outline and a semibold label, as on
iOS. `default` sits on the grey `--glass-badge-bg` fill
(`rgba(118, 118, 128, 0.24)` dark, `0.12` alpha light, the iOS
`tertiarySystemFill`) with the secondary text colour, and on toned glass on
the tone's wash. `accent` sits on a 15% tint of the accent with the label in
the accent text colour. Under more contrast each badge gets a `currentColor`
outline, and under forced colours a `CanvasText` one. A default or accent
`dot` is solid, grey or the accent, so it holds 3:1 on the page.

## Segmented control

```svelte
<script lang="ts">
  import { SegmentedControl } from 'glasslikeui';
  let range = $state('week');
</script>

<SegmentedControl
  label="Range"
  bind:value={range}
  segments={[
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month', disabled: true }
  ]}
/>
```

A row of mutually exclusive choices on a glass track, with a raised thumb that
slides to the chosen segment, like the iOS 26 segmented picker. Use it to pick
one value. To switch between views with their own content, use `TabView`.

- `segments` is a list of `{ value, label, icon?, hidesLabel?, disabled? }`.
  `hidesLabel` keeps the label as the accessible name of an icon-only segment.
  The `Segment` type is exported.
- `value` is bindable. `onchange` fires with the new value when the user picks a
  different segment, never on render or on a click of the chosen one. A value
  that matches no segment checks nothing and hides the thumb.
- `label` names the group for assistive technology. `disabled` disables every
  segment.
- It is a WAI-ARIA radio group: a `radiogroup` of `radio` buttons with
  `aria-checked`. It picks a value and controls no panel, so it is not a
  `tablist`. Tab reaches the chosen segment only. The arrow keys move to the
  next or previous segment and choose it, wrapping at the ends and skipping
  disabled segments. Left and Right swap under `dir="rtl"`. Space and Enter
  choose the focused segment.
- The thumb slides with `--transition-spring`, so reduced motion makes it jump.
  Under reduced transparency the track drops its blur and turns solid.
- Holding the chosen segment turns the thumb into Liquid Glass, as on iOS 26
  and like the `Slider` knob: it grows a little and gains the lens blur and
  rim. Dragging it moves the thumb across the segments, skipping disabled
  ones, and the selection moves on release, so `onchange` fires once. A
  cancelled drag puts the thumb back. The thumb keeps 90% of its colour so the
  label holds 4.5:1. It does not grow under reduced motion and stays solid
  under reduced transparency. The control sets `touch-action: pan-y`, so a
  sideways drag moves the thumb instead of the page. The drag captures its
  pointer, so a release outside the window still ends it, and only the
  pointer that started it moves the thumb.
- Restyle with `--glass-segmented-track` and `--glass-segmented-thumb`. The
  defaults are `#636366` (dark) and `#ffffff` (light) for the thumb, where the
  default labels hold at least 4.5:1.

## Slider

```svelte
<script lang="ts">
  import { Slider } from 'glasslikeui';
  let volume = $state(40);
</script>

<Slider label="Volume" bind:value={volume} min={0} max={100} step={5}
  valueText={(v) => `${v} percent`} />
```

A track with an accent fill and a white capsule knob, like the iOS 26 slider.
While it is pressed or dragged, the knob grows into a clear glass lens.

- `value` is bindable. `min`, `max` and `step` default to 0, 100 and 1.
  Unset, the value starts at the midpoint. Bad bounds follow the native
  rules: a max below min becomes min, and a step that is not a positive
  number becomes 1. A value outside the bounds or off a step is shown where
  the slider settles; the binding changes only when the user moves it.
- `oninput` fires with each new value during a drag. `onchange` fires once
  the user lets go, or after a key press. Neither fires on render.
- `label` is the accessible name. `valueText` turns the value into the text
  assistive technology reads (`aria-valuetext`).
- A native `<input type="range">` sits invisibly over the drawn track and
  takes the pointer, the keys and the semantics: role `slider` with its
  `aria-value*`, arrow keys, Page Up and Page Down, and Home and End. Its thumb is sized to the drawn knob, so the value under the
  pointer is the value under the knob. The track runs right to left under
  `dir="rtl"`.
- The shared focus ring is drawn on the knob. Under reduced motion the knob
  grows without animating. Under reduced transparency it grows but stays
  solid.
- Under forced colours (Windows High Contrast) the track is outlined in
  `CanvasText`, the fill is `Highlight` and the knob is `ButtonText` with a
  border. A disabled slider turns `GrayText`.
- `ticks` draws tick marks on the track, as iOS 26 does: `true` for one at
  every step, both ends included (none when that would be more than 51), or a
  list of values, each snapped to the value the slider settles on there.
  Ticks under the fill are light, the rest grey. Off by default.
- `neutralValue` is the value the fill grows from, as SwiftUI's
  `neutralValue`: the fill runs from that point to the knob, on whichever
  side the knob is, such as a balance control centred on 0. It changes only
  the drawing, not the value. Unset, the fill runs from the start, as before.

```svelte
<Slider label="Balance" bind:value={balance} min={-50} max={50} step={10}
  ticks neutralValue={0} />
```

- Restyle with `--glass-slider-track`, `--glass-slider-fill` (default
  `--color-accent`), `--glass-slider-knob` (default `#ffffff`),
  `--glass-slider-tick` and `--glass-slider-tick-filled`.

## Toggle

```svelte
<Toggle label="Wi-Fi" bind:checked={wifi} />
```

A switch over a native checkbox with `role="switch"`, drawn as the iOS 26
switch: a 63 by 28 track, a 37 by 24 capsule knob 2px in from the edge, the
accent fill when on, and a knob that slides across with the spring
(`--transition-spring`).

- `appearance` picks the switch. `'glass'` (the default) is the iOS 26 switch
  above. `'classic'` is the switch from before iOS 26: a 51 by 31 track with a
  round 27px knob and a solid knob. It keeps the old size, colours, shape,
  shadow and quick slide (`--transition-fast`), but it is not pixel for pixel
  the old switch. The knob is placed with `inset-inline-start`, so Firefox can
  round it a subpixel differently. It also mirrors under `dir="rtl"` and takes
  the more contrast track. The label carries `data-appearance="glass"` or
  `"classic"`.
- `knob` picks what the knob does when pressed. `'glass'` (the default, and
  `'solid'` with `appearance="classic"`) mirrors iOS 26. While pressed, the
  knob widens into a clear glass lens, centred on the knob. On the glass
  switch the lens is 58 by 38, the size UIKit draws, so it spills about 5px
  past each edge of the track. On the classic switch it is 1.4 by 1.2 times
  the knob. It can be
  dragged along the track and is let go on the side it was dragged to: past
  the middle turns the switch over, short of it leaves it as it was. A drag
  fires `onchange` once, and only when the value changed. A move of 4px or
  less is a tap, which flips the switch. Only the primary pointer presses the
  knob, and only that pointer moves it and lets it go: a second finger is
  ignored. The switch sets `touch-action: pan-y`, so a sideways touch drag is
  not taken for a pan. `'solid'` keeps a white knob with no press or drag.
- Under `dir="rtl"` the switch mirrors: the knob starts at the right and
  slides, or is dragged, left to turn on.
- Keyboard use is the native checkbox: Tab to it and press Space. It shows
  the shared focus ring around the track.
- The off track is the iOS tertiary label grey, `rgba(235, 235, 245, 0.3)` in
  the dark theme and `rgba(60, 60, 67, 0.3)` in the light one. Set
  `--glass-track` and `--glass-track-checked` to change the off and on fills.
  The on fill is the accent, which keeps the white knob at 3:1 or more. The
  iOS system green (`#34c759`) holds only about 2.2:1 against it.
- The light off track copies iOS. It is about 1.7:1 against a white page, under
  the 3:1 for a control's parts, so the state is carried by where the knob
  sits rather than by the track. Ask for more contrast to get a track that
  holds 3:1.
- Under more contrast (`prefers-contrast: more` or `data-contrast="more"`) the
  off track darkens to hold 3:1 against the page and the knob in both themes.
  A `--glass-track` set by the page replaces that darker track too, so the
  page then owns the 3:1.
  Under reduced motion the knob moves and changes shape without animating.
  Under reduced transparency the pressed knob widens but stays solid white.
  Under forced colours the track, knob and focus ring use system colours.
- The label is coloured `var(--glass-fg, var(--color-text))`, so on glass it
  follows the glass tone and elsewhere keeps the page text colour.

## Text field

```svelte
<script lang="ts">
  import { TextField } from 'glasslikeui';
  let email = $state('');
  let error = $state<string | undefined>();
  // Checked when the user commits the text, not on every key press.
  const check = (text: string) => (error = text && !text.includes('@') ? 'Enter an email address.' : undefined);
</script>

<TextField label="Email" type="email" autocomplete="email" bind:value={email}
  help="For the receipt only." {error} onchange={check} clearable />
```

A filled rounded box with its label above and notes below, like a text field
in an iOS 26 form.

- `value` is bindable and always a string, for a `number` field too. `type` is
  `text` (the default), `email`, `password`, `url`, `tel` or `number`, which
  picks the keyboard on touch devices. `name`, `autocomplete`, `required` and
  `readonly` go to the input.
- `label` is a real `<label for>` and the accessible name. `hidesLabel` keeps
  it for assistive technology only. `placeholder` is a hint and never a label.
  A `placeholder` that repeats the label is drawn over the empty input but not
  set as its placeholder, so a screen reader does not read the label twice.
  That hint is `.text-field-hint`, a public styling hook, as
  `.search-field-hint` is. It is not drawn while the field shows text,
  including text a `number` field cannot read yet, such as a lone "-".
- `help` and `error` show under the field and describe it through
  `aria-describedby`, the error first. A non-blank `error` sets
  `aria-invalid="true"`, outlines the box in `--color-danger` and is announced
  from a polite live region that is there from the first render. A glyph
  marks the error, so colour is not the only sign.
- `oninput` fires after each edit and `onchange` when the user commits the
  text. `onsubmit` fires on Return, as SwiftUI's `onSubmit`, and leaves the
  form around the field to submit as usual. None fires on render, and a
  disabled field never reports a value.
- `clearable` shows a clear button while the field has text and can be edited.
  `clearLabel` names it (default "Clear"). It is the next Tab stop after the
  input, with `tabindex="0"` because Safari's default Tab passes over buttons.
  It is removed, not hidden, while the field is empty, disabled or read only,
  so it is never an empty stop. Escape also empties the field, and that Escape
  is kept from a sheet or popover around it. Clearing puts focus back in the
  input, and a mouse press of the button never takes it out. Escape on the
  focused button clears too. A clear goes through a native `input` event, so
  form listeners see it, and calls `oninput` with `''` and then `onclear`.
- A form reset puts the first value back, in the field and the binding, as
  `bind:value` on a plain input does. The first value is also the input's
  `defaultValue`.
- The box is at least 44px tall and the clear button is 44 by 44. The shared
  focus ring is drawn around the box while the input has focus, and inside it
  when a container would clip it. The clear button has its own ring, drawn
  inside its target, and the box is not ringed while the button has focus.

## Search field

```svelte
<script lang="ts">
  import { SearchField } from 'glasslikeui';
  let query = $state('');
</script>

<SearchField label="Search recipes" bind:value={query} onsubmit={(text) => search(text)} />
<SearchField variant="glass" bind:value={query} />
```

A capsule with a magnifier, the text and a clear button, over a native
`<input type="search">`, like the iOS 26 search field.

- `label` (default "Search") is the accessible name of the field, and a
  screen reader reads it once. It is also the hint shown while the field is
  empty, drawn over the input and hidden from assistive technology, so it is
  not read a second time as a placeholder. A `placeholder` that says
  something else, such as "Names, places", is a real placeholder, read after
  the name. One that repeats the label is drawn the same hidden way. The
  drawn hint is `.search-field-hint`, a public styling hook: style it where
  you would style `::placeholder`. It is cut at the edge as a placeholder
  is, and is not drawn while the field shows text, a form reset included.
- The field sits in a `search` landmark with no name of its own, as the field
  inside names it. On a page with more than one search, give each landmark a
  name with `landmarkLabel`, such as "Mail", that does not repeat the field
  name. A `landmarkLabel` that repeats `label` is left out. Pass
  `landmark={false}` for a filter inside a list or menu, so the page keeps one
  search landmark per search.
- `variant="glass"` sets it on a `Glass` capsule, as in an iOS 26 toolbar,
  with the adaptive tone and the reduced transparency fallback of `Glass`. A
  disabled glass field dims inside the capsule, never on the glass itself, so
  the blur keeps working. The default `fill` variant is the grey capsule.
- `oninput` fires after each edit and `onsubmit` on Return or the search key,
  with the text, empty included. The touch keyboard shows a search key
  (`enterkeyhint="search"`), and autocomplete and spellcheck are off.
- The clear button shows while there is text, as the next Tab stop after the
  input (`tabindex="0"`, for Safari), with its own focus ring. It is removed
  while the field is empty or disabled. Escape clears too, and stops there. On
  an empty field Escape passes on, so a sheet around the field can close.
  Clearing puts focus back in the input, also from Escape on the focused
  button. A clear goes through a native `input` event and calls `oninput` with
  `''` and then `onclear`. A form reset puts the first value back. The
  browser's own cancel button is hidden.
- The capsule is at least 44px tall and the clear button 44 by 44.

## Stepper

```svelte
<script lang="ts">
  import { Stepper } from 'glasslikeui';
  let guests = $state(2);
</script>

<Stepper label="Guests" bind:value={guests} min={1} max={12}
  valueText={(n) => `${n} guests`} />
```

The label, the value and a 94 by 32 capsule split into minus and plus, like
UIStepper.

- `value` is bindable. `min`, `max` and `step` default to 0, 100 and 1, with
  the same fixes as `Slider` for bad values. A value outside the bounds is
  shown at the nearest bound and written back only when the user steps. It is
  not snapped to the step, as on iOS.
- Minus is disabled at `min` and plus at `max`. With `wraps`, a step past one
  end goes to the other and both stay enabled. Holding a button steps again
  after 400ms and then every 100ms (`autorepeat`, on by default), and stops at
  a bound. `onchange` fires once per step, never on render.
- The value stays on one line, even on a phone. The label gives way first,
  wrapping down to its longest word. A `valueText` still too long for the row
  is then cut short with an ellipsis, so the stepper never grows past its
  container. `aria-valuetext` still holds all of it.
- The value is a WAI-ARIA spin button named by the label, with
  `aria-valuenow`, `aria-valuemin`, `aria-valuemax` and, from `valueText`,
  `aria-valuetext`. Tab reaches it. Up and Down step, Page Up and Page Down
  step ten, Home and End go to the bounds. The minus and plus buttons are out
  of the Tab order, as the pattern describes, named by `decrementLabel` and
  `incrementLabel` and described by the label.
- With `name`, a hidden input sends the shown value with its form, unless the
  stepper is disabled, and a form reset puts the first value back. A bound
  value outside the bounds is written back clamped by the first key that lands
  on a bound.
- A hold stops when the pointer comes up or is cancelled anywhere, leaves the
  button, or the window loses focus or the page is hidden, so a wrapping
  stepper never cycles on its own. The buttons do not capture the pointer: as
  with a native button, a press dragged off the button and let go outside
  does not step.
- Each button is a 47 by 44 target that reaches past the drawn capsule. The
  shared focus ring is drawn on the capsule while the spin button has focus.

## Picker

```svelte
<script lang="ts">
  import { Picker, type PickerOption } from 'glasslikeui';
  let size = $state('');
  const sizes: PickerOption[] = [
    { value: 's', label: 'Small' },
    { value: 'm', label: 'Medium' },
    { value: 'l', label: 'Large', disabled: true }
  ];
</script>

<Picker label="Size" bind:value={size} options={sizes} placeholder="Choose a size" />
```

A menu picker in the iOS Settings style: the label at the start, and the bare
chosen value with up and down chevrons at the end, in the accent text colour,
with no fill or edge at rest. A native `<select>` takes the role,
the keys, type-ahead and the platform's own list, so it works with every
screen reader and on touch.

- `options` is a list of `{ value, label, disabled? }`. The `PickerOption` type
  is exported. A disabled option is listed but cannot be chosen.
- `value` is bindable. A value that matches no option chooses nothing and
  shows `placeholder`, or a blank; it never falls back to the first option.
  `onchange` fires when the user chooses, never on render.
- `label` is a `<label for>`, so the name is the label alone. `hidesLabel`
  keeps it for assistive technology only. `name` and `required` go to the
  select.
- A form reset puts the first value back, in the select and the binding.
- In development it warns about an empty label, no options, a value used by
  two options and an option with no label.
- The value and chevrons are `--glass-fg-accent` on toned glass, the accent
  step the tone measured to hold 4.5:1, and elsewhere `--color-accent-text`,
  else the accent mixed toward white (dark theme) or black (light theme).
  Measured with the default colours: 13.09:1 on the dark page, 6.92:1 on the
  light page, 5.14:1 on glass over a light backdrop and 8.08:1 on glass over a
  dark one. If you set `--color-accent`, check yours.
- The select is the 44px tall hit area across the value and chevrons. It
  shows `--glass-hover-bg` on hover and `--glass-active-bg` while pressed
  (`--glass-tone-hover-subtle` and `--glass-tone-press-subtle` on toned
  glass), shrinks by 3% while pressed, and
  the shared focus ring. Its list opens in the theme's colour scheme
  (`color-scheme: dark`, or `light` under `data-theme="light"`).

For two to five choices shown at once, use `SegmentedControl`.

### Forms on glass

`TextField`, `SearchField`, `Stepper` and `Picker` read `--glass-fg` first, so
on glass their text follows the glass tone, and elsewhere they keep
`--color-text`. Help text, placeholders and the magnifier read
`--glass-fg-secondary`, else `--color-text-secondary`. The `Picker` value is
in the accent text colour, above. The `TextField` and `SearchField` fills are
`--glass-field-fill` (`--glass-stepper-fill` for the stepper), else
`--glass-fg-wash` on toned glass, else `rgba(118, 118, 128, 0.24)` in the dark
theme and `0.12` alpha in the light one. On toned glass the error text is
`--glass-fg`, and the glyph and danger outline carry the error. Under more
contrast (`prefers-contrast: more` or `data-contrast="more"`) each gets an edge
of its text colour at 60%, so the control holds 3:1 without its fill. The
`Picker`, bare at rest, gets the same edge. Under
forced colours each draws a `CanvasText` edge. Under reduced motion nothing
animates, as every transition reads the library's motion tokens. None of them
blurs, so reduced transparency changes only the glass `SearchField`, through
`Glass`.

## Toolbar

```svelte
<script lang="ts">
  import { Toolbar, ToolbarItemGroup, ToolbarSpacer, IconButton, SymbolImage } from 'glasslikeui';
</script>

<Toolbar label="Editing">
  <ToolbarItemGroup label="Markup">
    <IconButton label="Draw"><SymbolImage name="pencil" /></IconButton>
    <IconButton label="Tag"><SymbolImage name="tag" /></IconButton>
  </ToolbarItemGroup>
  <ToolbarSpacer sizing="fixed" />
  <ToolbarItemGroup>
    <IconButton label="Share"><SymbolImage name="square.and.arrow.up" /></IconButton>
  </ToolbarItemGroup>
  <ToolbarSpacer />
  <ToolbarItemGroup>
    <IconButton label="Delete"><SymbolImage name="trash" /></IconButton>
  </ToolbarItemGroup>
</Toolbar>
```

A row of controls grouped on glass, like an iOS 26 toolbar. The toolbar has
no fill of its own. Each `ToolbarItemGroup` is one glass capsule shared by
its controls, and `ToolbarSpacer` splits the groups apart.

- `Toolbar` takes `label`, its accessible name, and `orientation`
  (`'horizontal'`, the default, or `'vertical'`). Place it yourself, for
  example fixed to the bottom of the screen.
- `ToolbarItemGroup` takes an optional `label`. With one, it is announced as
  a `group`. `variant` picks `regular` (default) or `clear` glass.
- `ToolbarSpacer` takes `sizing`: `'flexible'` (the default, as in SwiftUI)
  takes all the free room and pushes what follows to the far end. `'fixed'`
  is a set gap between two groups, `--toolbar-spacer-fixed` (default
  `--spacing-xs`). Spacers are hidden from assistive technology.
- It is a WAI-ARIA `toolbar`: one tab stop, on the last control used (the
  first at the start). Left and Right move between the controls across every
  group, swapped under `dir="rtl"`, Up and Down in a vertical toolbar. Focus
  wraps at the ends. Home and End jump to them. Disabled controls (on their
  own or in a disabled `fieldset`) and hidden ones (`hidden`, `inert`,
  `display: none`, `visibility: hidden`) are skipped. `aria-disabled` ones stay
  reachable. A text field, slider or select keeps the arrow keys and a tab stop
  of its own, so Tab always moves on to the rest of the toolbar. Controls added
  later join the roving order. If the focused control is removed or disabled,
  focus moves to a new control put in its place (a Play button swapped for
  Pause), else the nearest remaining one. The controls whose tab index the
  toolbar sets carry `data-toolbar-roving`. A control that stops being one
  (disabled, hidden, or a link that lost its `href`) gives that tab index up.
  Right to left is read from the computed `direction`, so `dir`, `dir="auto"`
  and CSS `direction` all count.
- The toolbar watches changes to its controls and to the elements that hold
  them. It does not see a change elsewhere that hides a control through CSS,
  such as a class on a sibling that matches `.x ~ .group button`. Hide
  controls with `hidden`, or a class or style on the control or on an element
  that holds it.
- Spacing tokens: `--toolbar-gap` between items, `--toolbar-group-gap` and
  `--toolbar-group-padding` inside a capsule.
- The toolbar does not wrap, scroll or collapse items into a menu. A flexible
  spacer shrinks first. Past that, the last items run past the toolbar's end.
  Six icon buttons in three groups fit a 390px wide phone with 24px margins,
  with about 50px to spare. Keep a phone toolbar to what fits, or place it in
  a `ScrollView`. A scrolling container clips focus rings and glass shadows,
  so give it padding on every side if you do.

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
- The modal sheet is a `<dialog>` shown with `showModal()`, its dim the
  `::backdrop`. The `<dialog>` is the `dialog` role, named and `aria-modal`;
  the panel inside draws the glass. The anchored popover floats in place,
  `position: fixed` at `--glass-floating-z`, or in the top layer where
  something around it would clip it, by the rule `Menu` follows, Safari
  toolbar strip included.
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

- The panel follows the iOS 26 menu: 44px rows inset 8px and rounded
  concentric with its `--glass-radius-xl` corners, no lines between the items
  of a group, and a thin inset line between groups.
- `MenuSection` groups items (`role="group"`, named by `title`) and is set off
  from its neighbours by that thin line. `size` mirrors UIMenu's element sizes:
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
- The panel floats, `position: fixed` and placed against the viewport, 8px
  from its trigger: below when it fits, else above. It follows the trigger as
  the page scrolls, off screen too when the trigger leaves the viewport.
- It floats in place, at `--glass-floating-z` (default `100000`, over a
  page's fixed headers and banners), unless something around the menu would
  clip it, move it or let later content cover it. Then it goes in the top
  layer, where the browser supports the `popover` attribute. These ancestors
  send it there:
  - one that holds fixed descendants: a `transform`, `translate`, `rotate`,
    `scale`, `perspective`, `filter` or `backdrop-filter`, a `will-change`
    naming one of those, `contain: layout`, `paint`, `strict` or `content`,
    a `container-type`, or `content-visibility: auto` or `hidden`;
  - one that clips everything in it: a `clip-path` or a mask;
  - a stacking context of its own, which later content can paint over:
    `opacity` under 1, `isolation: isolate`, a `mix-blend-mode`, a
    `will-change` of `opacity`, `isolation` or `mix-blend-mode`, a
    `view-transition-name`, `position: fixed` or `sticky`, or a `z-index` on
    a positioned, flex or grid item.

  `overflow` alone does not count: it cannot clip a panel fixed to the
  viewport. The root, the body, and a modal dialog or open popover count only
  for what clips or moves the panel. Slotted content is walked through its
  slot. It is checked on each open, and `data-layer` on the panel says where
  it went: `page` or `top`.
- A menu inside a `Glass` or `GlassCard` floats in place where the card can
  safely let go of its isolation. The surface and its `.glass-content` are
  isolated, so a `z-index` or blend mode inside a card stays in it. While a
  panel floats in place inside (`data-layer` `page`) both let go of that
  isolation, so the panel is drawn over later cards and fixed bars, and the
  card paints the same pixels. Anything the check cannot read counts as
  needing the isolation, and then the menu goes in the top layer, as in
  1.15.0, with Safari's bar under its toolbar while it is open. The menu
  floats in place only when all of these hold:
  - the card is not `interactive` (it scales on hover), and the browser has
    `:has()` and `popover`;
  - nothing else in the card (outside the panel) has a `z-index` other than
    0, on a positioned element or an item of a flex or grid box (found past
    `display: contents` and slots), or a `mix-blend-mode`, on the element or
    its `::before` or `::after`, unless a stacking context of its own inside
    the card holds it. `GlassDimLayer` and a badge with a `z-index` count;
    `Button`, `Slider` and `DisclosureGroup` hold their own parts, but
    `NavigationLink` has `z-index: 1` itself and counts;
  - no style rule that applies only in a state (`:hover`, `:focus`,
    `:focus-within`, `:active`, `:checked` and any other pseudo-class that is
    not structural) could give something in the card such a `z-index` or
    blend mode, a position, a display or a pseudo-element's content, start
    an animation that changes one of those, or turn off a stacking context
    that holds one. A rule with a state inside `:not()` counts wherever the
    rest of its selector matches;
  - every style sheet can be read: one from another origin without CORS
    counts (give its `<link>` a `crossorigin` attribute and serve it with
    CORS to have it read), as does a custom element without an open shadow
    root;
  - the card has at most 1,500 elements, read in 4ms; past either, it
    counts. A subtree with `display: none` is not read, as it paints nothing.

  The check runs on each open. While the panel is open, a change in the
  card (an element added, a class or style changed) or a new style sheet is
  checked again before it is painted, and if the card now needs its
  isolation, the panel moves to the top layer, still open and with focus
  where it was.
- These library containers send a menu inside them to the top layer:
  `NavigationBar` and the `TabView` bar (fixed, with a `z-index`), a
  swipeable `ListRow` (its content moves with a `transform`), and a
  `ScrollView` with pull to refresh (its content moves with a `transform`).
- While a panel is in the top layer, Safari on iOS 26 and later stops
  drawing the page under its toolbar and fills that strip with the page
  background, a solid bar along the bottom of the screen. To keep the page
  showing there, put the menu where nothing around it does any of the
  above. Without popover support a panel
  that needs the top layer sits under its trigger at `z-index` 200, inside
  the trigger's container, where that container can cut it off.
- A panel taller than the room on its side of the trigger, such as a long
  menu by a trigger near the bottom of the viewport, is capped to that room
  (its inline `max-height`) and scrolls inside, as an iOS menu does. It never
  covers the trigger. The cap is at least 60px, about one row, and when the
  side it opened on shrinks below that as the page scrolls, it flips to the
  other side. Escape or a press outside closes it.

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
- As in iOS 26, the alert's bold title and its message lead from the inline
  start (the left in LTR, the right in RTL), and the text field is a capsule
  like the buttons. The button labels stay centred.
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
  action, and never on a destructive one in either form. When every visible
  action is destructive (a "Delete Photo, Cancel"
  sheet), focus starts on the sheet itself, so one Return never deletes and
  the sheet opens without Cancel, as on iOS. Tab still reaches Cancel.
  Cancel shows beside the sheet, on the side away from the anchor, without
  pushing the sheet's rows. The side the sheet takes is chosen when it opens,
  with room for Cancel on the far side where the window allows, and kept
  until it closes, so nothing moves under the pointer. Without an
  anchor, or on a compact width, it is centred on the page, as iOS 26 centres
  an action sheet with no source, with the cancel action as its last button.
  On a compact width with an `anchor` it still grows out of that control, as
  an iPhone draws it, and settles centred. Under reduced motion it only fades.
  An anchor that is detached or hidden counts as none.
  A centred sheet with only destructive actions, such as one Delete, starts
  with focus on the sheet.
- Both forms are one glass panel with the title and message leading and each
  action a full width capsule, as on iOS 26. The keyboard focus ring follows
  the capsule.
- Escape and a click outside run the cancel action. With no cancel action they
  just close the sheet. While the cancel action is disabled they do nothing.
- Under `prefers-reduced-motion` or `data-reduced-motion="true"` the alert and
  the action sheet fade in, with no scale, slide or grow. Under reduced
  transparency their panels turn opaque, like the sheet.
- Text uses `--color-text` when the page sets it, else
  `--glass-text-color-default`. Destructive labels use the danger text colour.
  `--glass-alert-radius` (34px) and `--glass-action-sheet-radius` (40px) set
  the corners. Menu and action sheet text reads `--glass-fg` first, so it
  follows the backdrop's tone when that is set.
- A list with two cancel actions or an empty label logs a console warning.
- The alert and the action sheet are modal `<dialog>` elements, shown with
  `showModal()`, so one opened from a `Popover` is drawn above it and is not
  clipped by it. The `<dialog>` covers the viewport and is the
  `alertdialog`, named and described; the box inside draws the glass. The
  dim is the dialog's `::backdrop`, which Safari on iOS 26 and later carries
  under its toolbar. Where the browser has no modal dialogs they are opened
  with the `open` attribute at `z-index` 1100 and dim themselves. A `Menu`
  or `Popover` opened inside one is drawn above it.
- While one is open the browser blocks everything outside it. A toast,
  banner or picker the page adds to the body then cannot be used: render it
  inside the dialog, or wait for it to close.
- When the browser closes the dialog itself (a second Escape it no longer
  lets the page cancel, or a back gesture), the component closes too: the
  alert runs its Escape action if it has one, the action sheet cancels.
- An anchored action sheet (beside its anchor on a regular width) has a clear
  `::backdrop`, as iOS does not dim behind a popover. Safari on iOS 26 and
  later fills the strip under its toolbar with the page background while one
  is open; a faint dim does not change that, only a visible one does.
- Safari before 17.4 does not pass custom properties into `::backdrop`, so
  there the dim's fade runs at its default length whatever
  `--glass-alert-duration` or `--glass-action-sheet-duration` says.

## Actions

| Export                           | Purpose                                                |
| -------------------------------- | ------------------------------------------------------ |
| `scrollEdge`                     | Fade a scroll container at edges meeting glass chrome. |
| `dragSnap`                       | Detent-based drag gesture (used by `Sheet`). Pass `onDismiss` to let a long pull or flick below the smallest detent dismiss. |
| `startSheetExit`                 | Slide a sheet down and out, then report completion.    |
| `swipeActions`                   | Swipe a row aside to reveal actions.                   |
| `refreshable`                    | Pull-to-refresh gesture.                               |
| `adaptiveTone`                   | Flips text on glass between dark and light to suit the backdrop. Used by `Glass`. `refreshAdaptiveTone()` re-checks every surface. |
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

Native preference handling with zero config, where the browser reports the
preference:

- `prefers-reduced-transparency` -- surfaces go opaque, blur off. Chrome and
  Edge report it from 118. Safari (WebKit 27.2) and Firefox 159 do not (Firefox
  has it behind the `layout.css.prefers-reduced-transparency.enabled` pref):
  the query never matches there, whatever the system setting. Offer an in-app setting that sets
  `data-reduced-transparency="true"` for those browsers.
- `prefers-contrast: more` -- thicker borders, higher opacity
- `prefers-reduced-motion` -- transitions and motion highlights off
- `forced-colors: active` -- the adaptive tone on glass is off, so system colours win

Cross-browser fallback attributes (flip at `:root`):

- `data-reduced-transparency="true"`
- `data-contrast="more"`
- `data-reduced-motion="true"`

Call `syncAccessibilityPreferences()` to manage these automatically. It
writes each attribute from its media query and follows changes. A preference
the browser does not report is left alone: its attribute is neither set nor
removed, so an attribute your page set, from an in-app setting or rendered on
the server, stays. Reduced transparency in Safari and Firefox is that case.
Where the browser does report it, the attribute mirrors the system setting:
in Chrome, with no system preference, the call removes a
`data-reduced-transparency` your page set, and later system changes set or
remove it again. For an in-app setting that should win there
too, set the attribute after the call and again from your own change
handler, or do not call it.

`Sheet` is a modal dialog unless you pass `modal={false}`. While it is open or sliding out, the siblings of the
sheet and of each ancestor up to `body` get the `inert` attribute, and are
restored exactly when it closes. Ancestors are never made inert, and anything
you had already made inert stays inert. Tab and Shift+Tab wrap inside the
sheet, and focus returns to the element that opened it. The trap wraps at
either end and leaves the steps between to the browser, so its own Tab order
holds: one stop per radio group, a scrollable region's stop, controls in open
shadow roots. A control the browser does not draw, such as one in a closed
`<details>`, is passed over at the ends. Safari's default Tab skips buttons
and links, and from a sheet whose next stops are buttons it hands focus to the
browser toolbar, where no script can take it back. So in Safari, and other
browsers on WebKit such as every iOS browser (told by the user agent), the trap
takes each step itself, in the same order, open shadow roots included. A trap
whose container is inert, such as a sheet under a sheet opened from it, leaves
the key to the one on top. `Alert`, `ActionSheet` and the compact `Popover` use
the same trap.

The dimmed backdrop and the sheet are siblings inside a `.sheet-root` wrapper,
not the sheet inside the backdrop. The backdrop fades its `opacity`, which
makes an element the backdrop root of everything inside it, so a sheet inside
it blurred only the dimmed backdrop and the page showed through sharp. The
backdrop dims without blurring the page: Safari on iOS 26 and later fills the
strip under its toolbar with the page background, a solid bar, under a fixed
dim with a `backdrop-filter`, and tints it to match a plain one. The wrapper is a fixed layer over the
viewport at `--glass-sheet-z` (default `1000`) that ignores the pointer; the
modal backdrop and the sheet take it back. Each open sheet is one such layer,
so a sheet opened from another covers it with its own backdrop. Set the token
to move the layer, not `z-index` on `.sheet-backdrop`.

Under reduced transparency (the media query, or
`data-reduced-transparency="true"` on `:root` or on any element around the
parts, in both themes):

- `Glass`, and everything built on it, loses its blur and blended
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
- `Sheet` turns its blur off, and its background becomes near opaque
  (`--glass-sheet-bg` at 0.98 alpha). `Menu` goes opaque with it.
- The `NavigationBar` scroll edge effect becomes a solid bar, near opaque (`--glass-nav-bg` at 0.98 alpha), with no blur or fade.

The empty `::before` layer is removed from `Glass` and glass `Button`s, so a
`::before` rule of your own for the fill cannot cover the solid one, and
contrast checkers can read the background. Glass `Button`s, `IconButton`s and
the sheet close button also clear its `backdrop-filter`, so the computed style
reports no blur and a rule that gives the layer content back draws none. A tinted `Glass` keeps the layer to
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

`TabView` follows the WAI-ARIA tabs pattern. The bar is a `tablist` (named by
the optional `label` prop) of `tab`s carrying `aria-selected`, and the content
is a `tabpanel` labelled by the selected tab. Only the selected tab is in the
Tab order. Left and Right select the previous and next tab, wrapping at either
end and swapping under `dir="rtl"`; Home and End select the first and last.

```svelte
<TabView {tabs} bind:activeTab label="Sections" />
```

A `Button` with `href` and `disabled` renders a link with no `href`, marked
`aria-disabled="true"`. It cannot be focused or followed and does not call
`onclick`.

A disabled `Button`, link or `<button>`, renders at 50% opacity and ignores
the pointer, as a disabled `IconButton` does.

### Focus ring

The library's buttons, links, rows, tabs, menu items, switch and form controls
draw one shared ring for keyboard users. Restyle the rings with these tokens, set on `:root` or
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
`NavigationLink`, the `Menu` trigger, `Toggle`, `TextField`, `SearchField` or
`Picker` takes focus with no room for its ring, it sets `data-focus-ring="inset"` and draws the ring inside, in its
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
| `--glass-track`           | The unchecked `Toggle` track.                     | `rgba(235, 235, 245, 0.3)` dark, `rgba(60, 60, 67, 0.3)` light, `rgba(120, 120, 128, 0.32)` classic |
| `--glass-track-checked`   | The checked `Toggle` track.                       | `--color-accent`      |
| `--glass-segmented-track` | The `SegmentedControl` track.                   | `rgba(118, 118, 128, 0.24)` dark, `0.12` alpha light |
| `--glass-segmented-thumb` | The chosen `SegmentedControl` segment's thumb.  | `#636366` dark, `#ffffff` light |
| `--glass-slider-track`    | The unfilled `Slider` track.                      | `rgba(120, 120, 128, 0.24)` |
| `--glass-slider-fill`     | The filled part of the `Slider` track.            | `--color-accent`      |
| `--glass-slider-knob`     | The resting `Slider` knob.                        | `#ffffff`             |
| `--glass-slider-tick`     | A `Slider` tick mark off the fill.                | `rgba(120, 120, 128, 0.7)` |
| `--glass-slider-tick-filled` | A `Slider` tick mark under the fill.           | `rgba(255, 255, 255, 0.75)` |
| `--glass-badge-bg`        | The default `Badge` fill.                         | `rgba(118, 118, 128, 0.24)` dark, `0.12` alpha light |
| `--glass-field-fill`      | The `TextField` box and the filled `SearchField`. | `--glass-fg-wash` on toned glass, else `rgba(118, 118, 128, 0.24)` dark, `0.12` alpha light |
| `--glass-stepper-fill`    | The `Stepper` capsule.                            | as `--glass-field-fill` |
| `--color-on-accent`       | Labels on accent fills: filled `Button`, filled `IconButton` and `glassProminent`. | `white` |
| `--color-on-danger`       | The `destructive` `Button` label.                 | `white`               |
| `--glass-sheet-max-width` | `Sheet` width cap on viewports from 769px.        | `900px`               |
| `--glass-sheet-z`         | Stacking of each open `Sheet` and its backdrop.   | `1000`                |
| `--glass-floating-z`      | Stacking of a `Menu` or anchored `Popover` floating in place, not in the top layer. | `100000` |
| `--glass-sheet-inset`     | Gap around an `inset` `Sheet` below full height.  | `8px`                 |
| `--glass-sheet-inset-radius` | Lower corner radius of an `inset` `Sheet`.     | `--glass-radius-xl`   |
| `--glass-sheet-full-height-alpha` | Least background alpha of an `inset` `Sheet` at full height. | `0.94` |
| `--color-text`            | Text, including the `Sheet` title and header.     | the page's; the `Sheet` header falls back to `--glass-text-color-default` (`#f5f5f7` dark, `#1d1d1f` light) |
| `--glass-fg`              | Text on a toned glass surface (see Adaptive text on glass). Set by `data-glass-tone`. | `#000000` on `light`, `#ffffff` on `dark`, unset elsewhere |
| `--glass-fg-secondary`    | Secondary text on a toned glass surface.          | `--glass-fg` at 60%, or 80% or 100% near a mid backdrop |
| `--glass-fg-accent`       | Accent text on a toned glass surface, such as the selected tab. | `--color-accent` mixed toward `--glass-fg` until it holds 4.5:1 |
| `--glass-fg-danger`       | Danger text on a toned surface that names a label capsule, such as a destructive `Alert` action. | `--color-danger` at the theme's danger strength, mixed further toward `--glass-fg` until it holds 4.5:1 there, unset elsewhere |
| `--glass-fg-gradient`     | Gradient text on a toned glass surface. Read before `--glass-text-gradient`. | `--glass-fg` to `--glass-fg-secondary`, unset elsewhere |
| `--glass-fg-wash`         | Faint fill for a small part with text on toned glass, such as the default `Badge`. Leans away from `--glass-fg`. | `rgba(255, 255, 255, 0.12)` on `light`, `rgba(0, 0, 0, 0.12)` on `dark`, unset elsewhere |
| `--glass-tone-hover-bg`   | Hover fill of a capsule on toned glass, such as an `Alert` or `ActionSheet` button, and the `Stepper` buttons. Keeps the label at 4.5:1. | `rgba(0, 0, 0, 0.06)` on `light`, `rgba(0, 0, 0, 0.12)` on `dark`, unset elsewhere (then `--glass-hover-bg`) |
| `--glass-tone-press-bg`   | Its pressed fill, on the same capsules, the `Alert` button included. | `rgba(0, 0, 0, 0.1)` on `light`, `rgba(0, 0, 0, 0.22)` on `dark`, unset elsewhere (then `--glass-active-bg`) |
| `--glass-tone-hover-subtle` | Hover fill of a control on the toned glass itself, such as a `Menu` item, a segment or the `Picker`. Keeps the label at 4.5:1. | `rgba(0, 0, 0, 0.02)` on `light`, `rgba(0, 0, 0, 0.1)` on `dark`, unset elsewhere (then `--glass-hover-subtle`) |
| `--glass-tone-press-subtle` | Its pressed fill.                               | `rgba(0, 0, 0, 0.03)` on `light`, `rgba(0, 0, 0, 0.18)` on `dark`, unset elsewhere (then `--glass-active-subtle`) |
| `--glass-text-gradient`   | The `GlassSection` title and `Text` with `gradient`. Set in `glasslikeui.css`. | `#ffffff` to `#c7c7cc` dark, `#1d1d1f` to `#48484a` light |
| `--glass-button-fill`     | The resting fill of the plain `glass` `Button`. You own its contrast. | see below |
| `--glass-button-fill-hover` | Its hover fill.                                 | `--glass-button-fill`, else the library hover fill |
| `--glass-button-fill-active` | Its pressed fill.                              | `--glass-button-fill`, else the library pressed fill |
| `--glass-list-background` | The `List` card. You own the row text contrast on it. | `#1c1c1e` dark, `#ffffff` light |
| `--glass-list-separator`  | `ListRow` separators.                             | `rgba(84, 84, 88, 0.65)` dark, `rgba(60, 60, 67, 0.29)` light |
| `--glass-list-row-highlight` | A pressed interactive `ListRow`.               | `#3a3a3c` dark, `#d1d1d6` light |
| `--glass-list-inset`      | Side margin of an `inset` or `insetGrouped` `List`. | `16px`              |
| `--glass-list-radius`     | Corner radius of an `insetGrouped` `List`.        | `26px`                |
| `--glass-nav-edge-fade`   | How far the `NavigationBar` scroll edge effect fades below the bar. | `24px` |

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
| `--color-danger-text`                | the danger colour, 25% (dark) or 70% (light) |

They are unset by default. The strengths and direction are
`--glass-accent-text-strength`, `--glass-accent-text-strength-hover`,
`--glass-danger-text-strength` and `--glass-text-toward`. The highlight and
the danger strength take each theme's value from
`--glass-theme-dark-highlight`, `--glass-theme-light-highlight`,
`--glass-theme-dark-danger-text-strength` and
`--glass-theme-light-danger-text-strength`. An `Alert` toned for the other
theme reads those for that theme. Set them to change a theme's value in both
places. Values you set on `:root` for the theme still apply to an alert toned
for it. If you set an accent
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
inline works them out again from its own colour. On toned glass, accent text
inside such a wrapper keeps the wrapper's accent instead of the accent the
glass measured for its own, so its contrast there is yours to check. A
wrapper that sets either from a stylesheet cannot be detected, so mark it:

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

| Browser             | Support |
| ------------------- | ------- |
| Chrome / Edge 118+  | Full. Reports `prefers-reduced-transparency` (from 118). |
| Chrome / Edge 114+  | Full, except `prefers-reduced-transparency`, which is not reported before 118. |
| Chrome / Edge 111+  | Full, except that `Menu` and the anchored `Popover` cannot use the top layer (no `popover` before 114): where something around them would clip them, they sit at a high `z-index` and that ancestor can cut them off. A `Glass` card counts as such an ancestor here. |
| Safari 17+          | Full, except `prefers-reduced-transparency`, which Safari does not report (checked in WebKit 27.2): set `data-reduced-transparency="true"` from an in-app setting. |
| Safari 16.2+        | As 17, without the top layer for `Menu` and the anchored `Popover` (no `popover` before 17). A `Glass` card counts as an ancestor that clips them here. |
| Firefox 125+        | Full, except `prefers-reduced-transparency` (not reported in Firefox 159, as in Safari). A `.glass-squircle` glass surface keeps rounded corners. |
| Firefox 121+        | As 125, without the top layer for `Menu` and the anchored `Popover` (no `popover` before 125). A `Menu` or anchored `Popover` in a `Glass` card does not float in place, as it could not move to the top layer if the card needed its isolation back: it falls back to `z-index` 200 inside the card. |
| Firefox 113 to 120  | No `:has()`, so a `Glass` holding one short label does not centre it, `MenuSection` draws no separator before a following item, and a minimised `TabView` keeps its labels. A `Menu` or anchored `Popover` in a `Glass` card cannot float in place (the card cannot let go of its isolation) or use the top layer (no `popover`), so it falls back to `z-index` 200 inside the card, where the card can cut it off. The `Picker` press shrink and fill under a mouse come from its own pressed mark, in rules of their own with no `:has()`, so they still show. |
| Older               | `color-mix()` (Chrome 111, Safari 16.2, Firefox 113) shades buttons, badges and focus rings; without it those colours are dropped. Without `backdrop-filter`, surfaces fall back to near opaque through `@supports not`. |
| SSR                 | All actions guard `typeof window`. |

The full height `Sheet` uses relative colours (`rgb(from ...)` with
`max(alpha, ...)`, Chrome 119, Safari 18, Firefox 128) to raise its opacity,
and keeps `--glass-sheet-bg` where they are missing. Safari 16.4 to 17 parse an
older form of the syntax whose channel calculations do not work, so the full
height opacity there may not rise.

### Nested glass

An element with `backdrop-filter`, `filter`, `opacity` under 1, `mask`,
`clip-path` or a `mix-blend-mode` is the backdrop root of everything inside
it: a blur inside it sees only what that element paints, not the page behind.
Chrome, Safari and Firefox all follow this rule. The library keeps every blur
it draws out of such an element:

- `Glass` blurs on its `::before`, not on the surface, so a `Glass` inside a
  `Glass` blurs the page through both.
- The `Sheet` backdrop is drawn beside the sheet, not around it.
- A floating panel that blurs on its own element (`Sheet`, `Menu`, `Popover`,
  `Alert`, the centred `ActionSheet`) is the backdrop root of its content, so
  glass inside it, such as the sheet close button or a `Glass` card, blurs the
  panel's own fill rather than the page. The panel itself is already blurred,
  so this reads as a slightly stronger fill.

What the library cannot control is your markup: a `backdrop-filter`, `filter`,
`opacity`, `mask` or `clip-path` on any ancestor of a glass surface (a page
panel of your own with a blur, a fading route wrapper, a masked scroller) stops
the blur of every surface inside it. Put such a panel's blur on a pseudo
element or a sibling layer, as `Glass` does, or make the panel a `Glass`. While
an overlay fades in, its `opacity` is under 1, so its glass reaches full blur
when the fade ends.

## Build / test

```sh
npm run package        # svelte-package build
npm test               # vitest once
npm run test:watch     # vitest watch
npm run test:coverage  # with v8 coverage
npm run test:mutation  # Stryker mutation tests on every module (CI mutates only the lines a change touches)
npm run test:browser   # real Chromium, Firefox and WebKit (npx playwright install first)
```

The engineering rules are in `standards.md`. How the library is built, and
the dependency rings its architecture test enforces, are in
`Documentation/Architecture/`.

## License

Mozilla Public License 2.0 (MPL-2.0). Copyright (c) 2026 Beau Ayres. See `LICENSE`.
