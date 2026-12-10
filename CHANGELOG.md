# Changelog

## Unreleased

### Fixed

- The `Toggle` track now follows a dragged knob, as on iOS, on any switch
  with the glass knob (the default, or `knob="glass"`, the classic
  appearance included). While the knob is held, the track shows the off fill once the knob crosses the middle
  toward off, and the on fill once it crosses back, with the same transition
  as a tap. Before, the track kept the fill of the value until the knob was
  let go. The value, `aria-checked` and `onchange` still change only on
  release, and a `pointercancel` puts the starting fill back. The label
  carries `data-drag-side="on"` or `"off"` while the knob is dragged. Under
  forced colours the track and knob take the system colours of the side the
  knob is on.
- A `Toggle` disabled while its knob is dragged lets go of the knob on the
  next pointer move or release and commits nothing: `checked` stays as it
  was and `onchange` is not called. Before, the release still set `checked`
  and called `onchange` on the disabled switch.

## 1.16.0

### Added

- `Glass` takes `floatInPlace`. A `Menu` or anchored `Popover` opened inside
  such a card floats in place instead of going in the top layer, so Safari
  on iOS 26 and later no longer shows a solid bar under its toolbar while it
  is open. While one is open in place, the card's surface and content stop
  isolating (`isolation: auto`), so the panel is drawn over later cards and
  fixed bars; they isolate again when it closes. Use it only on a card with
  no child that has a `z-index` other than 0, a `mix-blend-mode`, a
  `GlassDimLayer` or a `NavigationLink`, which would paint against the page
  while a menu is open. Every `Glass` around the menu needs it. It has no
  effect on an `interactive` card or in a browser without `:has()`. Without
  the prop, a menu in a `Glass` card goes in the top layer, as in 1.15.0.
  `GlassCard`, `GlassSection` and `ToolbarItemGroup` take `floatInPlace`
  too and pass it to their `Glass`.

### Changed

- `Glass` renders an empty `<span class="glass-rim" aria-hidden="true">` as
  the first child of its surface, before `.glass-content`, and the surface
  carries a new `has-rim` class. The lens rim and sheen are drawn by that
  span. `Glass` no longer draws the surface's `::after`. The glass paints
  the same pixels as 1.15.0.
- `.glass-content` in a `Glass` has `z-index: auto` and `isolation: isolate`
  in place of `z-index: 2`, so a `z-index` or blend mode inside a card still
  stays in it. `lens.css` keeps the `::after` rim and `z-index: 2` for markup
  of your own without a rim element.
- `Button`, `Slider`, the `DisclosureGroup` header and `SegmentedControl`
  are `isolation: isolate`, so the `Button` loading spinner and the parts of
  the others keep their `z-index` inside them, also under reduced
  transparency, where `SegmentedControl` drops the `backdrop-filter` that
  held its segments. They paint and hit-test as before.

## 1.15.0

### Fixed

- Safari on iOS 26 and later no longer shows a solid bar under its toolbar
  while an `Alert`, `ActionSheet`, `Sheet` or a `Popover` shown as a sheet
  is open, and while a `Menu` or anchored `Popover` floats where nothing
  around it clips it. Safari tints the strip under its toolbar to match a
  modal dialog's `::backdrop` or a plain fixed dim, but fills it with the
  page background for anything else in the top layer and for a dim with a
  `backdrop-filter`, so the dim stopped at the toolbar over a bar of the page
  colour (black in a dark theme). The `Alert`, `ActionSheet` and `Popover`
  sheet are now modal `<dialog>` elements with the dim on `::backdrop`, the
  `<dialog>` holding the dialog role and name. The `Sheet` stays a layer of
  the page and dims without a blur. `Menu` and the anchored `Popover` float
  in place at `--glass-floating-z`, and go in the top layer only where an
  ancestor would clip them, move them or let later content cover them, such
  as a `Glass` card (see the README). There the bar still shows while they
  are open, as it does under an anchored `ActionSheet`. A `Menu` or
  `Popover` opened inside a dialog is drawn above it and stays usable. When
  the browser closes one of the modal dialogs itself, the component closes
  too. The adaptive tone reads the `::backdrop` dim and the page the modal
  blocks, so text on these surfaces keeps its contrast.
- The rows of a `plain` `List` on toned glass follow the tone. Their title,
  subtitle and trailing text kept the theme colour, so on glass toned the
  other way from the theme they fell to 1.19:1 to 1.76:1. They now read
  `--glass-fg` and `--glass-fg-secondary` with the theme colour as the
  fallback, and hold 4.5:1 at rest, hovered and pressed over every backdrop
  the adaptive tone tests use. On toned glass, hover and press take the
  tone's row shading (`--glass-tone-hover-subtle` and
  `--glass-tone-press-subtle`), as `Menu` rows and `DisclosureGroup` headers
  do, in place of the theme fills, whose opaque pressed highlight hid the
  toned chevron (1.30:1).
- A `plain` `Button` on toned glass, such as one in a `NavigationBar`
  `trailing` slot, takes the accent the glass measured for its backdrop
  (`--glass-fg-accent`), as the `Picker` value and the `TabView` tab do. It
  kept the theme accent text, which fell to 1.23:1 to 2.95:1 over a page
  that does not suit the theme.
- A destructive `plain`, `outlined` or `tinted` `Button` on toned glass takes
  the danger text the glass measures for it (`--glass-fg-danger`), as the
  `Alert` and `Menu` do for theirs. The glass holding one measures it on its
  own fill, from the Button's theme strength, so it stays as red as holds
  4.5:1. It kept the theme danger text, down to 1.18:1.
- `outlined` and `tinted` `Button`s on toned glass take the measured accent
  for the label and the outline, and their fills lean away from the label
  (`--glass-fg-wash`) in place of the accent washes. They fell to 1.08:1, and
  the outline to 1.00:1.
- Inside a wrapper with its own `--color-accent`, set inline or marked
  `glass-accent-scope`, accent text on toned glass keeps the wrapper's accent
  rather than the accent the glass measured for its own.
- `SymbolImage` under forced colours takes the system colour of the text
  around it. Chromium kept its authored colour and Firefox its authored
  stroke, so a tertiary chevron stayed grey.
- Hover and press on toned glass no longer cost a label its 4.5:1. They
  used the theme's fills, which lean toward the theme's label colour, so on
  glass toned the other way, or over a mid grey, a label lost contrast under
  the pointer. Over a mid grey page in the dark theme, an `ActionSheet` or
  `Alert` label held 4.77:1 at rest, 4.07:1 hovered and 3.77:1 pressed. Now
  hover and press darken the control on both tones: well away from the light
  label of the dark tone, so it only gains contrast, and faintly under the
  dark label of the light tone, little enough that it keeps 4.5:1. This
  covers the `Alert` and `ActionSheet` capsules, `Menu` items, submenu
  triggers and the rows of an open submenu, `Picker`, `Stepper` (whose
  press leaned toward its glyph, down to 3.36:1), the plain `IconButton`
  and `SegmentedControl`. Off toned glass, each keeps the theme's fill.
- A held `Alert` button now shows a press fill, as the `ActionSheet` does.
  It showed its hover fill under a mouse and nothing under touch.
- A held submenu trigger now shows the press fill a menu row does.
- A held `Picker` shows its press fill in Chromium, which opens the native
  list on mousedown and never matches `:active` on the select. The picker
  marks a mouse press itself (`data-pressed` on `.picker-control`). Touch
  and pen already match `:active` there.
- `data-reduced-motion="true"` on a section of the page now turns off the
  effects that read `--glass-motion-enabled` inside it, as it already did
  for the press effects that match it on any ancestor.
- A held `SegmentedControl` segment no longer fades to 60% opacity, which
  took its label to 2.99:1 on toned glass and to 4.23:1 on the light
  theme's own track. It is shaded instead.

### Added

- `DisclosureGroup`: a `List` row that opens to show more, as SwiftUI's
  `DisclosureGroup`. The header is drawn as a `ListRow`, with `title`,
  `subtitle`, `leading` or a `label` snippet of your own, and a trailing
  chevron that turns down while open. It is a native `details` element, so
  it works with no script, find in page opens it and screen readers hear
  expanded or collapsed. It takes `bind:open`, an `open` default and a
  shared `name`. It honours reduced motion, more contrast, forced colours
  and right to left layouts, and on toned glass follows the tone.
- `--glass-tone-hover-bg`, `--glass-tone-press-bg`, `--glass-tone-hover-subtle`
  and `--glass-tone-press-subtle`: the hover and press fills on toned glass,
  set by `data-glass-tone` and unset elsewhere. Read them with the theme
  token as the fallback for a hover or press fill of your own on glass.

### Visible change

- The `Sheet` backdrop dims the page without blurring it. A blur under the
  dim brought back the bar under Safari's toolbar. `--glass-backdrop-blur` is
  no longer read.
- `Menu` and the anchored `Popover` floating in place stack at
  `--glass-floating-z` (`100000`), over a page's fixed headers and banners,
  where they were at `z-index` 200 and 300.
- On toned glass that matches the theme, the rows of a `plain` `List` are
  pure black or white rather than the theme text colour, and a `plain`
  `Button` shows more of the accent. On toned glass of either kind, an
  `outlined` or `tinted` `Button` has a faint white or black fill that leans
  away from its label in place of the accent tint. Off toned glass, on a
  `List` card and with `data-glass-adaptive="off"`, nothing changes.
- On toned glass under light labels, hover and press darken the control
  (12% and 22% black on a capsule, 10% and 18% on a row), where they used to
  lighten it.
- On toned glass under dark labels, hover and press darken faintly: 6% and
  10% black on an `Alert` or `ActionSheet` capsule (the `Alert` press is
  new), 2% and 3% on a menu row,
  a segment, the `Picker` and a plain `IconButton`. Over a white page the
  capsule change is clear. The row change is faint, about as the light
  theme's own hover was, since a stronger one would take a label that sits
  near 4.5:1 at rest below it.
- The `ActionSheet` and `Alert` buttons, `Menu` items and submenu triggers,
  the `Picker`, `Stepper`, `SegmentedControl` segments and the plain
  `IconButton` shrink by 3% while held, as the `Alert` button already did,
  and not under reduced motion (the `Alert` button used to shrink there
  too). The `Picker` shrinks its select and chevrons together. The shrink
  keeps the hit area, so a press near the edge still lands.
- A held `SegmentedControl` segment is shaded, not faded.
- A held `ListRow` that is a link or a button (`href` or `onclick`) shrinks
  by 3%, as a `Menu` row does, and keeps its hit area while it does. It does
  not shrink under reduced motion, while it is swiped or swiped open, or when
  it is only `interactive`, so a control inside it stays under the pointer.
  An interactive row's hover fill shows only where the pointer can hover.
- A destructive `Button` added to toned glass after the glass was measured,
  such as a Delete button shown in edit mode, has the glass measure its
  danger text again on the next frame.
- Off toned glass, a held `Alert` button and a held submenu trigger now
  take the theme's press fill (`--glass-active-bg` and
  `--glass-active-subtle`), where they showed only their hover fill.

## 1.14.0

### Fixed

- `SearchField` and `TextField` no longer expose the same text twice to a
  screen reader. A hint that reads as the label, which is the default hint of
  a `SearchField`, is drawn over the empty input with `aria-hidden` instead of
  being set as its `placeholder`, which VoiceOver, NVDA and JAWS read after
  the name. It looks the same, follows `dir="rtl"`, takes `GrayText` under
  forced colours and hides under autofilled text, under text a `number`
  field cannot read yet, and at once when a form reset puts text back. A
  `placeholder` that says something else is still a real placeholder. The
  hint elements, `.search-field-hint` and `.text-field-hint`, are public
  styling hooks.

### Added

- `SearchField` takes `landmarkLabel`, a name for its `search` landmark on a
  page with more than one search.
- The agent skill installs with one command. The repository is a Claude Code
  plugin marketplace (`/plugin marketplace add DeveloperBeau/GlassLikeUI`,
  then `/plugin install glasslikeui@glasslikeui`), a GitHub Copilot CLI
  plugin, a Codex plugin marketplace and a Gemini CLI extension, and
  `npx skills add DeveloperBeau/GlassLikeUI` installs it for Cursor, OpenCode
  and others. The manifests stay out of the npm package. The README covers
  pinning a tag and matching the installed package.

