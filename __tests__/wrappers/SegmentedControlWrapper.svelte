<script lang="ts">
	import SegmentedControl from '$lib/components/interactive/SegmentedControl.svelte';
	import type { Segment } from '$lib/components/interactive/Segment';
	import { untrack } from 'svelte';

	interface Props {
		segments?: Segment[];
		initial?: string | undefined;
		label?: string;
		disabled?: boolean;
		dir?: 'ltr' | 'rtl';
		withIcon?: boolean;
		onchange?: (value: string) => void;
		class?: string;
	}

	let {
		segments,
		initial = 'day',
		label = 'Range',
		disabled = false,
		dir = 'ltr',
		withIcon = false,
		onchange,
		class: className = ''
	}: Props = $props();

	// Held here so the test can observe the two-way binding, not just the DOM.
	let value = $state(untrack(() => initial));

	const list = $derived(
		segments ?? [
			{ value: 'day', label: 'Day' },
			{ value: 'week', label: 'Week' },
			{ value: 'month', label: 'Month', ...(withIcon ? { icon: iconSnippet, hidesLabel: true } : {}) }
		]
	);

	// Spread conditionally so an omitted prop stays omitted.
	const rest = $derived(onchange === undefined ? {} : { onchange });
</script>

{#snippet iconSnippet()}
	<i data-testid="segment-icon">*</i>
{/snippet}

<div {dir}>
	<SegmentedControl segments={list} bind:value {label} {disabled} {...rest} class={className} />
</div>
<span data-testid="bound-value">{String(value)}</span>
<button type="button" data-testid="set-week" onclick={() => (value = 'week')}>set</button>
