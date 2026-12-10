<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { Toggle } from '$lib';

	interface Props {
		/** Where the switch under test starts. */
		initial?: boolean;
		/** The text direction of the switches. */
		dir?: 'ltr' | 'rtl';
		/** Called with each value the switch commits. */
		onchange?: (checked: boolean) => void;
	}

	let { initial = false, dir = 'ltr', onchange = () => {} }: Props = $props();
	// svelte-ignore state_referenced_locally
	let checked = $state(initial);
	// Flipped by the test mid-drag, through the checkbox below.
	let disabled = $state(false);
</script>

<div class="drag-stage" {dir}>
	<div class="subject"><Toggle label="Wi-Fi" bind:checked {disabled} {onchange} /></div>
	<!-- Switches at rest, whose track and knob colours the dragged one must match. -->
	<div class="ref-off"><Toggle label="Off" checked={false} /></div>
	<div class="ref-on"><Toggle label="On" checked={true} /></div>
	<output class="bound">{checked}</output>
	<input class="disable-subject" type="checkbox" aria-label="Disable the switch" bind:checked={disabled} />
</div>

<style>
	.drag-stage {
		display: flex;
		flex-direction: column;
		gap: 16px;
		width: 240px;
		padding: 24px;
	}
</style>
