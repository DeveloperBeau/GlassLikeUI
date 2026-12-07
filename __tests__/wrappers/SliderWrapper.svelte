<script lang="ts">
	import Slider from '$lib/components/interactive/Slider.svelte';
	import { untrack } from 'svelte';

	interface Props {
		initial?: number | undefined;
		min?: number;
		max?: number;
		step?: number;
		label?: string;
		valueText?: (value: number) => string;
		disabled?: boolean;
		dir?: 'ltr' | 'rtl';
		oninput?: (value: number) => void;
		onchange?: (value: number) => void;
		ticks?: boolean | readonly number[];
		neutralValue?: number;
		class?: string;
	}

	let {
		initial = 40,
		min = 0,
		max = 100,
		step = 1,
		label = 'Volume',
		valueText,
		disabled = false,
		dir = 'ltr',
		oninput,
		onchange,
		ticks,
		neutralValue,
		class: className = ''
	}: Props = $props();

	// Held here so the test can observe the two-way binding, not just the DOM.
	let value = $state(untrack(() => initial));

	// Spread conditionally so an omitted prop stays omitted.
	const rest = $derived({
		...(oninput === undefined ? {} : { oninput }),
		...(onchange === undefined ? {} : { onchange }),
		...(valueText === undefined ? {} : { valueText }),
		...(ticks === undefined ? {} : { ticks }),
		...(neutralValue === undefined ? {} : { neutralValue })
	});
</script>

<div {dir}>
	<Slider bind:value {min} {max} {step} {label} {disabled} {...rest} class={className} />
</div>
<span data-testid="bound-value">{String(value)}</span>
<button type="button" data-testid="set-75" onclick={() => (value = 75)}>set</button>
