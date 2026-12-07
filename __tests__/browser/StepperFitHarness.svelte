<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { Stepper } from '$lib';

	interface Props {
		/** Turns the count into the text shown, as a page does. */
		valueText: (value: number) => string;
		/** The visible label. */
		label?: string;
		/** Stretches the stepper across the row. Unset, it is as wide as its content, as by default. */
		fill?: boolean;
		/** The writing direction of the row. */
		dir?: 'ltr' | 'rtl';
	}

	let { valueText, label = 'Number of guests', fill = false, dir = 'ltr' }: Props = $props();
	let guests = $state(2);
</script>

<!-- A form row as wide as a phone, less the usual 16px margins. -->
<div class="row" class:fill {dir}>
	<Stepper {label} bind:value={guests} min={1} max={12} {valueText} class="fit-stepper" />
</div>

<style>
	.row {
		box-sizing: border-box;
		width: 100%;
		padding: 0 16px;
	}

	.row.fill :global(.fit-stepper) {
		width: 100%;
	}
</style>
