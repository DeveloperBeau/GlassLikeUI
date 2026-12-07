<!-- Generated from skills/glasslikeui/components/Slider.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Slider } from '../../src/lib';
	let volume = $state(40);
	let balance = $state(0);
</script>

<Slider label="Volume" bind:value={volume} min={0} max={100} step={5} valueText={(v) => `${v} percent`} />
<Slider label="Balance" bind:value={balance} min={-50} max={50} step={10} ticks neutralValue={0} />
