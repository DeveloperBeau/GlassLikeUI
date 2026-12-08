# LensFilters

An SVG `defs` block that supplies the `.glass-squircle` clip path (and the deprecated `#glass-lens-refract` filter). It takes no props.

Mount it once at the app root, next to the stylesheet imports. See [setup.md](../setup.md). Do not mount it per component. Do not apply `#glass-lens-refract` yourself: it is deprecated and `Glass` no longer uses it.

```svelte
<LensFilters />
```
