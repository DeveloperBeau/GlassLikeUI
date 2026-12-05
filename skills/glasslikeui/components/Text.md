# Text

Dynamic-Type-aware text in the iOS type scale, as SwiftUI's `Text` with `.font` and `.foregroundStyle`.

## Props

- `children` (`Snippet`), required.
- `size` (`'xs' | 'sm' | 'body' | 'callout' | 'headline' | 'title1' | 'title2' | 'title3' | 'largeTitle' | 'hero'`), default `'body'`.
- `weight` (`'regular' | 'medium' | 'semibold' | 'bold' | 'heavy'`), default `'regular'`.
- `color` (`'primary' | 'secondary' | 'tertiary' | 'accent' | 'white' | 'danger'`), default `'primary'`.
- `alignment` (`'leading' | 'center' | 'trailing'`), default `'leading'`.
- `gradient` (`boolean`), default `false`.
- `class` (`string`), default `''`.
- `id` (`string | undefined`), no default.

## Behaviour

- Renders a `span` with `display: block`. The size scales with `--dynamic-type-scale`.
- `color` reads the theme tokens: `'primary'` is `--color-text`, `'secondary'` and `'tertiary'` the matching `--color-text-*`, `'accent'` and `'danger'` the derived text colours, `'white'` is `#ffffff`. None of them reads `--glass-fg`, so `Text` keeps the theme colour on glass and does not follow the adaptive tone. On glass, prefer a plain element, which inherits the tone.
- `alignment` maps `'leading'` and `'trailing'` to the physical `left` and `right`, so it does not mirror under `dir="rtl"`.
- `gradient` fills the text with `--glass-text-gradient`.

## Example

```svelte
<Text size="title2" weight="bold">Settings</Text>
<Text color="secondary">Manage your account</Text>
```

## Mistakes

`Text color="white"` on glass: unreadable when the backdrop turns light.
