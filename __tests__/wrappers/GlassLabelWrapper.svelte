<script lang="ts">
	import Glass from '$lib/components/glass/Glass.svelte';
	import type { GlassShape } from '$lib/constants/shapes';

	interface Props {
		shape?: GlassShape;
		/** Which child to render inside the glass. */
		child?: 'span' | 'div' | 'text' | 'two';
	}

	let { shape = 'rect', child = 'span' }: Props = $props();
</script>

<Glass variant="clear" intensity="prominent" {shape} padding="md" class="shape shape-{shape}">
	{#snippet children()}
		{#if child === 'span'}
			<span class="shape-label">Label</span>
		{:else if child === 'div'}
			<div class="shape-label">Label</div>
		{:else if child === 'two'}
			<span class="shape-label">One</span><span class="second">Two</span>
		{:else}
			Label
		{/if}
	{/snippet}
</Glass>
