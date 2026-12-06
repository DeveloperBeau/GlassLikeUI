# Text

Dynamic-Type-aware text in the iOS type scale, as SwiftUI's `Text` with `.font` and `.foregroundStyle`.

## Props

- `children` (`Snippet`), required.
- `size` (`'xs' | 'sm' | 'body' | 'callout' | 'headline' | 'title1' | 'title2' | 'title3' | 'largeTitle' | 'hero'`), default `'body'`.
- `weight` (`'regular' | 'medium' | 'semibold' | 'bold' | 'heavy'`), default `'regular'`.
- `color` (`TextStyleColor`), default `'primary'`. One of `'primary'`, `'secondary'`, `'tertiary'`, `'accent'`, `'white'`, `'danger'`.
- `alignment` (`TextStyleAlignment`), default `'leading'`. One of `'leading'`, `'center'`, `'trailing'`.
- `gradient` (`boolean`), default `false`.
- `class` (`string`), default `''`.
- `id` (`string | undefined`), no default.

## Behaviour

- Renders a `span` with `display: block`. The size scales with `--dynamic-type-scale`.
- `color` follows the glass. On toned glass `'primary'` reads `--glass-fg`, `'secondary'` and `'tertiary'` read `--glass-fg-secondary`, and `'accent'` reads `--glass-fg-accent`, so the text flips with the backdrop. Off glass those tokens are unset and the theme colours apply: `--color-text`, the matching `--color-text-*`, and the derived accent text colour. `'white'` (`#ffffff`) and `'danger'` are explicit colours and do not follow the tone.
- `alignment` maps `'leading'` and `'trailing'` to the logical `start` and `end`, so it mirrors under `dir="rtl"`.
- `gradient` fills the text with `--glass-fg-gradient` on toned glass and `--glass-text-gradient` elsewhere.

## Example

```svelte
<Text size="title2" weight="bold">Settings</Text>
<Text color="secondary">Manage your account</Text>
```

## Mistakes

`Text color="white"` or `color="danger"` on glass: they do not follow the tone, so they can be unreadable when the backdrop turns light.
