# GlassSection

A titled section: a heading and subtitle above a `Glass` panel. Use it to break a settings or detail page into blocks.

## Props

- `children` (`Snippet`), required.
- `title` (`string`), default `''`.
- `subtitle` (`string`), default `''`.
- `variant` (`GlassVariant`), default `'regular'`.
- `intensity` (`GlassIntensity`), default `'subtle'`.
- `fullWidth` (`boolean`), default `false`.
- `floatInPlace` (`boolean`), default `false`.
- `class` (`string`), default `''`.

## Behaviour

The title is an `h2` filled with `--glass-text-gradient`. The panel is a `Glass` with `padding="lg"` and `cornerRadius="xl"`. The title sits on the page, not on the glass, so it needs the page colours from [setup.md](../setup.md). `floatInPlace` is passed to that `Glass`: a `Menu` or anchored `Popover` inside floats in place instead of in the top layer (see [Glass](Glass.md)). Leave it off when it holds a child with a `z-index` other than 0, a `mix-blend-mode`, a `GlassDimLayer` or a `NavigationLink`.

## Example

```svelte
<GlassSection title="Display" subtitle="Brightness and appearance">
  <Slider label="Brightness" bind:value={volume} />
</GlassSection>
```
