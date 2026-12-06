<!-- Generated from skills/glasslikeui/adaptive-tone.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { refreshAdaptiveTone } from '../../src/lib';
  let slide = $state(0);
  async function next() {
    slide += 1;
    await tick();
    refreshAdaptiveTone(); // the backdrop behind the fixed bar changed
  }
</script>

<button type="button" onclick={next}>Next slide {slide}</button>