### Visible change

- The `SearchField` `search` landmark has no `aria-label` by default. It used
  to repeat `label`, so a screen reader read the label as the landmark name
  and again as the field name. A `landmarkLabel` that repeats `label` is left
  out too.
- A `SearchField` with no distinct `placeholder`, and a `TextField` whose
  `placeholder` repeats its label, have no `placeholder` attribute. The hint
  is a `.search-field-hint` or `.text-field-hint` element over the input, and
  the input sits in a new `.search-field-entry` or `.text-field-entry`
  wrapper inside the box.

## 1.13.0

### Added

- `TextField`: a labelled text field over a native input, with `help` and
  `error` text wired through `aria-describedby`, `aria-invalid` and a polite
  live region, `hidesLabel`, the `text`, `email`, `password`, `url`, `tel`
  and `number` types, `name`, `autocomplete`, `required`, `readonly`, and an
  optional clear button (`clearable`, `clearLabel`, `onclear`). The clear
  button is the Tab stop after the input and is removed while there is
  nothing to clear. Escape clears a clearable field too, and clearing puts
  focus back in the input. A clear sends a native `input` event. `onsubmit`
  fires on Return.
- `SearchField`: a search capsule with a magnifier and a clear button, in a
  named `search` landmark that `landmark={false}` drops. Escape clears it and
  only passes on when it is empty. `onsubmit` fires on Return or the search
  key. The clear button is a Tab stop after the input, as in `TextField`.
  `variant="glass"` sets it on a `Glass` capsule.
- `Stepper`: a minus and plus capsule over a WAI-ARIA spin button, with
  `min`, `max`, `step`, `wraps`, `autorepeat` on press and hold, `valueText`,
  and the buttons disabled at the bounds. Up, Down, Page Up, Page Down, Home
  and End work on the spin button. `name` sends the value with its form from a
  hidden input.
- `Picker`: a menu picker over a native select, in the iOS Settings style:
  the bare value and chevrons in the accent text colour, `--glass-fg-accent`
  on glass, with no fill at rest. It has `options` of the new
  exported `PickerOption` type, disabled options, a `placeholder`, `name` and
  `required`. A value that matches no option chooses nothing.
- Tokens `--glass-field-fill` (`TextField` and `SearchField`) and
  `--glass-stepper-fill` for the new fills.
- All four put their first value back on a form reset.
- All four follow the glass tone, keep 44px targets, draw the shared focus
  ring, inside a container that would clip it, and handle more contrast,
  forced colours and reduced motion.
- `Slider` takes `ticks`, tick marks on the track as iOS 26 draws them: `true`
  for one at every step (none past 51), or a list of values to mark. Ticks
  under the fill are light and the rest grey, set with `--glass-slider-tick`
  and `--glass-slider-tick-filled`. Off by default.
- `Slider` takes `neutralValue`, as SwiftUI's: the fill runs from that value to
  the knob, on either side, such as a balance control centred on 0. It changes
  only the drawing. Unset, the fill runs from the start as before.
- Browser tests for a long menu by a trigger near the bottom, the compact
  action sheet growing from its anchor, touch pull to refresh (real touch
  input in Chromium), swipe actions in Chromium's accessibility tree and the
  ARIA snapshot of every engine, and slider ticks. Touch tests for a carousel,
  an inner list, a text area and a horizontal `ScrollView` inside a
  refreshable scroller, and a swipe row in a narrow column beside another
  control, in both directions.
- Tokens `--glass-theme-dark-highlight`, `--glass-theme-light-highlight`,
  `--glass-theme-dark-danger-text-strength` and
  `--glass-theme-light-danger-text-strength`: each theme's value, which
  `--glass-highlight` and `--glass-danger-text-strength` now read, and which a
  toned `Alert` reads for the theme that suits its tone.
- `--glass-fg-danger` and `data-glass-tone-danger`: danger text on a toned
  surface that names a label capsule, as the `Alert` does.
- Browser tests, in Chromium, Firefox and WebKit, for the fixed `TabView` bar
  and dock, the height transition in a scaled container, the adaptive tone on
  the navigation bar and the floating surfaces, and how soon the tone follows
  a theme change, a scroll and a change under a fixed surface.

### Tests

- `npm run test:ssr` renders every exported component with `svelte/server`
  in Node, with no window or document, and checks the first HTML of the form
  controls. CI runs it after the unit tests.

### Fixed

- `Stepper`: on a phone the value text, such as "2 guests", wrapped onto two
  lines, squeezed by the label. The value now stays on one line. The label
  gives way first, wrapping down to its longest word. A value text still too
  long for the row is then cut short with an ellipsis, and the stepper takes
  `max-width: 100%`, so it never grows past its container, whether it is as
  wide as its content or stretched. `aria-valuetext` still holds all of it.
  Checked in Chromium, Firefox and WebKit at 320 and 390px, left to right and
  right to left.
- **Visible change:** the `ActionSheet` draws the rim of `Glass`, a thin
  `--glass-highlight` line and a soft white glow inside every edge, on its
  centred panel and on each group by its anchor, as the `Alert` does. It drew
  a line along the top edge only. Under reduced transparency it keeps the
  line and drops the glow. It keeps its drop shadows.
- **Visible change:** text on `Menu` panels, their open submenus and the
  `ActionSheet` follows the backdrop, as on the `Alert`. Each runs the
  adaptive tone and gets `data-glass-tone`: the menu panel, the centred action
  sheet, and each glass group of an action sheet by its anchor. Section
  titles, disabled items and the sheet message follow the secondary tone. The
  action sheet's capsules and its destructive label take the values of the
  theme that suits the tone, through `--_glass-tone-label-fill-*` and
  `--_glass-tone-danger-strength-*`, and its glass is veiled where no tone
  holds on both, as on the `Alert`. A menu names the deepest row tint under
  its labels (a pressed row in an open submenu) for each tone. Its destructive
  item sits on the glass, not on a light capsule, so where its red would not
  hold 4.5:1 there, as over a mid grey, the menu veils its glass in 5% steps,
  up to 40%, on whichever tone needs the least, until it does: under the
  light tone the label stays clearly red, its red more than 60 above its
  green and blue, and under the dark tone it keeps the theme's own danger
  text. Destructive labels read `--color-danger-text`, then
  `--glass-fg-danger`, then the theme's danger text. An open
  submenu, itself a `role="menu"`, takes its panel's tone instead of starting
  afresh. Every text holds 4.5:1 in both themes over light, dark, mid grey
  and swapped fills, checked in Chromium, Firefox and WebKit, and on
  Chromium's painted pixels.
- The last em dashes are gone from comments in `glasslikeui.css`, and a test
  keeps the repository free of them.

- `Menu`: a panel taller than the room on its side of the trigger, such as a
  long menu by a trigger near the bottom of the viewport, covered the trigger
  by up to the overflow (48px in the browser test). It is now capped to the
  room on that side, as an inline `max-height`, and scrolls inside, as an iOS
  menu does. A panel that fits is placed as before. A panel whose trigger
  scrolls out of view keeps its height. The cap never goes below 60px, about
  one row, so the panel never collapses with focus inside it. When the side it
  opened on shrinks below that, as the trigger scrolls to an edge, it flips to
  the other side.
- `ActionSheet` never puts first focus on a destructive action. A centred sheet
  with only a destructive action (or with a disabled Cancel and only
  destructive actions) focused that action, so one Return ran it. Focus now
  starts on the sheet. Tab still reaches the action, and Escape or a click
  outside closes the sheet.
- `ActionSheet` treats an anchor that is detached or hidden (no box) as none.
  It grew from the viewport's top left corner, and on a regular width sat
  there. It is now centred and scales in, at every width.
- `ScrollView` pull to refresh, and the `refreshable` action, work with a
  finger. The browser took a downward touch at the top over as a scroll and
  sent `pointercancel`, which ended the pull, so it never refreshed. Now a
  touch can start a pull only with one finger, with the scroller at its top,
  and not inside an inner scroller that is scrolled down (a list or a text
  area). Only for such a touch is an active `touchmove` listener added, and
  taken off when the finger lifts. Once the finger has moved 10px from where
  it started, so a pixel of jitter decides nothing, the direction decides the
  whole touch: mostly down, its moves are cancelled so the browser does not
  take it over. Sideways, diagonal or up, it is left to the browser. So a
  straight pull that starts on a carousel refreshes, as on iOS, and a swipe on
  it scrolls the carousel. A mouse drag follows the same rules.
- `ListRow` swipe actions are activated by VoiceOver on iOS, not the row.
  WebKit activates a web control by tapping the centre of its box, clip-path
  ignored, whenever the page has pointer or touch listeners (any Svelte app
  with a pointer handler does). A closed strip lay under the row, so that tap
  landed on the row. A closed strip is now moved 100000px to the left, past
  any row however wide, still clipped out of sight, in either direction. The
  row's `overflow: clip` keeps it out of the page's scrollable area. There the tap finds nothing, not the row and not a control beside
  a narrow list, and WebKit clicks the action itself. The strip comes back at
  once, with no slide, when the row opens, a drag starts or an action takes
  focus. The actions were already in the accessibility tree, named and not
  ignored, in Chromium, and in the ARIA snapshot of Chromium, Firefox and
  WebKit. The `swipeActions` action now writes `data-swipe-direction` from the
  start, not only after the first gesture.
- Safari 16.2 to 17.x blur glass again at the declared opacity. They support
  only `-webkit-backdrop-filter`, and the opaque fallback for engines without
  a blur asked for the unprefixed property alone, so they took
  `--glass-opacity: 0.92` and every glass surface was near opaque. The
  fallback now applies only where neither form is supported:
  `@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))`.
- **Visible change:** the fixed `TabView` dock (a search tab, a bottom
  accessory or `minimizeBehavior`) pads the end of the tab content by its own
  height, the accessory included, as the single fixed bar already did. The
  dock and its accessory, about 140px, used to cover the last lines of the
  content. A minimised dock keeps the padding of the expanded one, so the page
  does not shorten under the scroll that minimised it. The root gets a
  `fixed-dock` class. The dock also keeps clear of the bottom safe area, as
  the single bar does. An inline dock is unchanged. See UPGRADING.md.
- `TabView` tabs no longer snap when the bar minimises inside a scaled
  container. The height played from was read with `getBoundingClientRect`,
  which includes the transforms of every ancestor, so in a container drawn at
  half size each tab jumped to half its height and grew back. It is now the
  computed height, which also follows the element's `box-sizing`.
- **Visible change:** glass `Button`s and `IconButton`s, the `Sheet` and its
  close button, and the `Alert` draw the rim of `Glass`: a thin
  `--glass-highlight` line and a soft white glow inside every edge. They drew
  a line along the top edge only, so they did not match the glass beside
  them. Under reduced transparency they keep the line and drop the glow, as
  `Glass` does. The sheet and the alert keep their drop shadows.
