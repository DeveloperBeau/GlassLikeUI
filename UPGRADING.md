# Upgrading to the next release

No exports or props were removed or renamed. Check these:

- `Glass` renders an empty `<span class="glass-rim" aria-hidden="true">`
  before its `.glass-content`, and its surface carries a new `has-rim` class.
  The lens rim and sheen are drawn there, not on the surface's `::after`,
  which `Glass` no longer draws. A page rule that restyled
  `.glass-surface::after` on a `Glass` should style `.glass-rim` instead, and
  a selector such as `.glass-surface > :first-child` now finds the rim.
  Markup of your own that uses `lens.css` without a rim element is drawn as
  before, rim on `::after` and content at `z-index: 2`.
- `.glass-content` in a `Glass` has no `z-index` now; it is
  `isolation: isolate`, so a `z-index` or blend mode inside still stays in
  the card. A card lets go of its isolation only while a `Menu` or anchored
  `Popover` floats in place inside it, and only when nothing in it needs the
  isolation (see the README `Menu` section for the full list). Anything the
  check cannot read keeps the isolation, and the panel goes in the top
  layer, as in 1.15.0. While the panel is open, the card is watched, and the
  panel moves to the top layer if a change needs the isolation back.
- A page that loads a style sheet from another origin without CORS, such as
  a font service's CSS, keeps every menu in a `Glass` card in the top layer,
  as its rules cannot be read. Add `crossorigin` to its `<link>` (the server
  must send CORS headers) to let menus float in place.
- `Button`, `Slider` and the `DisclosureGroup` header are now
  `isolation: isolate`, which keeps their parts' `z-index` inside them. They
  paint and hit-test the same. A page rule that relied on a part of one of
  them stacking against something outside it should give that part's
  control its own `z-index` instead.
- A `Menu` or anchored `Popover` inside a `Glass` whose content needs
  nothing of the card's isolation now has `data-layer="page"` and is not
  `:popover-open`. A test that expected the top layer there should expect
  the page layer. It may change to `top` while open.

# Upgrading to v1.15

No exports, props or classes were removed or renamed. Check these:

- On toned glass, hover and press read the new `--glass-tone-hover-bg`,
  `--glass-tone-press-bg`, `--glass-tone-hover-subtle` and
  `--glass-tone-press-subtle`, which keep the label at 4.5:1, before the
  theme's `--glass-hover-bg`, `--glass-active-bg`, `--glass-hover-subtle` and
  `--glass-active-subtle`. A page that set the theme tokens to restyle hover
  on toned glass should set the tone tokens as well, or set them under
  `[data-glass-tone='light']` and `[data-glass-tone='dark']` so the label
  keeps its contrast. Off toned glass nothing changes.
- A held `SegmentedControl` segment no longer sets `opacity: 0.6`. A test or
  style that relied on that opacity should read its background instead.
- The `Alert` button's press shrink moved from `transform: scale(0.97)` to
  `scale`, and the `ActionSheet`, `Menu`, `Picker`, `Stepper`,
  `SegmentedControl` and plain `IconButton` controls now shrink the same way
  while held. A page rule that sets `transform` on these controls is no
  longer overridden while pressed, and a rule that sets `scale` on them
  while pressed now competes with the library's. The `Picker` shrinks from
  its `.picker-control` wrapper, so the select and its chevrons move
  together.
- The `ActionSheet` and `Alert` buttons, `MenuItem`, the `MenuSubmenu`
  trigger and the plain `IconButton` are now always `position: relative`
  (the `Stepper` buttons and `SegmentedControl` segments already were), and
  each of them always draws an empty `::after`, which grows 2% past its
  edges while held to keep the hit area. A plain `IconButton` and a
  `MenuItem` were `position: static`, so an absolutely positioned child
  you put in one, such as a badge dot, now anchors to the button instead of
  an outer element. A page rule that styles `::after` on these controls now
  shares it with the library.
- A pressed `Picker` sets `data-pressed` on its `.picker-control` from a
  mouse press (not touch or pen, which match `:active` on the select) until
  the pointer next moves with no button held (which
  comes once its list has closed), or a choice, a key, a cancelled pointer
  or a loss of focus ends it. A test that pressed the select and read `:active` can
  read the attribute.
- `data-reduced-motion="true"` on any element now sets
  `--glass-motion-enabled: 0` inside it, not only on the root.
