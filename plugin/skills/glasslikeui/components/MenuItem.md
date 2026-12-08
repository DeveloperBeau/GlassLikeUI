# MenuItem

One item in a [Menu](Menu.md).

## Props

- `children` (`Snippet`), required.
- `icon` (`string`), no default.
- `href` (`string`), no default.
- `onclick` (`() => void`), no default.
- `destructive` (`boolean`), default `false`.
- `checked` (`boolean`), no default.
- `disabled` (`boolean`), default `false`.
- `class` (`string`), default `''`.

- `icon` is a `SymbolImage` name.
- `checked` makes it a `menuitemcheckbox` with a checkmark. The menu does not flip it: update it in `onclick`.
- `disabled` dims it. It stays focusable, as the menu pattern asks, and does nothing.
- `destructive` uses the danger text colour.