- **Visible change:** text on the `NavigationBar`, the `Sheet`, the `Popover`
  panel and the `Alert` follows the backdrop, as on `Glass`. Each runs the
  adaptive tone and gets `data-glass-tone`, so its title, its text and plain
  controls on it read black or white, whichever holds 4.5:1 there. They kept
  the theme colours, so a page that set a lighter fill in the dark theme, or a
  page that is light under a dark theme bar, left light text on a light
  surface. With the default fills the tone matches the theme, and the text is
  black where it was `#1d1d1f` or white where it was `#f5f5f7`. The sheet
  colours its content with the tone, as `Glass` does. The sheet's close
  button keeps the theme colour on its own glass. On a toned `Alert`:
  - The tone is chosen so the labels hold on their button capsules as well
    as on the glass.
  - The capsules keep the theme's highlight, a little lighter than the glass.
    Where the labels would not hold 4.5:1 on both the glass and the capsule,
    the alert veils its glass, 5% at a time up to 40%: black under white
    labels, white under black ones. It takes the other tone where that needs
    less veil. On a mid grey page in the dark theme, white labels measured
    4.04:1 on their capsule. They now hold, under a light tone and a 5% veil.
  - The destructive label starts from the danger strength of the theme that
    suits the tone and steps toward the tone colour, 5% at a time, until it
    holds 4.5:1 on its capsule, which is all that is behind it
    (`data-glass-tone-danger`, `--glass-fg-danger`). Mixed toward black or
    white it keeps its hue, so on a light capsule it stays a clear red. It
    measured 3.07:1 on a mid grey page in the dark theme, and 3.24:1 under a
    dark fill in the light theme. Where no red holds, as on a mid grey capsule
    under white labels, it is the tone colour, as Cancel is.
  - A page's own `--color-danger-text` still wins. It is used as given and
    not checked for contrast.
  - The tone rules set only private variables. Where the tone is the
    theme's, a page's `--glass-highlight` and `--glass-danger-text-strength`,
    on `:root` or an ancestor, keep applying.

  All of this holds over the backdrop the tone can read, not over images.
  `Menu` and `ActionSheet` are unchanged. Pass `data-glass-adaptive="off"` on
  `<html>` or a wrapper to keep the theme colours.
- The adaptive tone leaves out a `::before` or `::after` that draws nothing,
  with `content: none` or faded to `opacity: 0`, and paints a faded one at its
  opacity. It counted the navigation bar's scroll edge fill at rest, where it
  is hidden. A layer with `display: none` or `visibility: hidden` is left out
  too, and a faded layer's `saturate()` counts by its opacity.
- The adaptive tone reads the page behind a modal `Sheet` or `Alert`. The
  modal makes the page inert, and hit testing skips inert elements, so the
  estimate read the canvas and the scrim. A sheet over a mid grey page took
  the light tone, and its text measured 3.66:1 or less. The inert part under
  each sample point is now walked and read below the modal layers.
  - The inert parts are found once a frame, and only those the surface lies
    over are walked.
  - A `display: contents` wrapper is looked through.
  - Inert elements are ordered by the z-index of their positioned
    ancestors. One painted above the surface is left out.
  - What stays approximate: a child outside its parent's box is not looked
    for, and within one stacking layer the order is the document's.
- The adaptive tone reads a linear gradient under blurring glass as the blur
  paints it, not the colour under each sample point. It takes a Gaussian
  average along the gradient's line, with the blur radius as its standard
  deviation, and a faded layer blurs only as far as it shows. Over fine
  black and white stripes it read the stripe under the point, so dark-tone
  secondary text sat at 3.40:1 on the mid grey the glass really paints. Only
  engines that paint `backdrop-filter` mix it.
  - Radial and conic gradients are not mixed. Each of their colours is a
    possible backdrop, which is stricter.
  - Past the element's box the gradient is read on, and the content beside
    it is not.
- The adaptive tone samples the part of a surface inside the viewport. It
  sampled fixed fractions of the whole box and dropped the points outside, so
  a `Sheet` at a detent of a quarter of the viewport or less, whose sampled
  rows were below the screen, was never toned.
- While a surface's own fill changes in a transition, as the navigation bar's
  scroll edge fades in, the adaptive tone measures it every frame until the
  last fill transition on it ends, each property and pseudo-element counted
  apart. The title kept the tone of the bare page until the next
  500ms check.
- Before it is measured, as before hydration or with no script, a fixed
  `TabView` dock with a bottom accessory pads the content by 8.9375rem (143px),
  the height of the default bar and a one line accessory. It used the single
  bar's 4.8125rem, so the content ended under the accessory and then jumped.

### Changed

- **Visible change:** an `ActionSheet` with an `anchor` on a compact width
  grows out of that control, as an iPhone draws it, then settles centred as
  before. It scaled in from the centre. Under reduced motion it only fades.
  The sheet has a new `grows` class while it has an anchor.
- **Visible change:** destructive text is deeper, so it holds 4.5:1 on the grey
  capsule tint iOS 26 gives dialog buttons (`systemFill`) as well as on the
  glass highlight. `--glass-danger-text-strength` is `25%` in the dark theme
  (was `30%`) and `70%` in the light one (was `78%`). It colours destructive
  `Alert`, `ActionSheet` and `MenuItem` labels, and `Text` with
  `color="danger"`.
- **Visible change:** the default and accent `Badge` are iOS filled capsules
  with no outline and a semibold (600) label. They lose their 1px border, so a
  text badge (a `label` with no `count` or `dot`) is 2px smaller each way.
  Count and dot badges keep their size. `--glass-badge-bg` is the iOS
  `tertiarySystemFill`: `rgba(118, 118, 128, 0.24)` dark and
  `rgba(118, 118, 128, 0.12)` light (was a white or black wash). Under more
  contrast every badge has a `currentColor` outline at `--glass-border-width`,
  and under forced colours a `CanvasText` one.
- **Visible change:** a `dot` `Badge` in the default or accent variant is drawn
  solid, so it holds 3:1 on the page: grey (`#8e8e93` dark, `#7c7c80` light, or
  the secondary tone on toned glass) or the accent as text. The default dot was
  about 1.1:1 on white.

### Documentation

- README and the skill describe the menu cap, the compact action sheet grow,
  the action sheet focus rule, touch pull to refresh, where a closed swipe
  strip sits, the badge look and the slider's ticks and neutral value.


## 1.12.0

### Fixed

- `Sheet` blurs the page again. The sheet sat inside its dimmed backdrop,
  which has a `backdrop-filter` and fades its `opacity`. Either makes an
  element the backdrop root of everything inside it, so the sheet's own blur
  saw only the dimmed backdrop, and the page showed through it sharp behind
  the backdrop's light 4px blur. Chrome paints it that way, and Safari and
  Firefox follow the same rule. The backdrop is now a sibling of the sheet,
  inside a `.sheet-root` wrapper, a fixed layer over the viewport at
  `--glass-sheet-z` that ignores the pointer, so a sheet opened from another
  covers it with its own backdrop. The page behind is made inert from the
  wrapper, so the backdrop still takes the press that
  closes the sheet. Drag, detents, the focus trap, Escape, reduced motion and
  reduced transparency work as before. The sheet no longer fades out with the
  backdrop as it slides away; it only slides. See UPGRADING.md.
- The modal focus trap (`Sheet`, `Alert`, `ActionSheet`, compact `Popover`
  and `trapTab`) keeps Safari's default Tab inside. Safari skips buttons and
  links, so its step from the grabber passed the sheet's buttons and handed
  focus to the browser toolbar, leaving `document.activeElement` where it was
  (seen in Safari 27.2 through safaridriver). In Safari, and other browsers on
  WebKit, told by the user agent, the trap now takes each step itself, open
  shadow roots included. Chrome and Firefox still take the steps between the
  ends, so radio groups, scrollable regions and shadow DOM keep their order,
  and a step that lands outside is brought back to the next control inside. At the ends it skips controls the browser does not draw, such as one
  in a closed `<details>`, counts a named radio group as one stop, and leaves
  the key to the browser when no control takes focus.
- A modal opened over another, such as a sheet opened from a sheet, keeps Tab.
  The modal underneath also saw the key and, with all of its controls inert,
  swallowed it, so focus stayed where it was. A trap whose container is inert
  now leaves the key alone. 1.11.1 has the same fault.
- `ListRow` swipe actions are reachable with Safari's default Tab. Safari
  stops only on text fields and elements with an explicit `tabindex`, so Tab
  from a row never reached its actions and Shift+Tab went to the page. The
  row's button or link and every control in its action strips now get
  `tabindex="0"`, unless they have a `tabindex` already, and lose it when the
  row goes. The `swipeActions` action does the same for its node, the node
  itself included when it is a button or link, and its strips, and marks
  controls added to them later.
  Chrome and Firefox already stopped on them, so their Tab order is the same.
- Under reduced transparency, glass `Button`s, `IconButton`s and the sheet
  close button also clear the `backdrop-filter` of their `::before`. The layer
  already had `content: none`, so nothing was drawn, but the computed style
  still reported the blur, and a rule that gave the layer content back drew
  it.
- `syncAccessibilityPreferences()` leaves the attribute of a preference the
  browser does not report alone. Safari (WebKit 27.2) and Firefox 159 do not
  report `prefers-reduced-transparency`, so the call removed a
  `data-reduced-transparency` the page had set from its own setting or on the
  server.

### Documentation

- The README browser table gives the floors the code needs: `popover` for the
  top layer (Chrome 114, Safari 17, Firefox 125), `:has()` (Firefox 121) and
  `color-mix()` (Chrome 111, Safari 16.2, Firefox 113). Safari is no longer
  said to support `prefers-reduced-transparency`; only Chrome and Edge report
  it, from 118. Relative colours need Safari 18 in full.
- New "Nested glass" section in the README and the skill's glass rules: which
  elements stop a blur inside them, what the library does about it, and the
  limit left to the page.
- The adaptive tone notes say the estimate reads the computed fill, and why a
  page should not force theme text on glass under more contrast.

### Added

- Token `--glass-sheet-z` (default `1000`) places each open sheet's layer,
  which holds its backdrop and the sheet.
- Browser tests for nested glass, reduced transparency, the Safari Tab order
  and the adaptive tone over a heavier fill, in Chromium, Firefox and WebKit.

## 1.11.1

### Fixed

- `Menu` is shown in the top layer where the browser supports the `popover`
  attribute, as the alert, action sheet and popover already were. Its panel
  was absolutely positioned inside the trigger's container, so a clipping or
  isolated glass card cut it off and drew the card's own text over it. It is
  now placed against the viewport by its trigger, below when it fits and
  above when it does not, keeps its side while a submenu opens in it, and
  follows the trigger as the page scrolls or resizes. Once the trigger has
  scrolled out of view the panel goes with it instead of staying pinned to
  the viewport's edge. Focus, Escape, the press
  outside, the keys, `morph` and reduced motion work as before. Without
  popover support it stays absolutely positioned at `z-index` 200.
- Check custom styling of `.glass-menu-panel`. With popover support it now
  renders in the top layer with `popover="manual"`, `data-floating`,
  `data-side`, `position: fixed` and inline `top`, `left` and
  `transform-origin`. CSS that set its `top`, `left`, `right` or `z-index`,
  and end-to-end tests that expect it inside its container, need updating.
  jsdom has no `showPopover`, so unit tests there see the fallback. See
  UPGRADING.md.
- The inset `Sheet` showed in Safari as an empty block at the top of the
  viewport. Its frame was `overflow: hidden`, which makes a scroll container,
  and WebKit scrolled it to the focused sheet while the sheet was still below
  the frame, so the sheet was drawn up to a viewport too high with its title
  and content off the top. The frame is now `overflow: clip`, which cannot
  scroll, with `hidden` kept for engines without `clip`.
- Showing an overlay in the top layer twice no longer throws: an element that
  is already an open popover is left as it is.

### Added

- Browser tests in real Chromium, Firefox and WebKit (`npm run test:browser`), for what
  jsdom cannot see: the top layer, clipping and painted geometry. CI runs them.

## 1.11.0

### Added

- `GlassDimLayer` accepts `media`. With it the layer dims an `img`, `video` or
  `canvas` in the same container: it sits at `z-index: 0`, over in-flow
  content before it and under positioned content after it, such as the clear
  `Glass`. Without it nothing changes. See "Where GlassDimLayer goes" in the
  README for the markup.
- Tokens `--glass-fg-gradient` (gradient text on toned glass) and
  `--glass-fg-wash` (a faint fill that leans away from the text on toned
  glass, read by the default `Badge`). Both are set only on toned glass.
- An agent skill for coding assistants in `skills/glasslikeui/`, in the Agent
  Skills format. `SKILL.md` is a short entry point with the rules that always
  apply and an index. Topic files cover setup (including the page colours the
  library leaves to the app), the glass rules, adaptive tone, accessibility
  and the deprecated APIs. `components/` has one file per component with every
  prop, its type and default, examples and common mistakes.
- `llms.txt` at the package root, linking the README, the skill files and
  UPGRADING.md.
