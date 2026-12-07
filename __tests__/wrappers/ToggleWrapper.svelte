<script lang="ts">
	import Toggle from '$lib/components/interactive/Toggle.svelte';
	import { untrack } from 'svelte';

	interface Props {
		label?: string;
		initial?: boolean;
		disabled?: boolean;
		knob?: 'solid' | 'glass';
		appearance?: 'glass' | 'classic';
		onchange?: (checked: boolean) => void;
		class?: string;
	}

	let {
		label = 'Wi-Fi',
		initial = false,
		disabled = false,
		knob,
		appearance,
		onchange,
		class: className = ''
	}: Props = $props();

	// Held here so the test can observe the two-way binding, not just the DOM.
	let checked = $state(untrack(() => initial));

	// Spread conditionally so an omitted prop stays omitted.
	const rest = $derived({
		...(knob === undefined ? {} : { knob }),
		...(appearance === undefined ? {} : { appearance })
	});
</script>

<Toggle bind:checked {label} {disabled} {onchange} {...rest} class={className} />
<span data-testid="bound-value">{String(checked)}</span>