- `Alert`, `ActionSheet` and a `Popover` shown as a sheet are now modal
  `<dialog>` elements opened with `showModal()`. The layers
  `.glass-alert-backdrop`, `.glass-action-sheet-backdrop` and
  `.glass-popover-layer` are now `<dialog>` elements, and each holds the
  role, name and `aria-modal` the box inside it had: `role="alertdialog"` or
  `dialog` and `aria-labelledby` moved from `.glass-alert`,
  `.glass-action-sheet` and `.glass-popover-sheet` to the `<dialog>`. A test
  that read those on the inner box, or expected focus on it when nothing
  inside can take it, should read the `<dialog>`. Their dim is on
  `::backdrop`: the element's own background is transparent while it is a
  modal. CSS of yours that restyled the dim should target `::backdrop` too,
  such as `.glass-alert-backdrop::backdrop`.
- While one of those is open the browser blocks everything outside it, the
  dialog's own ancestors included, as well as making the page `inert`. A
  toast, banner, date picker or other overlay the page adds to the body while
  it is open cannot be used. Render it inside the dialog, or open it after
  the dialog closes. jsdom has no `showModal`, so unit tests there see the
  layer opened with the `open` attribute.
- The `Sheet` stays a layer of the page, at `--glass-sheet-z` as before, but
  its backdrop no longer blurs the page, and `--glass-backdrop-blur` is no
  longer read. Set a `backdrop-filter` on `.sheet-backdrop` yourself to get
  the blur back, and the bar under Safari's toolbar with it.
- `Menu` and the anchored `Popover` float in place, `position: fixed` against
  the viewport, and use the top layer only where something around them would
  clip them, move them or let later content cover them (see the `Menu`
  section of the README for the list). `data-layer` on `.glass-menu-panel`
  and `.glass-popover-anchor-layer` says which: `page` or `top`. A test that
  expected `popover="manual"` on every open panel should read `data-layer`.
  In place they stack at `--glass-floating-z` (`100000`), where they were at
  `z-index` 200 and 300. Lower it if a fixed element of yours must sit over
  an open menu. In the top layer, Safari on iOS 26 and later draws a solid
  bar under its toolbar while the panel is open; keep a menu out of `Glass`
  cards and the other containers in that list to avoid it. Without popover
  support, a panel that needs the top layer keeps the absolute placement
  under its trigger at `z-index` 200; one that does not now floats in place
  there too.
- Safari before 17.4 does not pass custom properties into `::backdrop`, so
  there the dim of an `Alert`, `ActionSheet` or `Popover` sheet fades in at
  its default length whatever the duration tokens say.

# Upgrading to v1.14

No exports, props or classes were removed or renamed. Check these:

- `SearchField`: the `search` landmark has no `aria-label` by default, so a
  screen reader reads the label once, as the field name. A test that found
  it with `getByRole('search', { name: 'Search' })` should drop the name or
  query the `searchbox`. A page with more than one search gives each one a
  distinct `landmarkLabel`.
- `SearchField` with no distinct `placeholder`, and `TextField` with a
  `placeholder` that repeats its label: the input has no `placeholder`
  attribute. The hint is drawn by a `.search-field-hint` or
  `.text-field-hint` element over the input, hidden from assistive
  technology. CSS that styled `::placeholder` to change that hint should
  style the hint element too. A test that read the `placeholder` attribute
  should read the hint's text. axe reports an empty field with no
  placeholder as undecided for colour contrast (`emptyValue`). The hint is
  checked as its own text instead, so a scan that must decide everything
  can leave that one result out.
- The input now sits in a `.search-field-entry` or `.text-field-entry`
  wrapper inside `.search-field-box` or `.text-field-box`. CSS that used a
  child combinator from the box to the input, such as
  `.search-field-box > input`, needs a descendant combinator.

# Upgrading to v1.13

No exports, props or classes were removed or renamed. Check these:

- `Menu` panels and the `ActionSheet` run the adaptive tone. The menu panel,
  the centred action sheet, and each glass group of an action sheet by its
  anchor get `data-glass-tone` (and the other `data-glass-tone-*`
  attributes), and their text follows the backdrop instead of the theme. CSS
  that set a text colour on them by the theme, or tests that read those
  colours, need checking. Set your own `--glass-fg` on them, or turn the tone
  off with `data-glass-adaptive="off"` on an ancestor. A destructive menu item or action reads `--color-danger-text`
  first, as before.
- The `ActionSheet` draws the symmetric glass rim: its `box-shadow` has an
  inset 0.5px line and a 10px glow instead of a 1px top line.
- `Stepper`: the stepper has `max-width: 100%`, and its value has
  `white-space: nowrap`, `flex: 0 1 auto`, `min-width: 2ch` and an ellipsis.
  The label shrinks first (`flex: 1 1000 auto`).

- `Menu`: the floating panel gets an inline `max-height`, the room on its side
  of the trigger. A long menu near the bottom no longer covers its trigger. It
  scrolls inside. The cap is at least 60px, and a menu whose side shrinks
  below that as the page scrolls flips to the other side. CSS that set the
  panel's `max-height` no longer applies to the floating panel.