- The package now ships `skills/`, `llms.txt` and `UPGRADING.md`. "Using with
  AI assistants" in the README says how to install the skill.
- A test keeps the skill in step with the library: every documented prop,
  type and default matches the component source, every example compiles under
  svelte-check, and every component, function, stylesheet, token, `data-*`
  attribute and deprecated name it gives exists.

### Fixed

- The published 1.10.0 JavaScript was lowered to ES5, so every `for...of`
  loop and spread over a `Map`, a `Set` or an iterator did nothing. The
  package now ships the ES2025 that `tsconfig.json` asks for. In 1.10.0:
  - Automatic tone on `Glass` never ran. Each pass copied the queue of
    surfaces to measure, a `Set`, into an empty list, so no `tone="auto"`
    surface was ever measured. Re-measuring on scroll, resize, theme change,
    the floating surface poll, `popstate` and `hashchange`, and through
    `refreshAdaptiveTone()`, did nothing either. A forced `tone="light"` or
    `"dark"` was not affected.
  - `Sheet` detent snapping always picked the first detent.
    `nearestDetentIndex(0.95, [0.25, 0.5, 1])` returned 0, not 2.
  - The glass saturation used for adaptive tone was always 1.
    `readSaturation('blur(10px) saturate(180%)')` returned 1, not 1.8.
  - `TabView` scroll-to-minimise: `restart()` did not restart the scroll
    runs, and runs for scrollers that had left the page were never dropped.
  - `ListRow` swipe actions: opening a row did not close the row already
    open.
  - `TabView` did not animate its height when the selected tab changed.
- The published 1.10.0 component types failed a consumer's `svelte-check`
  under `skipLibCheck: false`, with 38 errors of the form
  `Type 'string' does not satisfy the constraint '"" | keyof Props'`. Each
  component's bindings now name the props that accept `bind:`, such as
  `Component<Props, {}, "checked">` for `Toggle`. `FOCUSABLE_SELECTOR` is
  typed `string`, not `any`. `BUTTON_ROLE_ALIASES` and `BUTTON_GLASS_STYLE`
  get their real types in place of `Record<string, any>` and
  `Record<string, GlassButtonStyle>`. So `ButtonRoleInput` is a `ButtonRole`
  or `'primary'`, and `GlassButtonVariant` is `'glass'` or
  `'glassProminent'`, where both had widened to `string`. See UPGRADING.md.
- **Visible change:** `Text` follows the tone of the glass behind it. Its
  `primary`, `secondary`, `tertiary` and `accent` colours read
  `--glass-fg`, `--glass-fg-secondary` and `--glass-fg-accent` first, with
  the theme colour as the fallback, as `Label` and `SymbolImage` do. On glass
  over a backdrop that is the opposite of the theme, such as dark theme glass
  over a white page, it was theme ink and fell well below 4.5:1. Off glass
  nothing changes. `white` and `danger` stay as set.
- **Visible change:** gradient text on toned glass (`Text` with `gradient`
  and the `GlassSection` title) runs from `--glass-fg` to
  `--glass-fg-secondary`, through the new `--glass-fg-gradient`, so it does
  not vanish when the tone is the opposite of the theme. Untoned, it is the
  theme gradient as before.
- **Visible change:** `NavigationLink` (when not active), the default `Badge`,
  `ProgressView` (label, value and spinner), the `GlassSection` subtitle and
  `SymbolImage color="accent"` read the tone tokens first, so they flip with
  the glass they sit on. On toned glass the default `Badge` fill is
  `--glass-fg-wash`, which leans away from the text. Its theme fill (white
  in the dark theme) leaned toward white text and cut its contrast to about
  3:1 over mid grey backdrops. The `ProgressView` glass platter starts afresh, so
  its text keeps the theme colour its own fill was made for.
- **Visible change:** the opaque `List` card (every style but `plain`) starts
  afresh, as filled buttons do, so a `Toggle` label or other text in a list on
  toned glass keeps the theme colour of the card instead of the glass tone.
- `Text` `alignment` uses the logical `start` and `end` for `leading` and
  `trailing`, so it mirrors under `dir="rtl"`. It wrote `left` and `right`.
- `IconButton` no longer writes an empty `aria-label` when it has no `label`.
  It takes its name from `label`, `aria-label` or `aria-labelledby`, and in
  development it warns when it has none. The props stay optional in the type,
  so a wrapper that forwards an optional `label` and a spread record of
  attributes still compile. A button with no name is caught at run time by the
  warning, not by the type.
- `IconButton` and `Button` pass other attributes, such as `aria-expanded`,
  `aria-controls`, `id` and `data-*`, to the element they render. `Button`
  keeps a passed `aria-label`, `aria-busy`, `aria-disabled`, `role` or
  `tabindex` except while loading or disabled sets its own.
- `GlassDimLayer` could not dim an `img` or `video` beside it. At
  `z-index: -1` it painted under in-flow media in the same container, so it
  dimmed nothing. Pass the new `media` prop for that layout. The default keeps
  the 1.10 layering, so a container whose media is its background image keeps
  its text and icons over the layer.
- **Visible change:** secondary and accent text on toned glass keep 4.5:1 as
  Chrome paints it. The steps were chosen against the glass as one flat fill,
  but the rim glow and sheen make it up to 5% lighter, and away from the rim
  it can paint up to 3% darker. Over mid grey backdrops in the dark theme,
  secondary text painted at 4.25 to 4.48, and dark secondary text near the
  bottom of a tall surface over a white page at 4.46. The steps now also hold
  over the surface with that glow or that shade laid on, so secondary text
  over mid greys is often the full tone colour, and accent text keeps less of
  the accent near the middle and over white.
- `adaptiveTone` re-checks surfaces on screen 100ms after the page stops
  changing size, so in-flow glass is toned again when content loads or moves
  under it with nothing scrolling.
- A check of the built `dist` (`__tests__/package`, run in CI after
  `npm run package` with `REQUIRE_DIST=1`) fails on ES5 iteration and spread
  helpers, and imports `adaptiveTone` from `dist` to check that a surface is
  toned again after load, on scroll and when the page size settles. It guards
  the ES5 fix above against a future tooling change.
- CHANGELOG: the 1.10.0 entry on the removed `#glass-lens-refract` filter
  blamed it for a wobbly dark band inside glass edges in Chromium. Chrome 156
  draws 1.9.1 with clean edges in both themes. The band, and a strip where the
  blur drops out, appear only in Playwright's chrome-headless-shell 159. The
  entry now says so. Check glass rendering in a real Chrome
  (`channel: 'chrome'`), not the bundled shell.
- README: `List` is no longer listed as a `Glass` consumer (it is an opaque
  card since 1.10), and "Where GlassDimLayer goes" says what to put it in and
  why. The 1.10.0 entry for `Sheet` `inset` now gives the right default,
  `true`.

### Changed

- The `svelte` peer dependency is now `^5.32.0`. This corrects the declared
  range to what the library has needed since 1.3: `{@attach}` arrived in
  Svelte 5.29, and `fromAction` from `svelte/attachments` builds from 5.32.0.
  Svelte 5.0 to 5.31 never built it.
- Internal tooling upgrade. The dev dependencies move to their latest
  releases, including `@sveltejs/package` 3, Vitest 5 and
  `@testing-library/jest-dom` 8, and each is pinned to an exact version.
  TypeScript stays on 6.0.3, because `svelte-check` and `svelte-package` do
  not support TypeScript 7 yet.

## 1.10.0

### Added

- Adaptive text on glass, as on iOS 26. `Glass` flips its text between dark
  and light to suit the backdrop behind it, estimated from the colours under
  it, the glass fill and, where the browser paints `backdrop-filter`, the glass
  saturation. Over plain colours it aims for 4.5:1. Over a backdrop that runs
  from dark to light under one surface it can fall short: see "Adaptive text
  on glass" in the README for the limits. The surface gets
  `data-glass-tone="light|dark"` (with `data-glass-tone-secondary` and
  `data-glass-tone-accent`), and `glasslikeui.css` turns that into the new
  tokens `--glass-fg`, `--glass-fg-secondary` and `--glass-fg-accent`, which
  text on glass reads with the theme colour as the fallback. `Glass` accepts
  `tone` (`'auto'`, the default, `'light'`, `'dark'` or `'theme'`). A forced
  `light` or `dark` is in the rendered markup, so it holds before any script
  runs. The new `adaptiveTone` action, `refreshAdaptiveTone()` and the
  `GlassTone` type are exported. Authors mark images, video, canvas and inline
  SVG, or the sections holding them, with `data-glass-backdrop="light|dark"`,
  and turn the feature off for a page or part of one with
  `data-glass-adaptive="off"`. Backdrops it cannot see are listed under
  "Adaptive text on glass" in the README.
- `SegmentedControl`: holding the chosen segment turns the thumb into Liquid
  Glass, as on iOS 26 (WWDC25 284 and 323), with the `Slider` lens blur and
  rim. Dragging it slides the thumb across the segments and selects where it
  is released, firing `onchange` once. The decision lives in the new internal
  `segmentAtPoint`. The thumb does not grow under reduced motion and stays
  solid under reduced transparency.
- `ListRow` takes swipe actions on both edges at once, mirroring SwiftUI's
  `.swipeActions(edge:)`: `leadingSwipeActions` and `trailingSwipeActions`,
  with `leadingAllowsFullSwipe` and `trailingAllowsFullSwipe` (both on by
  default, as in SwiftUI) and `onLeadingFullSwipe` and `onTrailingFullSwipe`.
  The drag direction picks the edge, a right to left layout (`dir="rtl"` or
  CSS `direction: rtl`) swaps the sides, and a full swipe runs the edge's
  edge-most action unless a callback is given, then springs back closed unless
  the callback returns `true`. Only one row is open at a time. A tap on an open
  row closes it, and the click after a swipe never reaches the row.
- The `swipeActions` action takes `leading` and `trailing` edge options and a
  `direction`, writes `--swipe-reveal-leading`, `--swipe-reveal-trailing`,
  `data-swipe-open-edge` and `data-swipe-direction`, captures the pointer once
  it claims a drag, and exports `edgeForOffset`, `edgeMostAction`,
  `readDirection` and the `SwipeDirection` and `SwipeEdgeActions` types.
  `edgeSign` takes an optional direction and `SwipeGeometry` an optional
  `direction`.
- Tokens `--glass-list-background`, `--glass-list-separator`,
  `--glass-list-row-highlight`, `--glass-list-inset`, `--glass-list-radius` and
  `--glass-nav-edge-fade`. All are unset by default.

- `ProgressView`, mirroring SwiftUI's `ProgressView`: the iOS spinner, a
  linear bar and a ring, determinate or indeterminate, with an optional label,
  a current value label, three sizes and an optional glass platter. It is a
  `progressbar` with `aria-valuemin`, `aria-valuemax` and `aria-valuenow` when
  determinate and `aria-busy` when not. It is named "Loading" when given no label, and an
  indeterminate view's `currentValueLabel` is its `aria-describedby`. Its text
  falls back to `--glass-text-color-default` when the page sets no
  `--color-text`. It honours reduced motion and reduced
  transparency. The logic helpers (`progressAria`, `progressFraction`,
  `resolveProgressStyle` and friends) are exported too.
- `TabView` follows the WAI-ARIA tabs pattern. The bar is a `tablist` and
  each item a `tab` with `aria-selected`, and the content is a `tabpanel`
  labelled by the selected tab, which the tabs point at with `aria-controls`.
  Only the selected tab is in the Tab order (roving tabindex). Left and Right
  move to the previous and next tab and select it, wrapping at either end and
  swapping under `dir="rtl"`; Home and End go to the first and last tab.
- `TabView` accepts `label`, the accessible name of the tab list.
- `TabView` tabs accept `badge`: a count (hidden below 1, `99+` above 99), a
  short text, or `true` for a dot, in the notification red. The badge is part
  of the tab's accessible name; `badgeLabel` sets the words read.
- `TabView` tabs accept `role: 'search'`, which sets the tab apart at the
  trailing end of the bar in its own glass circle. It stays in the same tab
  list, last in the arrow key order.
