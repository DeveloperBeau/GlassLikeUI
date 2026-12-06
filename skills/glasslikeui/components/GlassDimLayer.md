# GlassDimLayer

A dark scrim that keeps `variant="clear"` glass legible over busy media. The README calls it required under clear glass.

## Props

- `opacity` (`number`), default `0.35`.
- `gradient` (`boolean`), default `true`.
- `media` (`boolean`), default `false`. Pass it when the media is an `img`, `picture`, `video` or `canvas` in the same container.
- `class` (`string`), default `''`.

## Placement

It is `position: absolute; inset: 0; pointer-events: none` and `aria-hidden`, and covers its nearest positioned ancestor. Put it in a positioned container that holds the media and the clear glass, after the media and before the `Glass`.

- Media element in the container: pass `media`. The layer sits at `z-index: 0`, over in-flow content before it and under positioned content after it, such as the clear `Glass`. In-flow content after the layer is dimmed too, so keep text in the `Glass`. Media nested inside another element, or raised with its own `z-index`, is not dimmed: make it a direct child, in the flow.
- Media that is the container's `background-image`: leave `media` off. The layer stays at `z-index: -1`, behind the container's in-flow content, so text and icons in the container stay on top. Give the container `isolation: isolate` so `-1` stays inside it.
- `pointer-events: none` hides the scrim from the adaptive tone estimate, and images are not read either. Put `data-glass-backdrop="dark"` on the container.

## Example

```svelte
<div class="media" data-glass-backdrop="dark">
  <img src={hero} alt="Harbour at dusk" />
  <GlassDimLayer opacity={0.4} media />
  <Glass variant="clear" class="caption"><span>Harbour at dusk</span></Glass>
</div>

<style>
  .media { position: relative; }
  .media img { display: block; width: 100%; height: auto; }
  .media :global(.caption) { position: absolute; inset-inline: 16px; bottom: 16px; }
</style>
```

## Mistakes

- An `img` or `video` beside the layer without `media`: the media paints over the scrim and is not dimmed.
- `media` on a container whose only media is its `background-image`: the layer then covers the container's own text.
