# ToolbarItemGroup

One glass capsule inside a [Toolbar](Toolbar.md), shared by its controls. Its glyphs follow the adaptive tone.

## Props

- `label` (`string | undefined`), no default.
- `variant` (`GlassVariant`), default `'regular'`.
- `children` (`Snippet`), required.
- `floatInPlace` (`boolean`), default `false`.
- `class` (`string`), default `''`.

With a `label` it is announced as a `group`. `floatInPlace` is passed to its capsule's `Glass`: a `Menu` or anchored `Popover` inside floats in place instead of in the top layer (see [Glass](Glass.md)). Leave it off when it holds a child with a `z-index` other than 0, a `mix-blend-mode`, a `GlassDimLayer` or a `NavigationLink`. See the [Toolbar](Toolbar.md) example.