- `TabView` accepts `bottomAccessory`, a snippet in its own glass capsule above
  the bar that moves inline when the bar minimises. It receives `placement`
  (`'expanded'` or `'inline'`).
- `TabView` accepts `minimizeBehavior` (`'never'`, the default,
  `'onScrollDown'` or `'onScrollUp'`). The bar minimises to the selected tab as
  the page, the tab content or any other scroll container scrolls (not text
  areas or content in a dialog or popover), and expands
  on the way back, on a click on the collapsed tab, on an arrow key, or when
  focus moves into it. Minimised, the labels leave the layout and the bar
  shrinks to its icons, centred, with the height change animated (not under
  reduced motion). The root carries `data-minimized`.
- `Badge` accepts `count` (with `max`, default 99) and `dot` for the compact
  count and dot forms, and a `notification` variant. With either form, `label`
  is the text read aloud.
- `Button` `size="xl"`, the iOS 26 extra large control size.
- `Button` `shape` (`'capsule' | 'circle' | 'roundedRect'`, default
  `'capsule'`), as SwiftUI's `buttonBorderShape`.
- `Button` `buttonRole` (`'cancel' | 'destructive' | 'confirm'`, with
  `'primary'` as an alias of `'confirm'`), as SwiftUI's `ButtonRole`.
  `destructive` swaps the accent for the danger colour within the variant;
  `confirm` sets the label in semibold.
- `Button` `loading` and `loadingLabel`: a spinner over the label,
  `aria-busy`, and activation blocked while focus is kept.
- `IconButton` `variant="glass"` and `variant="glassProminent"`, the iOS 26
  toolbar glass buttons.
- Contrast tests for every `Button` variant and `buttonRole="destructive"` under
  the default accent and a custom one (`#1e73be`), in both themes.
- `SegmentedControl`, a segmented picker with a glass track and a sliding
  thumb, mirroring the iOS 26 control. It is a WAI-ARIA radio group with a
  bindable `value`, arrow key selection that wraps and skips disabled
  segments, per segment `disabled`, icon-only segments and the shared focus
  ring. The thumb follows reduced motion and the track follows reduced
  transparency. The `Segment` type is exported with it.
- `Slider`, mirroring the iOS 26 slider: an accent fill and a knob that grows
  into clear glass while pressed or dragged. A native range input underneath
  provides the slider role, its `aria-value*`, the keys and pointer drag. It
  has a bindable `value`, `min`, `max`, `step`, `valueText`, `oninput` and
  `onchange`, and follows reduced motion, reduced transparency and forced
  colours.
- `Toggle` accepts `knob` (`'solid' | 'glass'`). With `'glass'` the knob
  widens into clear glass while pressed and can be dragged across the track,
  as on iOS 26.
- `Toggle` accepts `appearance` (`'glass' | 'classic'`, default `'glass'`).
  `'classic'` keeps the switch from before iOS 26, with its solid knob. The
  label carries `data-appearance`.
- `Toggle` follows `prefers-contrast: more` and `data-contrast="more"` with a
  darker off track, and forced colours with system colours.
- The `Toggle` label reads `--glass-fg` before `--color-text`, so it can follow
  the tone of glass behind it. With `--glass-fg` unset nothing changes.
- `Toolbar`, `ToolbarItemGroup` and `ToolbarSpacer`, a toolbar of grouped
  glass capsules mirroring iOS 26 toolbars. `Toolbar` is a WAI-ARIA toolbar
  with one tab stop and arrow key, Home and End movement between its controls,
  in either orientation and under right to left. `ToolbarSpacer` is flexible
  by default, or fixed.
