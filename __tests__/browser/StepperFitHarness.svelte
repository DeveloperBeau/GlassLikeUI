<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { Stepper } from '$lib';

	interface Props {
		/** Turns the count into the text shown, as a page does. */
		valueText: (value: number) => string;
		/** The visible label. */
		label?: string;
	}

	let { valueText, label = 'Number of guests' }: Props = $props();
	let guests = $state(2);
</script>

<!-- A form row as wide as a phone, less the usual 16px margins. -->
<div class="row">
	<Stepper {label} bind:value={guests} min={1} max={12} {valueText} class="fit-stepper" />
</div>

<style>
	.row {
		box-sizing: border-box;
		width: 100%;
		padding: 0 16px;
	}

	.row :global(.fit-stepper) {
		width: 100%;
	}
</style>
