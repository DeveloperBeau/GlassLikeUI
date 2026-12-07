<script lang="ts">
	import Popover from '$lib/components/glass/Popover.svelte';

	interface Props {
		title?: string;
		withLabel?: boolean;
		compactAdaptation?: 'sheet' | 'popover';
		onClose?: () => void;
		isOpen?: boolean;
	}

	let {
		title,
		withLabel = true,
		compactAdaptation = 'sheet',
		onClose,
		isOpen = $bindable(false)
	}: Props = $props();
	let anchorEl = $state<HTMLButtonElement>();
</script>

<button type="button" bind:this={anchorEl} onclick={() => (isOpen = true)}>Own anchor</button>
{#if withLabel}
	<Popover bind:isOpen {title} {compactAdaptation} {onClose}>
		{#snippet label()}Details{/snippet}
		<p>Body text</p>
		<button type="button">Inner action</button>
		<button type="button">Second action</button>
	</Popover>
{:else}
	<Popover bind:isOpen anchor={anchorEl} {title} {compactAdaptation} {onClose}>
		<p>No focusable content</p>
	</Popover>
{/if}
<button type="button">Outside</button>
