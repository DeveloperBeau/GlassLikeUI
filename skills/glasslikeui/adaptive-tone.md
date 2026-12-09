# Adaptive tone

As on iOS 26, text and glyphs on glass flip between dark and light to suit what is behind the glass, not the theme. Every `Glass` does this by default (`tone="auto"`), and so does everything built on it.

## Rules

- Do not hard-code a text colour on glass (`color: white`, `color: #1d1d1f`, `Text color="white"`). Plain text inside `Glass` inherits the right colour.
- For styled text or icons of your own on glass, read the tone tokens with the theme colour as fallback:
  - `color: var(--glass-fg, var(--color-text))`
  - `color: var(--glass-fg-secondary, var(--color-text-secondary))`
  - `color: var(--glass-fg-accent, var(--color-accent))`
- `Text` (except `color="white"` and `"danger"`), `Label`, `SymbolImage`, plain `IconButton`s, `TabView` tabs, inactive `NavigationLink`s, the default `Badge`, `ProgressView`, the `GlassSection` subtitle, the rows of a `plain` `List` (title, subtitle, trailing text and hover and press shading) and `plain`, `outlined` and `tinted` `Button`s (the measured accent, or for a destructive one the danger text the glass measures for it) follow the tone. Inside a wrapper with its own `--color-accent`, set inline or marked `glass-accent-scope`, accent text keeps that accent instead. Filled and glass buttons, the `Sheet` close button, the `List` card and the `ProgressView` platter reset it and keep the theme colour. The `NavigationBar`, `Sheet`, `Popover` panel, `Alert`, `Menu` panel (open submenus included) and `ActionSheet` measure a tone of their own, so text on them follows their backdrop too.
- On toned glass `--glass-fg-gradient` carries gradient text and `--glass-fg-wash` a faint fill that leans away from the text. Hover and press on toned glass use `--glass-tone-hover-bg` and `--glass-tone-press-bg` (a capsule with its own fill) or `--glass-tone-hover-subtle` and `--glass-tone-press-subtle` (a control on the glass itself). They darken the light label's glass and only faintly darken the dark label's, so a label that holds 4.5:1 at rest still holds. For a hover or press fill of your own on glass, read them with the theme token as fallback, such as `background: var(--glass-tone-hover-subtle, var(--glass-hover-subtle))`, and do not use a white wash under light text. The library's controls also shrink by 3% while held (`scale: calc(1 - 0.03 * var(--glass-motion-enabled))`), which reduced motion turns off. A toned `Alert`, `ActionSheet` or `Menu` also sets `--glass-fg-danger` for its destructive labels.

## What it can and cannot see

- The tone is estimated from CSS colours under a few points of the surface. Images, video, canvas, iframes and inline SVG are not read. A point over one is skipped, and a surface with no readable point keeps the theme colours.
- Mark media, or the section that holds it, with `data-glass-backdrop="dark"` (black to `#444444`) or `data-glass-backdrop="light"` (white to `#aaaaaa`). Leave a mid-grey image unmarked.
- Elements with `pointer-events: none` (scrims, `GlassDimLayer`) are invisible to it. Put the hint on the element under them, such as their section.
- After script swaps what is behind fixed glass with nothing scrolling, such as a route change or a new hero image, call `refreshAdaptiveTone()`.
- The surface's fill is read from its computed style, so a heavier fill you set for one engine (for example `--glass-opacity` on `:root` for Safari) is in the estimate. Do not then override the tone with theme text for more contrast or reduced transparency: a page rule that outranks the library's near opaque value under those preferences leaves the glass see-through, and theme text on it can fall under 4.5:1. Leave the colour to `--glass-fg`, or keep the glass opaque under those preferences.

## Controls

- `tone="dark"` (dark backdrop, light text) or `tone="light"` when you know the backdrop. A forced tone is in the server markup.
- `tone="theme"` for a surface whose fill is opaque enough, or over a backdrop running dark to light.
- `data-glass-adaptive="off"` on `<html>` or a wrapper turns it off there.
- `use:adaptiveTone={{ tone: 'auto' }}` adds it to an element of your own.

## Examples

```svelte
<!-- Incorrect: unreadable when the backdrop turns light -->
<Glass><h2 style="color: white">Now playing</h2></Glass>

<!-- Correct: inherits the tone -->
<Glass><h2>Now playing</h2><p class="caption">Album</p></Glass>

<style>
  .caption { color: var(--glass-fg-secondary, var(--color-text-secondary)); }
</style>
```

```svelte
<!-- Incorrect: the image is skipped, so the glass keeps the theme colours -->
<section><img src={hero} alt="Harbour" /><Glass><span>Caption</span></Glass></section>

<!-- Correct -->
<section data-glass-backdrop="dark"><img src={hero} alt="Harbour" /><Glass><span>Caption</span></Glass></section>
```

```svelte
<script lang="ts">
  import { tick } from 'svelte';
  import { refreshAdaptiveTone } from 'glasslikeui';
  let slide = $state(0);
  async function next() {
    slide += 1;
    await tick();
    refreshAdaptiveTone(); // the backdrop behind the fixed bar changed
  }
</script>

<button type="button" onclick={next}>Next slide {slide}</button>
```