- `ActionSheet` with an `anchor` on a compact width (under 600px) grows out of
  the anchor instead of scaling in, and has the `grows` class. Tests that
  expect no `animate()` call or the `glass-action-sheet-pop` keyframes there
  need updating. A centred sheet whose actions are all destructive now opens
  with focus on the sheet, not the action. An anchor that is detached or
  hidden counts as none: the sheet is centred and scales in.
- Destructive labels are deeper: `--glass-danger-text-strength` is `25%` dark
  and `70%` light, through `--glass-theme-dark-danger-text-strength` and
  `--glass-theme-light-danger-text-strength`. Set those, or
  `--color-danger-text`, to keep the old shade.
- `Badge`: the default and accent variants have no border and a 600 weight,
  so a text badge is 2px smaller each way. Count and dot badges keep their
  size. Default and accent dots are solid grey or accent. Under more contrast
  every badge has an outline. `--glass-badge-bg` is now
  `rgba(118, 118, 128, 0.24)` dark and `rgba(118, 118, 128, 0.12)` light.
  Screenshot tests need updating. Set `--glass-badge-bg` to keep the old fill.
- `ListRow` swipe actions: a closed strip carries
  `transform: translateX(-100000px)`, which moves it off screen to the left, and `.swipe-row` uses `overflow: clip`. Page CSS that set a
  `transform` on `.swipe-actions`, or tests that measure a closed strip's box,
  need checking. The row looks the same. An opening strip no longer slides.
- `refreshable` and `ScrollView` with `onRefresh` add passive `touchstart`,
  `touchend` and `touchcancel` listeners. A touch that can start a pull (one
  finger, the scroller at its top, not inside an inner scroller that is
  scrolled down) also gets an active `touchmove` listener until it lifts. When
  that touch has moved 10px and went mostly down, its moves have
  `preventDefault` called. That includes a pull that starts on a carousel. Nothing else is cancelled. A
  parent that needs those moves, such as your own pull gesture, should not
  also use `onRefresh`. A press inside a scrolled inner scroller, or a drag
  that goes sideways first, no longer pulls with a mouse either.
- A fixed `TabView` dock (a search tab, a bottom accessory or
  `minimizeBehavior`, without `inline`) now pads the bottom of the tab content
  by its height, and the root gets the `fixed-dock` class. If you added your
  own room at the end of the content for the dock, remove it, or the content
  ends with twice the gap. The dock now sits above the bottom safe area too,
  so on a device with a home indicator it is higher by that inset.
- The `NavigationBar` header, the `.sheet-container`, the `.glass-popover-panel`
  and the `.glass-alert` get `data-glass-tone`, `data-glass-tone-secondary`,
  `data-glass-tone-accent` and `data-glass-tone-ready` at run time, as `Glass`
  surfaces do. Snapshot tests of that markup need updating. Their text now
  reads `--glass-fg`, black or white, where it read the theme colour. CSS that
  set the text colour on these surfaces from the theme can be dropped. Put
  `data-glass-adaptive="off"` on `<html>` or a wrapper to keep the theme
  colours.
- `--glass-highlight` and `--glass-danger-text-strength` now read
  `--glass-theme-dark-*` and `--glass-theme-light-*` tokens.
  - A value you set on `:root` or an ancestor still wins, including on an
    `Alert` toned for the theme.
  - An `Alert` toned for the other theme takes that theme's
    `--glass-theme-*` value. Set those tokens to change a theme's value
    everywhere.
  - On a toned `Alert` the destructive label keeps the danger strength where
    it holds 4.5:1, and steps toward black or white where it does not.
  - `--color-danger-text` still sets the label outright, as given. The
    alert does not check its contrast, so check it on every backdrop.
  - Where its labels would not hold on both the glass and their capsule, a
    toned alert veils its glass a little: darker under white labels, lighter
    under black ones. Screenshot tests of alerts over mid grey backdrops need
    updating.
  - A toned `.glass-alert` also gets `data-glass-tone-danger` and
    `data-glass-tone-veil`, and inline `--_glass-tone-danger-mix` and
    `--_glass-tone-veil`.
  - To change the highlight for the light theme from `:root`, set
    `--glass-theme-light-highlight`. A plain `:root { --glass-highlight }`
    is outranked in the light theme by the library's
    `:root[data-theme='light']` rule, as before.
- Glass `Button`s and `IconButton`s, the `Sheet` and its close button, and the
  `Alert` draw the symmetric rim of `Glass` in place of a line along the top.
  Screenshot tests of them need updating.

# Upgrading to v1.12

No exports, props or classes were removed or renamed. Check these:

