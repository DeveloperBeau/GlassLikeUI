<script lang="ts">
	import Sheet from '$lib/components/glass/Sheet.svelte';
	import { onMount } from 'svelte';

	let isOpen = $state(true);
	let input = $state<HTMLInputElement | undefined>();

	onMount(() => input?.focus());
</script>

<Sheet bind:isOpen title="Search">
	{#snippet children()}
		<input bind:this={input} aria-label="Query" />
	{/snippet}
</Sheet>
