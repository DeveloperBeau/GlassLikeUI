<!-- Generated from skills/glasslikeui/components/Stepper.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Stepper } from '../../src/lib';
	let guests = $state(2);
</script>

<Stepper label="Guests" bind:value={guests} min={1} max={12} valueText={(n) => `${n} guests`} />