- `Sheet`: the dimmed backdrop no longer wraps the sheet. Both are children of
  a new `.sheet-root` wrapper, the backdrop first. The wrapper is
  `position: fixed; inset: 0` at `z-index: var(--glass-sheet-z, 1000)` with
  `pointer-events: none`; inside it the backdrop is at `z-index: 0` and the
  sheet, or its inset frame, at `1`. CSS or tests that need updating:
  - selectors that put the backdrop straight under the sheet's mount point,
    such as `.app > .sheet-backdrop`, or the sheet in the backdrop, such as
    `.sheet-backdrop .sheet-container` or `.sheet-backdrop > .sheet-inset-frame`;
  - tests that expect the sheet's parent to be `.sheet-backdrop`;
  - a `z-index` you set on `.sheet-backdrop` or `.sheet-container`, which now
    places it only inside the sheet's layer: set `--glass-sheet-z` instead;
  - `pointer-events` you set on `.sheet-backdrop`: the layer around it ignores
    the pointer, so the backdrop takes it only where it sets its own.
  The sheet no longer fades with the backdrop on close; it only slides. A sheet
  opened from another still covers it with its own backdrop, as in 1.11.
- A `ListRow` with swipe actions, and an element using the `swipeActions`
  action, gets `tabindex="0"` on its button or link (the node itself, when it
  is one) and on each control in its action strips that has no `tabindex`,
  including controls added later. Snapshot tests of that markup need
  updating. Set a `tabindex` of your own to keep it out.
- In Safari, every iOS browser and apps on WKWebView, the focus trap in
  `Sheet`, `Alert`, `ActionSheet` and the compact `Popover` now takes each Tab
  step itself, because Safari's default Tab passes over buttons and links. It
  steps in document order, so a positive `tabindex` inside those surfaces no
  longer changes the order there. Chrome and Firefox keep their own order.
- The modal focus trap (`Sheet`, `Alert`, `ActionSheet`, compact `Popover`,
  `trapTab`) takes the steps between the ends itself in Safari and other
  browsers on WebKit (told by the user agent), calling `preventDefault`. In
  Chrome and Firefox it leaves them to the browser, and moves focus back to
  the next control inside if a step lands outside. A trap whose container is
  inert does nothing, so the modal on top gets the key. At the ends it
  passes over controls that are not drawn and counts a named radio group as
  one stop, as the browser does, and it no longer calls `preventDefault` when
  no control takes focus. `nextFocusTarget` gives the same answers.
- `syncAccessibilityPreferences()` no longer removes `data-reduced-transparency`
  in Safari and Firefox, which do not report the preference. If you relied on
  it to clear the attribute there, clear it yourself.

# Upgrading to v1.11.1

No exports, props, classes or tokens were removed or renamed. Check this:

- `Menu` now floats in the top layer where the browser supports the
  `popover` attribute. `.glass-menu-panel` gets `popover="manual"`,
  `data-floating="true"`, `data-side` (`bottom` or `top`) and
  `position: fixed`, with inline `top`, `left` and `transform-origin` set
  against the viewport. CSS of yours that set the panel's `top`, `left`,
  `right` or `z-index` no longer applies there; place it with `align`
  instead. End-to-end tests that look for the panel inside the trigger's
  container, or expect a container to clip it, need updating. Without
  popover support, and in jsdom (no `showPopover`), the panel keeps the old
  absolute placement under its trigger.

# Upgrading to v1.11

No exports, props, classes or tokens were removed or renamed. Check these:

- Svelte 5.32.0 or newer is required. The declared range was `^5.0.0`, but
  the library has not built on Svelte before 5.32 since 1.3, so an app that
  builds today already meets it.
- The component types are stricter, and an app that type checks its
  dependencies may see new errors:
  - `bind:` on a prop that is not bindable is a type error. It already threw
    at runtime.
  - A `buttonRole` held in a `string` no longer type checks. Type it as
    `ButtonRoleInput`.
  - A glass button variant held in a `string` no longer type checks. Type it
    as `GlassButtonVariant`, or narrow it with `isGlassButtonVariant` first.
- Behaviour that 1.10.0 shipped broken now works, so check it the first time:
  automatic tone on `Glass`, `Sheet` detent snapping, one open `ListRow` at a
  time, `TabView` minimise on scroll and the `TabView` height animation.
- Text on glass looks different where it now follows the tone:
  - `Text` colours `primary`, `secondary`, `tertiary` and `accent` read the
    glass tone tokens first, as `Label` and `SymbolImage` already did, so
    `Text` on toned glass flips with the backdrop instead of keeping the theme
    colour. `white` and `danger` do not change.
  - Inactive `NavigationLink`s, the default `Badge`, `ProgressView` and the
    `GlassSection` subtitle follow the tone too.
  - Secondary and accent text on toned glass can be a step stronger, so it
    holds 4.5:1 as the browser paints the glass.
