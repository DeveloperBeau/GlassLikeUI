<!-- Generated from skills/glasslikeui/components/GlassSection.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { GlassSection, Slider } from '../../src/lib';
	let volume = $state(40);
</script>

<GlassSection title="Display" subtitle="Brightness and appearance">
  <Slider label="Brightness" bind:value={volume} />
</GlassSection>
