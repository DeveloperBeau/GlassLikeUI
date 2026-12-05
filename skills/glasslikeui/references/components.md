# GlassLikeUI component props

Every component takes `class`. Defaults are in brackets. Snippet props are written `name()`. Read the package README for behaviour in depth.

## Layout

- `VStack`: `spacing` (`none|xs|sm|md|lg|xl`), `alignment` (`leading|center|trailing|stretch`), `padding`.
- `HStack`: `spacing`, `alignment` (`top|center|bottom|stretch`), `justify` (`start|center|end|between|around|evenly`), `wrap`, `padding`.
- `ZStack`: `alignment` (`topLeading` ... `bottomTrailing`, nine positions).
- `Grid`: `columns` (number or `auto`), `minItemWidth` (CSS length), `spacing`.
- `Spacer`: `minLength` (px).
- `Divider`: `orientation` (`horizontal|vertical`).
- `ScrollView`: `axis` (`vertical|horizontal|both`), `showsIndicators`, `edgeEffect` (`none|soft|hard`), `edges`, `edgeSize`, `onRefresh` (async, the spinner stays until it settles), `refreshThreshold`.

## Glass

- `Glass`: `variant` (`regular`, or `clear` with a `GlassDimLayer`), `intensity` (`subtle|standard|prominent`, [`standard`]), `shape` (`rect|capsule|circle`, overrides `cornerRadius`), `cornerRadius` (`none|sm|md|lg|xl|full`, [`lg`]), `padding` ([`md`]), `tint` (CSS colour), `shadow` ([true]), `interactive` (hover and press feedback), `motion` (tilt highlight, needs `requestMotionPermission()`), `tone` (`auto|light|dark|theme`, [`auto`]), `style`.
- `GlassCard`: `header()`, `footer()`, `variant`, `intensity`, `padding`, `interactive`.
- `GlassSection`: `title`, `subtitle`, `variant`, `intensity`, `fullWidth`.
- `GlassDimLayer`: `opacity` ([0.35]), `gradient` ([true]). Decorative, `aria-hidden`.
- `GlassEffectContainer`: `spacing` ([`xs`]), `direction` (`horizontal|vertical`), `merge` ([true]).
- `GlassMorph`: `id` (required, becomes `view-transition-name: glass-<id>`), `tag` (`div|span|section`). Wrap the state change in `withGlassTransition(() => ...)`. It skips the transition under reduced motion.
- `LensFilters`: no props. Mount once at the root.

## Controls

- `Button`: `variant` (`filled|outlined|plain|tinted|destructive|glass|glassProminent`, [`filled`]), `size` (`sm|md|lg|xl`), `shape` (`capsule|circle|roundedRect`), `buttonRole` (`cancel|destructive|confirm`, `primary` aliases `confirm`), `loading`, `loadingLabel`, `fullWidth`, `disabled`, `href`, `target`, `rel`, `type`, `onclick`. With `href` it renders a link.
- `IconButton`: `label` (its accessible name, always pass it), `variant` (`plain|filled|glass|glassProminent`), `size` (`sm|md|lg`), `disabled`, `type`, `onclick`. Put a `SymbolImage` inside.
- `Toggle`: `label` (required), `bind:checked`, `disabled`, `appearance` (`glass|classic`), `knob` (`glass|solid`), `onchange(checked)`.
- `SegmentedControl`: `label` (required), `segments` (`Segment[]`: `{ value, label, icon?, hidesLabel?, disabled? }`), `bind:value`, `disabled`, `onchange(value)`.
- `Slider`: `label` (required), `bind:value`, `min` [0], `max` [100], `step` [1], `valueText(v)`, `disabled`, `oninput(v)`, `onchange(v)`.
- `ProgressView`: `value` (unset for indeterminate), `total` [1], `progressViewStyle` (`automatic|linear|circular`), `size` (`sm|md|lg`), `label` or `children()`, `currentValueLabel`, `accessibilityLabel`, `glass`.
- `Badge`: `label`, `count`, `max` [99], `dot`, `variant` (`default|accent|notification`), `size` (`sm|md`). With `count` or `dot`, `label` is read aloud, not shown.

## Lists