- `GlassDimLayer` dims an `img`, `video` or `canvas` beside it only with the
  new `media` prop. Without it the layer behaves as in 1.10, for a container
  whose media is its background image.
- `IconButton` no longer writes an empty `aria-label`. Name it with `label`,
  `aria-label` or `aria-labelledby`; an unnamed one warns in development.
- `Text` `alignment` `leading` and `trailing` are now `start` and `end`, so
  they mirror under `dir="rtl"`.

# Upgrading to v1.10

No exports, props, classes or tokens were removed or renamed. Some props,
tokens and one filter are deprecated: see the CHANGELOG. Check these if you
relied on the old behaviour:

- Text on `Glass`, and on components built on it, follows the backdrop. It is
  black or white where it was `#1d1d1f` or `#f5f5f7`, and flips where the
  backdrop does not suit the theme. Screenshot tests of glass chrome need
  updating. To keep the theme colours, pass `tone="theme"` to a `Glass`, or put
  `data-glass-adaptive="off"` on `<html>` or the element around it.
- Plain `IconButton`s, `SymbolImage`s and `TabView` tabs on glass read the new
  `--glass-fg` tokens. If you set `color` on them yourself, your rule still wins.
  If you set `--color-text` or `--color-text-secondary` to colour them on glass,
  set `--glass-fg` and `--glass-fg-secondary` too, or use `tone="theme"`.
- The selected `TabView` tab on glass reads `--glass-fg-accent`, the accent
  mixed toward black or white as far as needed to hold 4.5:1. If you set
  `--color-accent-text` for it, that now applies only off glass. Set
  `--glass-fg-accent` on the bar to choose the colour yourself.
- Images, video, canvas and inline SVG behind glass are not read. If glass sits
  over them, mark them or their section with `data-glass-backdrop="light"` or
  `"dark"`, or the glass keeps the theme colours there.
- `Glass` now carries `data-glass-tone`, `data-glass-tone-secondary`,
  `data-glass-tone-accent` and `data-glass-tone-ready`. Tests that snapshot its
  attributes need updating.
- If your app swaps what is behind fixed glass with script, call
  `refreshAdaptiveTone()` after the swap.
- `Toggle` is the iOS 26 switch by default: 63 by 28 with a glass capsule
  knob, 12px wider and 3px shorter than before. Pass `appearance="classic"` for
  the old size, colours and shape. Screenshot tests and layouts sized around the
  old switch need checking.
- `Sheet` defaults to `inset={true}`: it floats 8px in from the sides and
  bottom and sits in a new `.sheet-inset-frame`. Pass `inset={false}` for the
  edge to edge sheet. Page CSS that positions `.sheet-container` against the
  backdrop needs checking. The header divider is gone and the close button is
  a glass button.
- A `Sheet` with more than one detent and dragging on has a new first Tab stop,
  the grabber.
- `List` draws its rows on an opaque card and no longer renders a `Glass`
  inside, so `.glass-content` is gone from lists. Rules that styled list glass
  need moving to the `--glass-list-*` tokens. `ListRow` is 44px tall (52px with
  a subtitle).
- `ListRow`'s `swipeActions`, `swipeEdge`, `allowsFullSwipe` and `onFullSwipe`
  are deprecated but keep working. Move to `leadingSwipeActions` and
  `trailingSwipeActions`. The deprecated strip now follows a right to left
  layout. A mouse swipe no longer also activates the row, and a tap on an open
  row closes it.
- `NavigationBar` has no background, blur or border at rest. It shows a scroll
  edge effect once content scrolls under it, watching the window scroll. Pass
  `scrolled` if your content scrolls in its own container. `transparent` is
  deprecated and changes nothing but its class.
- `Menu` and `ActionSheet` take the iOS 26 layout with no prop changes. An
  unanchored or compact `ActionSheet` is centred, and its `data-placement` is
  `centered` instead of `bottom`, so selectors on `[data-placement='bottom']`
  stop matching. `--glass-action-sheet-radius` now defaults to 40px.
- The default `TabView` bar is fixed to the bottom of the viewport (or the top
  with `position="top"`), and its content is padded to scroll clear of it. Page
  padding you added to clear the bar can go. With a search tab, a
  `bottomAccessory` or a `minimizeBehavior`, position `.tab-dock` instead of
  `.tab-bar-container`. The content panel is now a Tab stop.
- Glass in Chromium now blurs the page behind it and paints its fill once, so it
  reads lighter than before. The rim is the same on all four sides. Do not put
  opacity, filter, clip-path or mask on a glass surface, or a blend mode on
  `.glass-content`: any of them stops the blur. Screenshot tests of glass need
  updating.
