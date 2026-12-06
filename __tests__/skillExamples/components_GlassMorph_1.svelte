<!-- Generated from skills/glasslikeui/components/GlassMorph.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
  import { GlassMorph, Glass, Button, withGlassTransition } from '../../src/lib';
  let expanded = $state(false);
</script>

<GlassMorph id="player">
  <Glass shape={expanded ? 'rect' : 'capsule'}><span>Player</span></Glass>
</GlassMorph>
<Button type="button" onclick={() => withGlassTransition(() => { expanded = !expanded; })}>Toggle</Button>
