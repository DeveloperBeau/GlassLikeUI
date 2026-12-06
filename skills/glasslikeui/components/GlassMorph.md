# GlassMorph

Tags a subtree with `view-transition-name: glass-<id>` so a View Transition morphs it between states, like a SwiftUI `matchedGeometryEffect`.

## Props

- `id` (`string`), required.
- `children` (`Snippet`), required.
- `tag` (`'div' | 'span' | 'section'`), default `'div'`.
- `class` (`string`), default `''`.

## Behaviour

Wrap the state change in `withGlassTransition()`. It runs the update with no transition, and returns `{ supported: false }`, where View Transitions are missing or reduced motion is on. Each `id` must be unique on the page at a time.

## Example

```svelte
<script lang="ts">
  import { GlassMorph, Glass, Button, withGlassTransition } from 'glasslikeui';
  let expanded = $state(false);
</script>

<GlassMorph id="player">
  <Glass shape={expanded ? 'rect' : 'capsule'}><span>Player</span></Glass>
</GlassMorph>
<Button type="button" onclick={() => withGlassTransition(() => { expanded = !expanded; })}>Toggle</Button>
```