- The `Alert` title and message lead from the inline start. Pressed glass
  buttons grow 4% and bounce. `SegmentedControl` sets `touch-action: pan-y`, so
  a horizontal swipe that starts on it no longer scrolls a scroller around it.
- Disabled `Button`s without `href` render at 50% opacity.

# Upgrading to v1.9.1

No exports, props, classes or tokens were removed or renamed. One token was
added, `--glass-text-color-default`. Check these if you relied on the old
behaviour:

- A full width `Button` with an `href` is now exactly as wide as its container.
  If you worked around the overflow, for example with `box-sizing` or a
  negative margin of your own, remove it.
- The leading `Sheet` close button sits 4px further in, matching the trailing
  one. Screenshot tests of the default header need updating.
- If your page sets no `--color-text`, the `Sheet` title and close button now
  use `--glass-text-color-default` instead of the page's text colour. Set
  `--color-text` (and `--color-text-secondary`) to choose the colour yourself.

# Upgrading to v1.9

No exports, props, classes or tokens were removed or renamed. Check this if you
relied on the old behaviour:

- The `Sheet` close button moved from the trailing side of the header to the
  leading side (the left in LTR, the right in RTL), and from after the title to
  before it in the DOM. To keep the old placement, pass
  `closePlacement="trailing"`. If you styled or selected the header children by
  position (`:first-child`, `:last-child`, `:nth-child`), select
  `.sheet-close-btn`, `.sheet-title` and `.sheet-spacer` by class instead, or
  use `.sheet-header[data-close-placement='leading']`. Tests that expect the
  button after the title need the new order or the `trailing` prop.

# Upgrading to v1.8

No exports, props, classes or tokens were removed or renamed. Check these if you
relied on the old behaviour:

- `glassProminent` looks different: a white label on a deeper, less see-through
  accent fill, in place of an accent label on a pale wash. If you changed
  `--color-accent` to a light colour, also set `--color-on-accent` to a dark
  one, or the label will be white on a light fill. If you styled this button's
  `color` or `::before` yourself, check that your rules still apply.
- `Sheet` content now ends at the bottom of the screen. Delete any
  `margin-bottom` or `padding-bottom` you added to `.sheet-content` to reach the
  end of it, or the gap is doubled or wrong at other detents.
- The active `NavigationLink` now draws its own accent fill. If you put a fill
  behind it to make the white label readable, remove it; it follows
  `--color-accent`, `--color-accent-hover`, `--color-accent-active` and
  `--color-on-accent`.
- Text in the accent or danger colour changed: outlined, plain and tinted
  `Button` labels, accent `Badge`, the active `TabView` label, `Text` with
  `color="accent"` or `"danger"`, and a destructive `MenuItem` are now a lighter
  tint of the colour in the dark theme and a deeper shade in the light one,
  worked out from `--color-accent` or `--color-danger` where the part is. To
  keep the exact colour, set `--color-accent-text` and `--color-danger-text` (and
  `--color-accent-text-hover`) to it, and check its contrast: you own it. If you
  read `--color-accent-hover` for text of your own, note that it is now darker.
- The hover and press fills of filled and destructive buttons follow
  `--color-accent-hover` and `--color-danger-hover`, which are now darker than
  the resting colour instead of lighter. Your own values on `:root` still apply.
- The default `--color-danger` is darker: `#d23c3c`, was `#ef4444`. Set it back
  to restore the old red, but a white label is then 3.76:1.
- The plain `glass` `Button` looks different in both themes, so that its label
  meets 4.5:1 over any backdrop. Dark: a smoked grey glass instead of a white
  wash, deepening on hover and press. Light: a more opaque white. If you want
  the old fill, set `--glass-button-fill`, but then its contrast is yours to
  check.
- The focus ring has two tones, and its default outline colour changed to a
  pale blue in the dark theme and a deep blue in the light one. If you set
  `--glass-focus-ring-color`, set `--glass-focus-ring-halo-color` to a tone at
  least 9:1 from it, or to `transparent` for a single ring. `Button` sets the
  halo with a `box-shadow` that outranks a one-class `box-shadow` of yours while
  focused.
- If a wrapper sets `--color-accent` or `--color-danger` from a stylesheet, add
  `class="glass-accent-scope"` to it. Without it, hover, press and wash colours
  still come from the root's colour, which can leave a label below 4.5:1.
- A `Button` with `href` and `disabled` renders an `<a>` without `href`. Select
  it with `a[aria-disabled='true']`, not `a[href]`.
- `withGlassTransition` returns `{ supported: false }` under reduced motion, so
  `transition` is absent. `isViewTransitionsSupported()` is unchanged.
- Keyboard focus draws the library ring in place of the browser's default one.
  Your own focus rules still win. See "Focus ring" in the README.
- The `Toggle` focus ring no longer follows `--color-accent`. Set
  `--glass-focus-ring-color` to give it your colour.
