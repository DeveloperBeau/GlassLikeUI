<!-- Generated from skills/glasslikeui/adaptive-tone.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Glass } from '../../src/lib';
</script>

<!-- Incorrect: unreadable when the backdrop turns light -->
<Glass><h2 style="color: white">Now playing</h2></Glass>

<!-- Correct: inherits the tone -->
<Glass><h2>Now playing</h2><p class="caption">Album</p></Glass>

<style>
  .caption { color: var(--glass-fg-secondary, var(--color-text-secondary)); }
</style>
