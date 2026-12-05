# GlassDimLayer

A dark scrim that keeps `variant="clear"` glass legible over busy media. The README calls it required under clear glass.

## Props

- `opacity` (`number`), default `0.35`.
- `gradient` (`boolean`), default `true`.
- `class` (`string`), default `''`.

## Placement

It is `position: absolute; inset: 0; z-index: -1; pointer-events: none` and `aria-hidden`. So:

- Put it in a positioned container that holds the media and the clear glass, and give the container `isolation: isolate` so `z-index: -1` stays inside it.
- Layering rule: inside that stacking context, a `z-index: -1` layer paints before in-flow content. An in-flow `<img>` paints over the scrim and is not dimmed. Take the media out of the flow below the scrim: `position: absolute` with `z-index: -2` (give the container a size, such as an `aspect-ratio`), or make the image the container's `background-image`.
- The clear `Glass` is positioned with no `z-index`, so it paints above both.
- `pointer-events: none` hides the scrim from the adaptive tone estimate, and images are not read either. Put `data-glass-backdrop="dark"` on the container.

## Example

```svelte
<div class="media" data-glass-backdrop="dark">
  <img src={hero} alt="Harbour at dusk" />
  <GlassDimLayer opacity={0.4} />
  <Glass variant="clear" class="caption"><span>Harbour at dusk</span></Glass>
</div>

<style>
  .media { position: relative; isolation: isolate; aspect-ratio: 16 / 9; }
  .media img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    z-index: -2; /* below the dim layer's -1, or it paints over the scrim */
  }
  .media :global(.caption) { position: absolute; inset-inline: 16px; bottom: 16px; }
</style>
```

## Mistakes

An in-flow `<img>` next to the dim layer: the image paints over the scrim and is not dimmed.