- Interactive parts may set `data-focus-ring="inset"` on themselves while
  focused, when a container would clip the ring.
- Inward ring offsets (`ListRow`, `MenuItem` and parts marked inset) outrank a
  one-class focus rule such as `:focus-visible`. They weigh two classes on
  `ListRow` and `MenuItem`, three on parts marked inset and four on a marked
  `Toggle` track. Use a heavier selector to change them.
- Under reduced transparency `--glass-opacity` is now 1. A background of your
  own is left as you set it, so make a see-through one opaque there yourself.
  `!important` workarounds that made the default surfaces solid can go. To
  recolour one surface set `--glass-surface-bg` or `tint` on it;
  `--glass-surface-color` recolours surfaces only when set on `:root`.
- Under reduced transparency, glass `Button`s and untinted `Glass` have no
  `::before` layer, and the button's solid fill is on the button itself. Rules
  of yours that styled `::before` for that state can go.
- With the media query, your own plain `:root` values for `--glass-sheet-bg`,
  `--glass-nav-bg`, `--glass-opacity` and the blur tokens no longer win. If you
  set solid colours of your own there, use `:root:root:root` inside the media
  query.
- Replace a `::before` override of the plain `glass` `Button` fill with
  `--glass-button-fill`.

# Upgrading to v1.0

v1 replaces the blur-only glass engine with a pseudo-element lensing
pipeline, a two-axis variant API, and a richer set of actions for
scroll edges, drag-to-snap sheets, device motion, and accessibility.

The library also renamed several exports and CSS tokens. Every
breaking change is listed below with a migration recipe.

## Setup change (required)

Mount `LensFilters` once near the root of your app so SVG filter defs
exist in the DOM. Without it, glass surfaces render without edge
refraction.

Note: `Glass` no longer applies the edge refraction filter (see the
CHANGELOG). `LensFilters` is still needed for the `.glass-squircle` clip path.

```svelte
<script>
  import { LensFilters } from 'glasslikeui';
  import 'glasslikeui/glasslikeui.css';
  import 'glasslikeui/lens.css';
  import 'glasslikeui/squircle.css';
  import 'glasslikeui/typography.css';
</script>

<LensFilters />
<!-- rest of your app -->
```

If you want the library to track the user's browser accessibility
preferences on browsers that don't natively support every
`prefers-*` media query, call `syncAccessibilityPreferences()` once
at startup:

```svelte
<script>
  import { onMount } from 'svelte';
  import { syncAccessibilityPreferences } from 'glasslikeui';
  onMount(() => syncAccessibilityPreferences());
</script>
```

## Component rename: `LiquidGlass` -> `Glass`

```diff
- import { LiquidGlass } from 'glasslikeui';
- <LiquidGlass>...</LiquidGlass>
+ import { Glass } from 'glasslikeui';
+ <Glass>...</Glass>
```

## Stylesheet rename: `liquidglass.css` -> `glasslikeui.css`

```diff
- import 'glasslikeui/liquidglass.css';
+ import 'glasslikeui/glasslikeui.css';
```

## Material -> Variant + Intensity

The 6-tier `material` prop is replaced by two orthogonal axes:

- `variant: 'regular' | 'clear'`
- `intensity: 'subtle' | 'standard' | 'prominent'`

Migration table:

| v0 `material` | v1 `variant` | v1 `intensity` | Notes                                |
| ------------- | ------------ | -------------- | ------------------------------------ |
| `ultraThin`   | `clear`      | `subtle`       | needs a `GlassDimLayer` beneath      |
| `thin`        | `regular`    | `subtle`       |                                      |
| `regular`     | `regular`    | `standard`     | new default                          |
| `thick`       | `regular`    | `prominent`    |                                      |
| `ultraThick`  | `regular`    | `prominent`    | same as `thick` in v1                |
| `chrome`      | removed      | -              | no direct replacement                |

```diff
- <Glass material="thick">
+ <Glass variant="regular" intensity="prominent">

- <Glass material="ultraThin">
+ <GlassDimLayer />
+ <Glass variant="clear" intensity="subtle">
```

Applies the same way to `GlassCard`, `GlassSection`, `List`, `TabView`,
and any other component that previously took `material`.

## Removed `variant="glass"` on interactive components

Glass-on-glass layering is discouraged. If you were nesting a
`glass`-variant control inside another glass surface, drop the glass
treatment on the child:

```diff
- <Button variant="glass">Action</Button>
+ <Button variant="plain">Action</Button>

- <IconButton variant="glass">...</IconButton>
+ <IconButton variant="plain">...</IconButton>

- <Badge variant="glass" />
+ <Badge variant="default" />
```

