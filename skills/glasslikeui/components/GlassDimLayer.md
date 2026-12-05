# GlassDimLayer

A dark scrim that keeps `variant="clear"` glass legible over busy media. The README calls it required under clear glass.

## Props

- `opacity` (`number`), default `0.35`.
- `gradient` (`boolean`), default `true`.
- `class` (`string`), default `''`.

## Placement

It is `position: absolute; inset: 0; z-index: -1; pointer-events: none` and `aria-hidden`. So:

- Put it in a positioned container that holds the media and the clear glass. It covers that container behind its other content.
- The container needs `isolation: isolate` (or its own stacking context) so `z-index: -1` stays inside it.
- `pointer-events: none` hides it from the adaptive tone estimate, and images are not read either. Put `data-glass-backdrop="dark"` on the container.

## Example

```svelte
<div class="media" data-glass-backdrop="dark">
  <img src={hero} alt="Harbour at dusk" />
  <GlassDimLayer opacity={0.4} />
  <Glass variant="clear" class="caption"><span>Harbour at dusk</span></Glass>
</div>

<style>
  .media { position: relative; isolation: isolate; }
  .media :global(.caption) { position: absolute; inset-inline: 16px; bottom: 16px; }
</style>
```
