<script lang="ts">
	import { ProgressView } from '$lib';
	import type { ComponentProps } from 'svelte';

	type Props = Omit<ComponentProps<typeof ProgressView>, 'children'> & { customLabel?: string };

	let { customLabel, ...rest }: Props = $props();
</script>

{#if customLabel}
	<ProgressView {...rest}>
		{#snippet children()}<strong>{customLabel}</strong>{/snippet}
	</ProgressView>
{:else}
	<ProgressView {...rest} />
{/if}
