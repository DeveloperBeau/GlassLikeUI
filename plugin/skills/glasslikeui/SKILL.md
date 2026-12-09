---
name: glasslikeui
description: Use when building or editing Svelte 5 UI with the glasslikeui package, or when asked for an Apple Liquid Glass, iOS 26 or frosted glass look in a Svelte app. Covers setup, which component to use and its props, the rules that keep the glass blur and adaptive text working, accessibility, and deprecated APIs.
---

# GlassLikeUI

Svelte 5 component library that mirrors iOS 26 Liquid Glass controls. Components are named after their SwiftUI counterparts. Reach for a library component and its tokens before writing UI by hand. Read the file for a component before using it.

## Rules that always apply

- Setup: import `glasslikeui/glasslikeui.css` and `glasslikeui/lens.css`, mount `LensFilters` once, and paint the page yourself (`--color-text`, `--color-text-secondary`, `--color-text-tertiary`, `--color-bg`, body background and colour). The library does not. See [setup.md](setup.md).
- Glass: never put `opacity`, `filter`, `clip-path` or `mask` on a glass surface, or `mix-blend-mode` on `.glass-content`. Restyle with tokens, not internals or positional selectors. See [glass-rules.md](glass-rules.md).
- Tone: text on glass follows the backdrop. Do not hard-code its colour. Read `--glass-fg`, mark media backdrops with `data-glass-backdrop`, and call `refreshAdaptiveTone()` after swapping content behind fixed glass. See [adaptive-tone.md](adaptive-tone.md).
- Accessibility: name every control (`label`, `title`), pass `type="button"` to buttons in forms, and leave the built-in keyboard handling alone. See [accessibility.md](accessibility.md).
- Deprecated: do not use `ListRow` `swipeActions` or `NavigationBar` `transparent`. See [deprecated.md](deprecated.md).

## Topics

- [setup.md](setup.md): install, stylesheets, `LensFilters`, page colours, themes, accessibility attributes. Read first in a new project.
- [glass-rules.md](glass-rules.md): what breaks the blur and how to restyle. Read before writing CSS near glass.
- [adaptive-tone.md](adaptive-tone.md): text colour on glass, backdrop hints, `tone`. Read before putting text or media near glass.
- [accessibility.md](accessibility.md): names, keyboard, focus, preferences, contrast. Read before adding controls.
- [deprecated.md](deprecated.md): deprecated APIs and the migration. Read when editing older code.

## Components

Layout:

- [Stacks](components/Stacks.md): `HStack`, `VStack` and `ZStack`, grouped on one page. Rows, columns, overlays.
- [Grid](components/Grid.md): responsive tile grid.
- [Spacer](components/Spacer.md): flexible space in a stack.
- [Divider](components/Divider.md): hairline rule.
- [ScrollView](components/ScrollView.md): scrolling, edge fades, pull to refresh.

Glass:

- [Glass](components/Glass.md): the material. Any floating chrome of your own.
- [GlassCard](components/GlassCard.md): card with header and footer.
- [GlassSection](components/GlassSection.md): titled block on a page.
- [GlassDimLayer](components/GlassDimLayer.md): scrim for clear glass over media.
- [GlassEffectContainer](components/GlassEffectContainer.md): merge adjacent glass.
- [GlassMorph](components/GlassMorph.md): morph between states with View Transitions.
- [LensFilters](components/LensFilters.md): mount once at the root.

Controls:

- [Button](components/Button.md): actions and links, glass variants, roles, loading.
- [IconButton](components/IconButton.md): icon-only actions.
- [Toggle](components/Toggle.md): on/off switch.
- [SegmentedControl](components/SegmentedControl.md): pick one of a few values.
- [Slider](components/Slider.md): pick a number.
- [ProgressView](components/ProgressView.md): spinner, bar or ring.
- [Badge](components/Badge.md): label, count or dot.

Forms:

- [TextField](components/TextField.md): labelled text input with help, error and clear.
- [SearchField](components/SearchField.md): search capsule, fill or glass, in a search landmark.
- [Stepper](components/Stepper.md): minus and plus for a number.
- [Picker](components/Picker.md): menu picker over a native select.

Lists and navigation:

- [List](components/List.md): rows on an opaque card.
- [ListRow](components/ListRow.md): a row with slots and swipe actions.
- [DisclosureGroup](components/DisclosureGroup.md): a row that opens to show more.
- [NavigationBar](components/NavigationBar.md): top bar with large title.
- [NavigationLink](components/NavigationLink.md): pill link.
- [TabView](components/TabView.md): floating tab bar and content.
- [Toolbar](components/Toolbar.md): toolbar with roving focus.
- [ToolbarItemGroup](components/ToolbarItemGroup.md): one glass capsule in a toolbar.
- [ToolbarSpacer](components/ToolbarSpacer.md): space between toolbar groups.

Overlays:

- [Sheet](components/Sheet.md): bottom sheet with detents.
- [Popover](components/Popover.md): panel anchored to a control.
- [Menu](components/Menu.md): pull-down menu.
- [MenuItem](components/MenuItem.md): menu item, checkable or destructive.
- [MenuSection](components/MenuSection.md): group of menu items.
- [MenuSubmenu](components/MenuSubmenu.md): nested menu.
- [Alert](components/Alert.md): decision dialog with actions and an optional field.
- [ActionSheet](components/ActionSheet.md): confirmation dialog.

Text and media:

- [Text](components/Text.md): text in the iOS type scale.
- [Label](components/Label.md): icon and title.
- [SymbolImage](components/SymbolImage.md): icons, and custom icons.

The package README (`node_modules/glasslikeui/README.md`) covers every component in more depth. `node_modules/glasslikeui/UPGRADING.md` has the notes for each version.
