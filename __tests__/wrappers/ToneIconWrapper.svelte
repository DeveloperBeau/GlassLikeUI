<script lang="ts">
	import Glass from '$lib/components/glass/Glass.svelte';
	import IconButton from '$lib/components/interactive/IconButton.svelte';
	import SymbolImage from '$lib/components/media/SymbolImage.svelte';
</script>

<Glass tone="light">
	{#snippet children()}
		<IconButton variant="glass" label="Share">
			{#snippet children()}<SymbolImage name="square.and.arrow.up" />{/snippet}
		</IconButton>
		<IconButton variant="plain" label="Add">
			{#snippet children()}<SymbolImage name="plus" />{/snippet}
		</IconButton>
	{/snippet}
</Glass>