If you need a lifted-chrome effect on a button group, wrap the buttons
in a `<Glass>` surface instead.

## TabView: removed `material` prop

`TabView` is always rendered as `regular` + `prominent` in v1.

```diff
- <TabView tabs={...} material="thick" />
+ <TabView tabs={...} />
```

## Sheet: `size` -> `detents` + `initialDetent`

```diff
- <Sheet size="medium" isOpen>...</Sheet>
+ <Sheet detents={['medium', 'large']} initialDetent="medium" isOpen>
+   ...
+ </Sheet>
```

Named detents map to viewport fractions:

| Detent       | Viewport fraction |
| ------------ | ----------------- |
| `small`      | 0.25              |
| `medium`     | 0.50              |
| `large`      | 0.90              |
| `fullscreen` | 1.00              |

v1 sheets are drag-resizable between detents by default. Disable
with `draggable={false}`.

## NavigationBar: new `largeTitle` mode

Opt in to a collapsing large-title header:

```svelte
<NavigationBar title="Photos" largeTitle>
  ...
</NavigationBar>
```

Compact `NavigationBar` usage is unchanged.

## CSS custom property renames

Removed:

- `--glass-bg-thin` -- use `variant` + `intensity` props
- `--glass-bg-thick` -- use `variant` + `intensity` props
- `--glass-chrome-border` -- `chrome` material removed
- `--glass-chrome-outer` -- `chrome` material removed

Renamed:

| v0                    | v1                   |
| --------------------- | -------------------- |
| `--glass-bg`          | `--glass-surface-bg` |
| `--glass-bg-opacity`  | `--glass-opacity`    |
| `--glass-nav-blur`    | `--glass-blur-nav`   |

Added:

- `--glass-blur`
- `--glass-displacement-scale`
- `--glass-saturation`
- `--glass-border-width`
- `--glass-highlight-angle`
- `--glass-motion-enabled`
- `--font-system`
- `--font-system-mono`
- `--dynamic-type-scale`

Bulk find-replace for a consumer repo:

```sh
rg -l 'glass-bg-opacity|glass-nav-blur|glass-bg-thin|glass-bg-thick|glass-chrome' src/ | \
  xargs sed -i '' \
    -e 's/--glass-bg-opacity/--glass-opacity/g' \
    -e 's/--glass-nav-blur/--glass-blur-nav/g'
```

## Typography

v1 exposes a cross-platform `--font-system` stack (SF Pro where
available, Segoe UI on Windows, Roboto on Linux/Android, then Helvetica
and Arial). The library does NOT apply it to your body -- it is
scoped to library components only. To adopt it globally:

```css
body {
  font-family: var(--font-system);
}
```

Dynamic Type scaling: set `--dynamic-type-scale` on `:root` to 1.2,
1.5, etc. to scale all library text proportionally.

## New APIs worth knowing

| Export                            | What it does                                  |
| --------------------------------- | --------------------------------------------- |
| `LensFilters`                     | Mount once; provides SVG filter defs.         |
| `GlassDimLayer`                   | Required companion for `variant="clear"`.     |
| `GlassEffectContainer`            | Groups glass siblings with shared shadow.     |
| `GlassMorph`                      | Marks an element for View Transitions morph. |
| `withGlassTransition`             | Wraps a DOM update in a view transition.      |
| `scrollEdge` action               | Fades a scroll container at glass edges.      |
| `dragSnap` action                 | Detent drag gesture (used by Sheet).          |
| `deviceMotion` action             | Ties highlight angle to device tilt.          |
| `requestMotionPermission`         | iOS permission gate. Must be called from a user gesture (click / tap). HTTPS required on real devices. |
| `syncAccessibilityPreferences`    | Bridges prefers-* media to data-* attributes. |

## Browser support

- Chrome / Edge 111+ -- full
- Safari 16.4+ -- full
- Firefox 103+ -- partial. `backdrop-filter` works; SVG filter
  displacement on pseudo-elements works in 115+; fades to opaque
  surface in older versions.
  Note: `Glass` no longer uses SVG displacement (see the CHANGELOG), so
  Firefox 103+ gets the full glass, except that a `.glass-squircle` glass
  surface keeps rounded corners.
- No backdrop-filter at all -- opaque fallback via
  `@supports not (backdrop-filter: blur(1px))`.
- SSR -- all actions guard `typeof window` and noop server-side.

## Accessibility defaults

v1 honors these user preferences with zero configuration:

- `prefers-reduced-transparency` -- surfaces turn opaque, no blur
- `prefers-contrast: more` -- thicker borders, higher opacity
- `prefers-reduced-motion` -- transitions and motion highlights off

For consumers on non-Safari browsers, call `syncAccessibilityPreferences()`
at app startup so the library's `data-*` attribute fallbacks activate.