- `Sheet` detents can be custom sizes next to the named ones: `{ fraction }`,
  a share of the viewport height (SwiftUI's `.fraction`), or `{ height }`, a
  height in CSS pixels (`.height`), capped at the viewport and kept in step
  with it on resize. The sheet sorts the detents smallest first and counts
  detents that come to the same size once (the first one given), again on
  every resize. `initialDetent` matches a custom detent by value, and
  `onDetentChange` reports the detent as you passed it. New types:
  `SheetDetent`, `SheetFractionDetent` and `SheetHeightDetent`.
- The `Sheet` grabber works from the keyboard. With more than one detent and
  dragging on, it is a vertical `slider` named "Sheet size", with the detent
  read out as its value ("Medium", "30%", "320 pixels"). Up and Right (and
  Page Up) grow the sheet one detent, Down and Left (and Page Down) shrink it,
  and Home and End go to the smallest and largest. Each change calls
  `onDetentChange`, and it moves without animation under reduced motion. The
  grabber draws the shared focus ring on its pill. `labels` translates what
  the grabber reads out (`size`, the detent names and `pixels(n)`); new type
  `SheetLabels`. A resize that reorders height detents keeps the sheet on the
  detent picked, and a new `initialDetent` object with the same value does
  not reset it. When `detents` stops offering the picked size, the sheet moves
  to the nearest one and calls `onDetentChange` with it.
- `Sheet` accepts `modal` (default `true`). `modal={false}` shows a
  non-modal sheet: a `dialog` without `aria-modal`, with no dimmed or blurred
  backdrop, and the page behind stays usable, scrollable and out of `inert`.
  Tab is not trapped, Escape closes it only while focus is inside it, and on
  close focus goes back to the opener only if it was still in the sheet. The
  close button and drag to dismiss still close it.
- `Sheet` accepts `inset` (default `true`; this entry first said `false`,
  corrected in 1.11.0 to match the code and the Changed entry
  below): below full height the sheet
  floats `--glass-sheet-inset` (8px) in from the sides and bottom of the
  screen with rounded lower corners (`--glass-sheet-inset-radius`, default
  `--glass-radius-xl`), as iOS 26 shows sheets. At a full height detent
  (`large` or taller) it grows to the edges and its background turns more
  opaque (alpha at least `--glass-sheet-full-height-alpha`, default 0.94).
- `Popover`, a glass panel anchored to its source that grows out of it. It is a
  non-modal `dialog` that moves focus inside, closes on Escape (returning
  focus to the source) or a press outside, and follows its source on scroll
  and resize. Under 600px wide it becomes a modal sheet inset from the screen
  edges, unless `compactAdaptation="popover"`. It uses the top layer where the
  browser supports the `popover` attribute.
- `MenuSection`, a titled group of menu items set off by a wider band, with
  `size` `'small' | 'medium' | 'large'` mirroring UIMenu's element sizes.
- `MenuSubmenu`, a menu item that opens a nested menu in place, with
  ArrowRight to open and ArrowLeft or Escape to close only the submenu.
- `MenuItem` accepts `checked` (a `menuitemcheckbox` with a checkmark) and
  `disabled` (dimmed, focusable, does nothing).
- `Menu` accepts `morph`, which grows the panel out of the trigger instead of
  the scale and fade. It only fades under reduced motion.
- `Alert`, a centred modal `alertdialog` mirroring the iOS 26 alert: title,
  message, an optional text field bound through `value`, and actions with
  `cancel` and `destructive` roles, a `preferred` default action and a
  `disabled` state. Two short actions sit in a row with cancel leading; more
  stack with cancel last. Focus starts on the field or the least destructive
  action, Tab stays inside, the page is inert, and focus returns to the opener.
  Escape runs the cancel action, or the only action of a one button alert.
- `ActionSheet`, a confirmation dialog with the same actions. Given an
  `anchor`, it grows out of that control on a regular width, as iOS 26 does;
  otherwise it rises from the bottom edge with Cancel in its own group. Anchored,
  Cancel is not drawn but stays for screen readers and the keyboard, shown
  beside the sheet while it has focus, away from the anchor, so the sheet's
  rows never move. The sheet keeps the side of its anchor it opened on. When
  no visible action is safe, focus starts on the sheet itself. Escape and a
  click outside cancel.
- `Alert` and `ActionSheet` show in the top layer where the browser supports
  the `popover` attribute, so one opened from a `Popover` is drawn above it.
- The `AlertAction` type.

### Changed

- **Visible change:** text on `Glass` and on everything built on it (the
  `TabView` bar, `ToolbarItemGroup` capsules, `GlassCard`, `GlassSection`,
  `List`) follows the backdrop instead of the theme. Over a backdrop that suits
  the theme it is black or white where it was `#1d1d1f` or `#f5f5f7`. Over one
  that does not, as a light theme bar over a black section, it flips. Plain
  `IconButton`s, `SymbolImage`s and `TabView` tabs read the tone of the glass
  they sit on. The selected `TabView` tab keeps as much of the accent as still
  holds 4.5:1 over the backdrop, and turns black or white where none does.
  Glass and filled `Button`s and `IconButton`s keep their theme label.
  Screenshot tests of glass chrome need updating. Pass `tone="theme"`, or put
  `data-glass-adaptive="off"` on `<html>`, to keep the theme colours.
- Text and glyphs on glass read `--glass-fg` before their theme colour: the
  `Sheet` title and close button, the `Alert` text and the `SegmentedControl`
  labels. Unset, nothing changes. Glass `Button` and `IconButton` labels read it
  too, but they reset it on themselves, so they keep the theme label. It lets them follow the tone of the backdrop behind the glass, as
  on iOS 26, once that token is set.
- **Behaviour change:** `SegmentedControl` sets `touch-action: pan-y`, so a
  sideways drag can move its thumb. A horizontal swipe that starts on the
  control no longer scrolls a carousel or other horizontal scroller around
  it. Vertical scrolling is unchanged.
- **Visible change:** `List` draws its rows on an opaque card, the iOS 26
  grouped background (`#1c1c1e` dark, `#ffffff` light), instead of Liquid
  Glass, which the HIG keeps out of the content layer. It no longer renders a
  `Glass` inside, so `.glass-content` is gone from lists. `insetGrouped` is
  inset 16px with 26px corners, `grouped` runs edge to edge with square
  corners, and `inset` is inset 16px with `--glass-radius-sm` corners.
- **Visible change:** `ListRow` is 44px tall (52px with a subtitle), with a
  17px title and a 13px subtitle, inset 16px. The separator starts at the text,
  after any leading icon, in the iOS separator colour. A pressed interactive
  row fills with the iOS cell highlight. Text aligns to the reading start. The
  title and the library subtitle colour hold 4.5:1 on the card and the
  highlight. A page `--color-text-secondary` may not hold it on the highlight.
- **Visible change:** swipe actions are separate capsules, inset from the row
  with 8px gaps, as in iOS 26, in place of a full height block flush with the
  edge. The edge-most capsule stretches on a full swipe. The capsule rules use
  `:where()`, so your own button styles win. Forced colours outline each
  capsule.
- **Visible change:** the deprecated single edge `swipeActions` now follows a
  right to left layout, so a `swipeEdge="leading"` strip sits on the right and
  opens with a drag to the left under `dir="rtl"`. Before, it ignored the
  direction.
- **Behaviour change:** a mouse swipe on a row with an `onclick` or `href` no
  longer also activates the row, and a tap on an open row closes it instead of
  activating it.
- **Visible change:** `NavigationBar` has no background, blur or bottom border
  of its own, as in iOS 26. A scroll edge effect (a blur and a
  `--glass-nav-bg` tint that fade out below the bar) shows only while content
  scrolls under it. The bar now watches the window scroll position for this.
  Pass `scrolled` for content that scrolls in its own container. With more
  contrast the effect is a 98% opaque bar with no blur and a `#8e8e93`
  divider. Its titles
  read `--glass-fg` first, then `--color-text`, then
  `--glass-text-color-default`.
- **Accessibility change:** swipe actions are no longer `aria-hidden`. They
  follow the row in the reading order, leading actions first, and focus on one
  opens its edge, so the keyboard and screen readers reach them with no swipe.

- **Layout change:** with a search tab, a `bottomAccessory` or a
  `minimizeBehavior` other than `'never'`, the `TabView` bar is placed by a new
  `.tab-dock` wrapper. Page CSS that repositions `.tab-bar-container` no longer
  applies then: position `.tab-dock` instead. Without those options nothing
  changes.
- The `TabView` panel takes its name from the selected tab's label text, so a
  badge on the tab is not part of the panel's name.
- **Visible change:** the default `TabView` bar floats over the page at the
  bottom of the viewport, and the tab content is padded so its end scrolls
  clear of the bar. With `position="top"` the bar floats at the top instead
  (see Fixed).
- **Keyboard change:** the `TabView` content panel takes `tabindex="0"`, so
  the keyboard can reach it, as the tabs pattern recommends. The panel sits
  before the bar in the markup, matching what is on screen and the iOS reading
  order (content, then the tab bar), so it is the first of the two Tab stops.
  The tabs other than the selected one leave the Tab order: use the arrow keys
  to move between them. The panel shows the shared focus ring, drawn inside
  its edge.
- Added `standards.md` and `Documentation/Architecture/`, which set out what
  belongs in the library, the API, accessibility and testing bar, the release
  flow, and the dependency rings of `src/lib`.
- An architecture test now fails on any import from an inner ring into an outer
  one, on a file or import that sits in no ring, on a test file or a file other
  than `.ts`, `.svelte` or `.css` inside `src/lib`, and on an empty scan. The
  package contents and behaviour are unchanged.
- Mutation testing now covers every TypeScript file in `src/lib` and runs every
  test that needs no Svelte compiler. A test checks those globs against the
  tree.
- **Visible change:** disabled `Button`s (without `href`) render at 50%
  opacity (see Fixed).
- **Visible change:** `Sheet` now defaults to `inset={true}`, as iOS 26 insets
  sheets below full height on Liquid Glass (WWDC25 323). The sheet floats 8px
  in from the sides and bottom with rounded lower corners, and meets the edges
  at a full height detent. Pass `inset={false}` to keep the edge to edge sheet.
  Screenshot tests and page CSS that positions `.sheet-container` against the
  backdrop need checking: the sheet now sits in a `.sheet-inset-frame`.
- **Visible change:** the `Sheet` header has no divider line under it, as on
  iOS 26.
- **Visible change:** the `Sheet` close button is a glass button, with the same
  layers and fills as a `glass` `IconButton`, in place of a flat grey circle.
  Its glyph uses `--color-text` (or `--glass-text-color-default`) and no longer
  reads `--color-text-secondary`.
- **Visible change:** the `Alert` title is bold (700, was 600), and the title
  and message lead from the inline start instead of the centre, as on iOS 26
  (WWDC25 356). The text field is a capsule, like the buttons. Button labels
  stay centred.
- **Visible change:** a pressed `glass` or `glassProminent` `Button` or
  `IconButton`, and the `Sheet` close button, grows by 4% and bounces back on
  release, as iOS 26 glass scales and bounces under a touch (WWDC25 323). It
  used to only darken. Not under reduced motion.
- **Visible change, both themes:** `Toggle` is now the iOS 26 switch by
  default: a 63 by 28 track (was 51 by 31), a 37 by 24 capsule knob (was a
  27px circle) that slides with `--transition-spring`, an off track in the
  iOS tertiary label grey of each theme, and the glass knob (`knob` now
  defaults to `'glass'`), which widens into a clear lens when pressed and can
  be dragged. The pressed lens is 58 by 38, as UIKit draws it. The switch
  takes 12px more width and 3px less height. The props and their types are
  unchanged apart from the new `appearance`. For the old size, colours, shape,
  shadow and slide, pass `appearance="classic"`. It is close to the old
  switch, not pixel for pixel: Firefox can round the knob place a subpixel
  differently, and it mirrors under right to left. Screenshot tests of a
  `Toggle` need updating.
- **Visible change under more contrast:** with `prefers-contrast: more` or
  `data-contrast="more"`, the off track of both appearances, classic included,
  darkens to hold 3:1 against the page and the knob.
- **Keyboard change:** a `Sheet` with more than one detent and dragging on has
  a new first Tab stop, the grabber, ahead of the close button. A sheet with
  one detent, `draggable={false}` or `showHandle={false}` is unchanged.
- **Visible change:** `Menu` takes the iOS 26 menu layout. Items inside a
  group no longer have a hairline between them, and `MenuSection`s are set
  apart by a thin line inset from the panel edges instead of an 8px band. The
  medium and small section rows lose their vertical lines too. Rows are 44px
  tall at 17px, inset 8px and rounded concentric with the panel, so the inset
  focus ring follows that rounding. The panel is at least 250px wide with the
  `--glass-radius-xl` corners. Section titles are 15px regular. An open
  `MenuSubmenu` is set in by its fill alone. No props changed.
- **Visible change:** an `ActionSheet` with no `anchor`, or on a compact width,
  is the iOS 26 one: a single glass panel up to 320px wide, centred on the
  page, with the title and message leading and each action, Cancel last, a
  48px capsule on the glass highlight, as in `Alert`. It scales in and fades
  instead of rising from the bottom, and only fades under reduced motion. The
  anchored sheet uses the same capsules and 16px padding, and its revealed
  Cancel is a glass capsule of its own. Cancel is set in the regular weight.
  The default `--glass-action-sheet-radius` is now 40px (was 28px), concentric
  with the capsules. The title is 17px and the message 15px. Every keyboard
  focus ring follows its capsule. No props changed. The sheet's
  `data-placement` changes from `bottom` to `centered`, so page CSS or tests
  that select `[data-placement='bottom']` stop matching.
- Text in `Menu` and `ActionSheet` reads `--glass-fg` (and
  `--glass-fg-secondary` for section titles, disabled items and the sheet
  message) first, so it follows the tone of the backdrop when that token is
  set, and falls back to the theme colours as before. Destructive text stays
  on the danger colour.

### Deprecated

- These lens parts are no longer used by the library and will be removed in
  the next major version. They are kept so pages that use them keep working.
  `LensFilters` stays, because it supplies the `.glass-squircle` clip path.
  - The `#glass-lens-refract` SVG filter in `LensFilters`.
  - The `has-lensing` class on `Glass`, which no rule styles any more.
  - `displacementScale` in `INTENSITY_CONFIG`.
  - The `--glass-displacement-scale` token, which nothing reads.
  - The `--glass-shadow-inner` token.
- `ListRow`'s `swipeActions`, `swipeEdge`, `allowsFullSwipe` and
  `onFullSwipe`. Use `leadingSwipeActions` or `trailingSwipeActions`. They keep
  working: the snippet fills its edge when that edge has no snippet of its own,
  and its full swipe stays off by default.
- `NavigationBar`'s `transparent`. The bar is transparent at rest by default
  now, so the prop changes nothing but the `transparent` class.

### Fixed

- `List` `grouped` and `insetGrouped` no longer look the same, and an `inset`
  list no longer widens the page past the viewport (it kept `width: 100%`
  under its margins).
- A swipe action strip no longer shows through its row at rest. Only the part
  the row has uncovered is drawn.
- A mouse drag on a swipeable row no longer selects the row's text.
- A swipeable row in a `List` card no longer paints the page's `--color-bg`
  over the card. It slides on the card colour.
- `Toggle` mirrors under `dir="rtl"`: the knob starts at the right and turns
  the switch on when it slides, or is dragged, to the left. It used to stay
  left to right.
- A pressed `Toggle` glass knob stays centred on the knob. Before, the lens
  scale also stretched the knob's offset, so on a switch that was on the lens
  sat 8px past the knob, beyond the end of the track, and a dragged lens drifted
  ahead of the pointer.
- **Visible change:** the backdrop layer of `Glass` (and everything built on
  it: `GlassCard`, `GlassSection`, `TabView`, `Toolbar` and the rest) no
  longer carries `filter: url(#glass-lens-refract)`, a fractal noise
  displacement. (Corrected in 1.11.0: this entry said the filter
  drew a wobbly dark band inside the right and bottom edges in Chromium.
  Chrome 156 draws 1.9.1 with clean edges. The band appears only in
  Playwright's bundled chrome-headless-shell 159, which also drops the blur
  in a strip along one edge of 1.10.0 glass.)
  The filter is no longer applied. The rim is now a thin
  `--glass-highlight` line and a soft white glow inside every edge, the same
  on all four sides. It replaces the top highlight and bottom inner shadow,
  so `--glass-shadow-inner` is no longer used by the library. The
  `#glass-lens-refract` filter and the `has-lensing` class are kept for pages
  that use them.
- **Visible change:** in Chromium, glass now blurs the page behind it, and its
  fill is as opaque as declared. The sheen on the rim used
  `mix-blend-mode: overlay` inside the isolated surface, so Chromium made the
  surface its own backdrop root. The backdrop blur then saw only the
  surface's own fill: a hard edge under the glass stayed sharp, and the fill
  was painted twice, about 1.7 times as opaque (dark glass over white
  measured 140 against the declared 186). The sheen now blends normally, at
  a lower strength (white 5%, black 3%). Glass reads lighter in Chromium,
  as declared. Light glass under more contrast also shifts a little: it now
  reads 250 to 252 where it read 255.
- **Visible change:** a `.glass-squircle` glass surface keeps its blur in
  every engine. Its rim and backdrop layers now take the surface's
  `corner-shape`, so the rim follows the superellipse instead of a circular
  arc inside it, which left a dark patch at each corner. Where `corner-shape`
  is missing (Firefox), `squircle.css` no longer clips a glass surface: a
  clip-path made the surface the backdrop root of its own blur, so the blur
  saw only the fill. Such a surface keeps its rounded corners there. Other
  `.glass-squircle` elements are clipped as before.
- Under reduced transparency the glass rim drops its soft inner glow and keeps
  the thin `--glass-highlight` line.
- A `glass` `Button` on a page that sets no `--color-text` now labels itself
  with `--glass-text-color-default` (`#f5f5f7` dark, `#1d1d1f` light) instead
  of the inherited page colour, which could be black on the dark glass. Pages
  that set `--color-text` see no change.
- A disabled `Button` rendered as a `<button>` is now dimmed to 50% opacity
  and ignores the pointer, as a disabled `Button` link and a disabled
  `IconButton` already were. It used to look exactly like an enabled one.
- The default `TabView` bar is fixed to the bottom of the viewport,
  centred, and stays there as the page scrolls. Glass's own
  `position: relative` outranked the bar's `position: fixed`, so the bar sat
  in the page flow and scrolled away. `Glass` and `lens.css` now set
  `position: relative` inside `:where()`, so any class passed to `Glass`, by a
  component or by your own CSS, can set its position.
- The fixed `TabView` bar no longer covers the end of the tab content. The
  content is padded by the bar's measured height, its gap and the safe area
  inset, and the bar keeps clear of the safe area too. The dock (a search tab,
  a bottom accessory or a minimising bar) is unchanged.
- `TabView`'s `position="top"` places the fixed bar at the top of the
  viewport, below the top safe area, and pads the content at the top. It had
  no effect on the fixed bar.
- `Sheet` leaves an Escape that something inside it already handled (its
  `defaultPrevented` is set), such as a menu or a popover closing, and marks
  the Escape it handles itself. Before, Escape in a menu inside a sheet closed
  the sheet too.
- Two modal surfaces open at once (a `Sheet` and an `Alert`, say) no longer
  leave the page usable behind the second when the first closes first. Each
  element made inert is now counted per surface and freed by the last one.
- The `GlassSection` title and `Text` with `gradient` were invisible in both
  themes. They clip a background to the text and make the fill transparent,
  but the background read `--glass-text-gradient`, which no stylesheet
  defined. The token is now defined (`#ffffff` to `#c7c7cc` dark, `#1d1d1f` to
  `#48484a` light, each stop at 4.5:1 or more on the theme's page colours).
  Without the token the text falls back to its own colour, and under forced
  colours it is painted plainly.

## 1.9.1

### Fixed

- A full width `Button` with an `href` now fits its container. The link was
  its horizontal padding wider than the container (408px in a 360px one at
  `size="md"`), because an `<a>` sizes its width without its padding where a
  `<button>` does not. `Button` is now `box-sizing: border-box` either way. A
  flush full width link in a clipping container also gets its whole focus ring
  back: its right side had been cut off with the overflow.
- The leading `Sheet` close button now sits 4px in from the header padding,
  the mirror of the trailing one. It was flush with the padding, so the two
  placements were not mirror images. The trailing button has not moved.
- The `Sheet` title, and the close button glyph when
  `--color-text-secondary` is unset, no longer render in the page's text colour
  (black by default) on a dark sheet when the page sets no `--color-text`. They
  fall back to the new `--glass-text-color-default`, `#f5f5f7` in the dark theme
  and `#1d1d1f` in the light one: 16.6:1 and 14.1:1 on the sheet.

### Changed

- **Visible change:** the leading `Sheet` close button moved 4px toward the
  title (see Fixed).
- **Visible change:** with no `--color-text` on the page, the `Sheet` title and
  close button follow the theme instead of the page's inherited text colour.
- `Sheet` keeps its close, key and initial detent decisions in an internal
  TypeScript module, so mutation testing covers them. Behaviour is unchanged.

## 1.9.0

### Added

- `Sheet` accepts `closePlacement` (`'leading' | 'trailing'`, default
  `'leading'`), the side of the header the close button sits on. The sides are
  logical, so under `dir="rtl"` leading is the right. The header carries
  `data-close-placement` with the value in use.

### Changed

- **Visible change:** the `Sheet` close button (X) now sits at the leading
  side of the header (the left in LTR), matching iOS 26 sheets. It was at the
  trailing side. The button moves in the DOM too, so it comes before the title
  and is the first stop in the header's Tab order. The title stays centred.
  Pass `closePlacement="trailing"` to keep the old placement.

## 1.8.0

### Added

- A shared keyboard focus ring on `Button`, `IconButton`, `TabView` items,
  `ListRow`, `NavigationLink`, the `Menu` trigger, `MenuItem` and `Toggle`.
  Restyle it with `--glass-focus-ring-color`, `--glass-focus-ring-width` and
  `--glass-focus-ring-offset`. The ring has two tones, so that one of them holds
  3:1 against any backdrop: an outline (`--glass-focus-ring-color-default`,
  `#9ecbff` dark, `#00408a` light) and a halo inside it
  (`--glass-focus-ring-halo-color`, black dark, white light). The outline rules
  have zero specificity, so your own focus styles win.
- `--color-accent-text`, `--color-accent-text-hover` and `--color-danger-text`,
  optional colours for text in the accent or danger colour, and the knobs
  behind their defaults: `--glass-accent-text-strength`,
  `--glass-accent-text-strength-hover`, `--glass-danger-text-strength` and
  `--glass-text-toward`. Unset by default: each part works them out from its own
  `--color-accent` or `--color-danger`.
- `.glass-accent-scope`, a class for a wrapper that sets `--color-accent` or
  `--color-danger` from a stylesheet, so their hover, press and wash shades
  follow it.
- `--glass-track-checked`, the checked `Toggle` track. Defaults to
  `--color-accent`.
- `--color-on-accent` and `--color-on-danger`, the labels on accent and danger
  fills. Both default to white.
- `--glass-sheet-max-width`, the `Sheet` width cap from 769px. Defaults to
  `900px`.
- `--glass-button-fill`, `--glass-button-fill-hover` and
  `--glass-button-fill-active`, the plain `glass` `Button` fills. Reduced
  transparency does not read them.
- `data-reduced-transparency="true"` works on any element around the parts, not
  only on `:root`.

### Changed

- **Visible change:** `glassProminent` now has a `--color-on-accent` label
  (white by default) on a deeper accent fill. The fill is `--color-accent`
  shaded with 20% black at 84% opacity, shaded a little further on hover and
  when pressed. It replaces an accent label on a 30% accent wash, which was as
  low as 1:1 over some backgrounds. The default label now holds at least 4.5:1
  over any backdrop, in both themes.
- **Visible change, both themes:** the active `NavigationLink` has an accent
  fill (`--color-accent`, then `--color-accent-hover` on hover and
  `--color-accent-active` when pressed) with a `--color-on-accent` label. It was
  white text with no fill, 1.00:1 on a light page. It now holds 4.5:1 (WCAG 2.2
  AA) on any page.
- **Visible change, both themes:** text in the accent or danger colour now holds
  4.5:1 (WCAG 2.2 AA) on the surfaces of its theme: outlined, plain and tinted
  `Button` labels, accent `Badge`, the active `TabView` label, `Text` with
  `color="accent"` or `"danger"`, and a destructive `MenuItem`. In the dark theme
  the colour is the accent mixed 33% with white (26% on hover), in the light
  theme 72% with black (62% on hover); the danger text is 30% with white, 78%
  with black. The default blue `#0071e3` was 2.2:1 on a dark grey and 3.6:1 on
  white.
- **Visible change:** hover is now darker, not lighter, for a filled `Button`,
  a filled `IconButton` and a destructive `Button`, because a white label on a
  lighter shade fell to 3.7:1. `--color-accent-hover` and `--color-danger-hover`
  are the colour mixed 92% with black, where they were 85% with white. Your own
  `:root` values still apply.
- **Visible change:** the default `--color-danger` is `#d23c3c`, was `#ef4444`,
  the lightest red a white label holds 4.5:1 on (it was 3.76:1).
- **Visible change, both themes:** the plain `glass` `Button` fill changed so
  its label holds 4.5:1 (WCAG 2.2 AA) over any backdrop. In the dark theme it is
  now smoked glass, `rgba(62, 62, 64, 0.75)`, deepening on hover
  (`50, 50, 52`) and press (`38, 38, 40`). It replaces a white wash that was
  1:1 over white. In the light theme the white fill is 0.55 opaque, 0.65 on
  hover and 0.75 when pressed, up from 0.3, 0.405 and 0.24, which was as low as
  1.55:1 over black. `--btn-glass-opacity` no longer sets this fill.
- The `Toggle` focus ring now uses the shared ring colour instead of
  `--color-accent`.
- The `Sheet` close button ring follows the shared width and offset, and
  `--glass-focus-ring-color`, set on any ancestor, replaces its outer tone.
  `--sheet-focus-ring-outer` and its defaults are unchanged.

### Fixed

- `Sheet` content can be scrolled to its end at every detent. The part of the
  sheet below the screen is no longer part of the scroll area.
- Reduced transparency now reaches `Glass` and glass `Button`s: no blur, no
  lens filter and solid default and tinted surfaces. The values they set inline
  used to beat the `:root` tokens. Backgrounds of your own are left as set.
  `--glass-opacity` is now 1 under reduced transparency, was 0.95.
- In the light theme, the `prefers-reduced-transparency` media query now makes
  surfaces opaque. The light theme block used to outrank it.
- In the light theme, the `prefers-contrast: more` media query now raises the
  surface opacity too. It was outranked the same way.
- The focus ring of a part flush against the edge of a clipping container is
  drawn inside it instead of being cut off.
- A page's own global `:focus-visible` rule no longer pushes the `ListRow` and
  `MenuItem` rings out where their containers cut them off.
- With only the `prefers-reduced-transparency` media query, plain `:root` values of
  `--glass-sheet-bg` or `--glass-nav-bg` set after the library stylesheet no
  longer keep sheets and bars see-through.
- Under reduced transparency, glass `Button`s paint their solid fill on the
  button, and glass `Button`s and untinted `Glass` drop their `::before` layer,
  so contrast checkers can read their backgrounds.
- `trapTab` reads each element's style once per key press instead of walking
  the same ancestors again for every element, and checking twice.
- Starting a drag reads computed styles only for elements that have something
  to scroll.
- A wrapper that sets `--color-accent` or `--color-danger` inline now gets hover,
  press and wash shades from its own colour, not the root's. A wrapper that sets
  them from a stylesheet needs the `glass-accent-scope` class. Solid
  `glassProminent` under reduced transparency follows the wrapper either way.
- `NavigationBar` is near opaque under reduced transparency instead of
  translucent and unblurred.
- `MenuItem` no longer has a transparent focus outline.
- `ListRow` focus rings are no longer clipped by the list surface.
- `withGlassTransition` and `GlassMorph` no longer animate under reduced motion.
  The helper then returns `{ supported: false }`.
- The `ScrollView` refresh spinner stops for `data-reduced-motion="true"`, not
  only for the media query.
- A `Button` with `href` and `disabled` is no longer a live link. It has no
  `href`, cannot be focused, does not call `onclick` and is marked
  `aria-disabled="true"`.

## 1.7.0

### Added

- `Sheet` accepts `interactiveDismissDisabled` (default `false`), mirroring
  SwiftUI. Dragging down to dismiss is on by default, and this turns it off.
  The close button, Escape and the backdrop still close the sheet.
- `dragSnap` accepts `onDismiss` and `canStart`. With `onDismiss`, dragging
  below the smallest detent follows the finger one to one, and a release that
  has pulled past `SHEET_DISMISS_FRACTION` of that detent, or flicks down
  faster than the velocity threshold, sends the surface down and out and calls
  it. Without `onDismiss` nothing changes. `canStart` decides whether a press
  may begin a drag. New exports: `shouldDismiss`, `resolveDragFraction`,
  `isDragStartAllowed`, `sheetYForFraction`, `SHEET_DISMISS_FRACTION`,
  `SHEET_TRANSITION` and `DRAG_BLOCKER_SELECTOR`.
- `startSheetExit` slides a sheet down and out and reports completion on the
  `transitionend` for `transform`, with a bounded fallback timer, or at once
  under reduced motion. With it come `prefersReducedMotion`,
  `browserMotionEnvironment`, `MotionEnvironment`, `SHEET_CLOSED_Y`,
  `SHEET_EXIT_FALLBACK_MS` and `REDUCED_MOTION_QUERY`.
- `Sheet` exposes `data-sheet-state` (`open` or `closing`) on the container and
  backdrop, and is a modal `dialog` with `aria-labelledby` pointing at the
  title, or an `aria-label` when there is no title.
- `swipeActions` accepts `stateElement`. It also writes `--swipe-reveal`, the
  unsigned distance travelled, and sets `data-swipe-dragging` during a drag.
  `revealedWidth` is exported alongside.
- `GLASS_LONE_LABEL_ELEMENTS`, the list of elements that make a `rect` Glass
  centre its single child.
- `inertSiblings` makes the siblings of a modal surface, and of each of its
  ancestors up to `body`, inert, and returns a function that removes exactly
  the `inert` attributes it added. `trapTab` keeps Tab and Shift+Tab inside a
  modal container. With it come `nextFocusTarget`, `isTabbable`,
  `FOCUSABLE_SELECTOR` and `TabDirection`.
- `--glass-backdrop-blur`, the blur behind the `Sheet` backdrop. It defaults
  to `4px` and is `0px` under reduced transparency.
- `--sheet-focus-ring-inner` and `--sheet-focus-ring-outer`, optional tokens
  for the `Sheet` close button focus ring, with defaults for the dark and the
  light theme. Override them to rebrand the ring, and keep at least 3:1
  against your sheet.

### Changed

- Relicensed from the GNU General Public License v3.0 or later
  (`GPL-3.0-or-later`) to the Mozilla Public License 2.0 (`MPL-2.0`).
  `LICENSE`, `package.json`, `package-lock.json`, and `README.md` updated
  accordingly. Copies obtained under previous GPL releases remain
  GPL-licensed.
- `Sheet`'s back control is now an icon-only X close button at the trailing
  side of the header, with the title centred. It keeps the `sheet-close-btn`
  class, `aria-label="Close"`, and its condition (a `title` is set).
- Closing a `Sheet` always animates. The sheet and backdrop stay mounted while
  they slide and fade out, then unmount. `isOpen` still turns false and
  `onClose` still fires when the close starts, and the page scroll lock is
  released when the exit completes. Reopening during the exit cancels it.
- A `Sheet` can be dragged down by its body as well as its handle and header.
  The drag starts once a press in the content pulls down with the content
  scrolled to the top, so taps, scrolling and controls there keep working.
  `.sheet-content` gets `touch-action: pan-x pan-y`, and `pan-x pan-down` while
  it is at the top where `pan-down` is supported. Where `touch-action: pan-down`
  is unsupported (Safari on iOS), a touch pull on content that scrolls is a
  scroll, so touch users dismiss from the handle or header.
- `dragSnap` writes `transition: none` for every animated move under reduced
  motion, instead of relying on the transition token alone.
- The `Sheet` header is a drag region as well as the handle. A sheet with a
  single detent can now be dragged to dismiss.
- A swiped `ListRow` never travels further than the row is wide. The previous
  rubber band could carry it past the row edge.
- `ListRow` writes `--swipe-x`, `--swipe-reveal` and `data-swipe-state` onto
  its `.swipe-row` wrapper as well as the `.swipe-content` it always used.

### Fixed

- Labels in `Glass` are centred. `capsule` and `circle` centre their content on
  both axes, and a `rect` does the same when it holds a single text-level
  child. WebKit resolved `.glass-content`'s `height: 100%` against the
  aspect-ratio box without removing the padding, so a circle label sat one
  padding-width below centre, and rect and capsule content was never centred.
  Panels and cards with block children keep their layout.
- Dragging a swiped row far past its action width no longer opens a gap. The
  strip grows to fill the space the row uncovers, and its edge-most action
  keeps its label centred.
- `dragSnap` and `Sheet` ignored reduced motion. The drag action wrote a
  hardcoded `0.4s` transition inline, and the sheet and backdrop hardcoded
  theirs. They now use `--transition-spring`, which is zero under
  `prefers-reduced-motion` and `data-reduced-motion`.
- A `Sheet` with `showHandle={false}` never appeared, because the action that
  moves it into place hung off the handle.
- A `Sheet` is a modal dialog, but the page behind it stayed reachable. While
  the sheet is open or sliding out, the siblings of the sheet and of each of
  its ancestors up to `body` are now `inert`. Ancestors are never made inert,
  so a sheet mounted inside page content stays interactive. Elements the host
  had already made inert are left alone, and only the attributes the sheet
  added are removed when it closes or unmounts. Tab and Shift+Tab also wrap
  inside the sheet, and focus still returns to the opener on close.
- `Sheet` ignored `prefers-reduced-transparency`. It blurred with
  `--glass-blur-nav`, which was never cleared, the backdrop hardcoded
  `blur(4px)`, and `--glass-sheet-bg` stayed translucent. Under the media query
  and under `data-reduced-transparency="true"`, `--glass-blur-nav` is `0px`,
  the backdrop blur is `0px`, and `--glass-sheet-bg` is `rgba(28, 28, 30, 0.98)`
  in the dark theme and `rgba(255, 255, 255, 0.98)` in the light theme. `Menu`
  shares those two tokens and goes opaque with them.
- The `Sheet` close button focus ring failed WCAG 1.4.11. The plain accent
  ring (`#0071e3`) is 2.61:1 against the dark sheet over a white page. The ring
  is now two tones, an outline in `--sheet-focus-ring-outer` and a ring against
  the button in `--sheet-focus-ring-inner`, each at least 3:1 against the dark
  and light sheet over white, black and dark pages. Dark theme: inner `#ffffff`
  is 12.24:1 or better, outer `#3b8eea` is 3.64:1 or better, and the two are
  3.36:1 against each other. Light theme: inner `#000000` is 15.97:1 or better,
  outer `#0071e3` is 3.57:1 or better, and the two are 4.47:1.

## 1.6.1

### Fixed

- Glass `Button` labels render at full contrast. The frost and rim layers were
  positioned at `z-index` 0 and 1, so they painted over a bare-text label and
  washed it out; element children were already lifted, which hid the bug for
  icon buttons. Both layers now sit at `z-index: -1` inside the button's
  isolated stacking context, behind any content.
- `ListRow` keeps its inset. `HStack`'s scoped `padding` reset outranked the
  row's `.row-content` padding, so rows rendered flush to the edge. The inset
  is now scoped under `.list-row` and wins on specificity rather than
  stylesheet order.

## 1.6.0

### Added

- `Button` accepts `glass` and `glassProminent` variants, mirroring iOS 26's
  `GlassButtonStyle` and `GlassProminentButtonStyle`. Blur, saturation and
  opacity resolve from the shared intensity tokens rather than being copied
  into the stylesheet, so button glass cannot drift from surface glass.
- `Glass` accepts `shape`: `rect` (default), `capsule`, or `circle`, mirroring
  SwiftUI's `glassEffect(_:in:)`. A shape overrides `cornerRadius` entirely;
  `circle` also pins a 1:1 box, since a 50% radius alone renders an ellipse.
- `Label`, an icon and title pair with the four SwiftUI label styles
  (`automatic`, `titleAndIcon`, `iconOnly`, `titleOnly`). `iconOnly` hides the
  title visually rather than removing it, so the control keeps its accessible
  name.
- `Toggle`, an iOS-style switch built on a native checkbox with
  `role="switch"`, so the platform supplies focus handling and Space
  activation.
- `ListRow` accepts a `swipeActions` snippet alongside `swipeEdge`,
  `allowsFullSwipe` and `onFullSwipe`, mirroring SwiftUI's
  `.swipeActions(edge:allowsFullSwipe:)`. Releasing is velocity-aware, and a
  flick back cancels a pending full swipe.
- `ScrollView` accepts `onRefresh` and `refreshThreshold`, mirroring SwiftUI's
  `.refreshable`. The indicator stays up until the returned promise settles,
  rejections included, so a failed refresh cannot strand the spinner.
- Two new actions for use in your own markup: `swipeActions` and
  `refreshable`. They drive `--swipe-x` / `--refresh-pull` and
  `data-swipe-state` / `data-refresh-phase`; style off those.

### Fixed

- The Components table in `README.md` listed `Button` and `IconButton` in one
  row, implying `IconButton` accepts variants it does not. They are now listed
  separately.

## 1.5.0

### Added

- 31 new symbols, closing the most common gaps against SF Symbol names:
  `person.2`, `person.crop.circle`, `bell`, `paperplane`, `bookmark`, `tag`,
  `paperclip`, `flag`, `square.and.arrow.up`, `arrow.down.circle`, `mappin`,
  `map`, `globe`, `briefcase`, `calendar`, `list.bullet`, `chart.bar`,
  `wifi`, `bolt`, `gift`, `cart`, `terminal`, `questionmark.circle`,
  `camera`, `photo`, `mic`, `video`, `play`, `pause`, `music.note`, and
  `headphones`. Unknown names still fall back to `star` with a dev warning.

## 1.4.0

### Added

- `Button` and `IconButton` accept a native `type` prop
  (`'button' | 'submit' | 'reset'`). Unset keeps the browser default (a button
  inside a form submits it), so existing usage is unchanged; set
  `type="button"` for form buttons that must not submit, or `type="submit"`
  to be explicit.
- `IconButton` accepts `disabled`.
- `Button` links accept `target` and `rel`; `target="_blank"` defaults to
  `rel="noopener noreferrer"` unless `rel` is given.

### Fixed

- Internal control buttons (tab items in `TabView`, interactive `ListRow`,
  the `Sheet` close button) are now explicitly `type="button"`, so they no
  longer submit a surrounding form.

## 1.3.0

### Changed

- Relicensed from MIT to the GNU General Public License v3.0 or later
  (`GPL-3.0-or-later`). The project is now copyleft: distributing the
  components or any derivative work requires releasing the corresponding
  source under a GPL-compatible license. `LICENSE`, `package.json`, and
  `README.md` updated accordingly. Copies obtained under previous MIT
  releases remain MIT-licensed.

## 1.2.1

### Changed

- Internal modernization to current Svelte 5 idioms; no API or visual
  changes. `Glass`, `ScrollView`, and `Sheet` consume their device-motion,
  scroll-edge, and drag actions via `{@attach fromAction(...)}` instead of
  `use:`. `Menu` closes on outside click through `<svelte:document>` rather
  than a manual effect, and derives its panel `id` from `$props.id()` for
  stable SSR/hydration ids (replacing a module counter that could mismatch).
  `Sheet` derives its active detent index with a writable `$derived`, and
  `TabView`'s tab loop is now keyed by `id`.

## 1.2.0

### Added

- `Menu` and `MenuItem` components: an iOS-context-menu-style dropdown.
  `Menu` renders a trigger button plus a frosted-glass popover panel with
  `role="menu"`. It opens on click and closes on outside click, `Escape`
  (restoring focus to the trigger), or item selection. Arrow keys, `Home`,
  and `End` move roving focus across items. The panel scales and fades in
  (~180ms); under `prefers-reduced-motion: reduce` it fades only. An
  `align` prop (`'start'` or `'end'`) anchors the panel to the left or
  right edge of the trigger. `MenuItem` renders a row with an optional
  leading SF Symbol icon, supports `href` (anchor) or `onclick` (button),
  and a `destructive` style.
- Icons: `cloud.sun` and `waveform`.

## 1.1.0

### Added

- `TabView` now renders a sliding indicator pill that animates between
  the active tab's position and width using a spring transition. The
  active tab's icon and label scale up via `transform: scale(...)` for a
  tactile selected feel. Indicator measurement uses `offsetLeft` /
  `offsetWidth` (layout box, not visual transform box) so it stays in
  sync with the buttons through resize and font-load events. A
  `ResizeObserver` re-measures on container resize. Reduced-motion is
  honored automatically because the transitions reference
  `--transition-spring` / `--transition-fast`, both zeroed under
  `prefers-reduced-motion: reduce` and `data-reduced-motion='true'`.

## 1.0.0

Major rewrite. Breaking changes across component names, props, and CSS
tokens. See [UPGRADING.md](./UPGRADING.md) for a full migration guide.

### Breaking

- Renamed `LiquidGlass` component to `Glass`.
- Renamed stylesheet export `glasslikeui/liquidglass.css` to
  `glasslikeui/glasslikeui.css`.
- Replaced `material` prop (6 tiers) with two-axis `variant` +
  `intensity` API. `chrome` material removed.
- Removed `variant="glass"` from `Button`, `IconButton`, `Badge`.
- `TabView` no longer accepts `material`.
- `Sheet` `size` prop replaced by `detents` + `initialDetent`.
- CSS custom property renames: `--glass-bg` -> `--glass-surface-bg`,
  `--glass-bg-opacity` -> `--glass-opacity`, `--glass-nav-blur` ->
  `--glass-blur-nav`. `--glass-bg-thin`, `--glass-bg-thick`,
  `--glass-chrome-border`, `--glass-chrome-outer` removed.
- Root `LensFilters` component must now be mounted once at app root.

### Added

- `LensFilters` component with SVG filter defs for edge refraction and
  squircle clip path.
- `GlassDimLayer` companion for `variant="clear"`.
- `GlassEffectContainer` for merged-chrome layout of glass siblings.
- `GlassMorph` + `withGlassTransition` utility for View Transitions
  API matched-geometry morphs across routes.
- `Sheet` is drag-resizable between detents with velocity-based snap
  and rubber-banding.
- `NavigationBar` `largeTitle` mode with `IntersectionObserver`-driven
  collapse on scroll.
- `ScrollView` `edgeEffect` prop (`soft` / `hard` / `none`) and
  `edges` selector.
- `Text` now scales with `--dynamic-type-scale`.
- Cross-platform system font stack exposed as `--font-system` and
  `--font-system-mono`.
- Native `prefers-reduced-transparency`, `prefers-contrast`, and
  `prefers-reduced-motion` handling, plus data-attribute fallbacks
  (`data-reduced-transparency`, `data-contrast`, `data-reduced-motion`)
  for browsers without native media query support.
- `syncAccessibilityPreferences` action to bridge `matchMedia` into
  those data-attributes.
- `scrollEdge` Svelte action.
- `dragSnap` Svelte action (internal engine behind `Sheet`).
- `deviceMotion` Svelte action with `requestMotionPermission` helper
  for iOS user-gesture permission flow.
- Opaque fallback via `@supports not (backdrop-filter: blur(1px))`.

### Fixed

- Sheet no longer hardcodes its backdrop blur; uses design tokens.
- Hairline borders use direct `0.5px` width instead of DPR math.
- Svelte 5 reactivity warnings in `Sheet` ironed out.
- Legacy test import paths resolved; suite actually runs for the first
  time since the `src/lib` restructure.

## 0.2.2

- Previous version. See git history.
