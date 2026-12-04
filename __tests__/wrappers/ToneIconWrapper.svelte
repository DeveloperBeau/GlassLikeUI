<script lang="ts">
	import { Glass, IconButton, SymbolImage } from '$lib';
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