- `List`: `style` (`plain|inset|grouped|insetGrouped`, [`insetGrouped`]). Opaque card, not glass.
- `ListRow`: `subtitle`, `leading()`, `trailing()`, `showDivider`, `interactive`, `href`, `onclick`, `leadingSwipeActions()`, `trailingSwipeActions()`, `leadingAllowsFullSwipe` [true], `trailingAllowsFullSwipe` [true], `onLeadingFullSwipe`, `onTrailingFullSwipe` (return `true` to keep the row swiped away). Swipe actions are `<button>`s. Give each a background that holds 4.5:1 with its label.

## Navigation and toolbars

- `NavigationBar`: `title`, `largeTitle`, `leading()`, `trailing()`, `scrolled` (set it when content scrolls in its own container).
- `NavigationLink`: `href` (required), `active`.
- `TabView`: `tabs` (`{ id, label, icon?(), badge?, badgeLabel?, role?: 'search' }[]`), `bind:activeTab`, `children(id)`, `label`, `position` (`bottom|top`), `inline`, `minimizeBehavior` (`never|onScrollDown|onScrollUp`), `bottomAccessory({ placement })`, `onchange(id)`. With a search tab, an accessory or minimise, position `.tab-dock`, not `.tab-bar-container`.
- `Toolbar`: `label` (required), `orientation` (`horizontal|vertical`). Children: `ToolbarItemGroup` (`label`, `variant`), `ToolbarSpacer` (`sizing`: `flexible|fixed`), or single controls. Place it yourself, for example fixed to the bottom.

## Overlays

- `Sheet`: `bind:isOpen`, `title`, `children()`, `onClose`, `detents` (`small|medium|large|fullscreen`, `{ fraction }`, `{ height }`; [`['medium', 'large']`]), `initialDetent`, `onDetentChange`, `showHandle`, `draggable`, `interactiveDismissDisabled`, `closePlacement` (`leading|trailing`), `modal` [true], `inset` [true], `labels` (grabber words, for translation). Types: `SheetDetent`, `SheetLabels`.
- `Popover`: `label()` (renders its own trigger) or `anchor` (your element, then open with `bind:isOpen`), `title`, `align` (`start|center|end`), `compactAdaptation` (`sheet|popover`), `onClose`.
- `Menu`: `label()` (trigger content, required), `children()`, `align` (`start|end`), `morph`.
- `MenuItem`: `icon` (symbol name), `href`, `onclick`, `destructive`, `checked` (update it yourself in `onclick`), `disabled`.
- `MenuSection`: `title`, `size` (`small|medium|large`).
- `MenuSubmenu`: `label` (required), `icon`.
- `Alert`: `bind:isOpen`, `title` (required), `message`, `actions` (`AlertAction[]`, none shows OK), `textField` (`{ label, placeholder?, type? }`), `bind:value`, `onClose`.
- `ActionSheet`: `bind:isOpen`, `title`, `message`, `actions` (required), `anchor` (the opening control), `label` (name when no title), `onClose`.

## Text and media

- `Text`: `size` (`xs|sm|body|callout|headline|title1|title2|title3|largeTitle|hero`), `weight` (`regular|medium|semibold|bold|heavy`), `color` (`primary|secondary|tertiary|accent|white|danger`), `alignment` (`leading|center|trailing`), `gradient`, `id`. Its colours come from the theme tokens, not the glass tone.
- `Label`: `title` (required), `systemImage`, `labelStyle` (`automatic|titleAndIcon|iconOnly|titleOnly`), `size` (`sm|md|lg`). `iconOnly` keeps the title for screen readers. Inherits its colour.
- `SymbolImage`: `name` (required), `size` (`xs|sm|md|lg|xl`), `color` (`primary|secondary|tertiary|accent|white`). `primary` and `secondary` follow the glass tone.

## Actions and helpers

- `adaptiveTone` (`use:adaptiveTone={{ tone }}`), `refreshAdaptiveTone()`.
- `syncAccessibilityPreferences()`, returns a cleanup.
- `withGlassTransition(callback)`, `isViewTransitionsSupported()`.
- `requestMotionPermission()` from a click handler, then `Glass motion`.
- `scrollEdge`, `swipeActions`, `refreshable`, `dragSnap`: the gestures behind `ScrollView`, `ListRow` and `Sheet`, for markup of your own.
- `registerIcons({ name: '<path d="..." />' })`, `ICONS`, `hasIcon(name)`.
