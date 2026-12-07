<script lang="ts">
	import Sheet from '$lib/components/glass/Sheet.svelte';

	interface Props {
		isOpen?: boolean;
		title?: string;
		count?: number;
		onPick?: () => void;
	}

	let { isOpen = $bindable(true), title = 'Options', count = 2, onPick }: Props = $props();
</script>

<Sheet bind:isOpen {title}>
	{#snippet children()}
		{#each Array.from({ length: count }, (_, i) => i) as i (i)}
			<button type="button" class="pick" onclick={() => onPick?.()}>Pick {i}</button>
		{/each}
	{/snippet}
</Sheet>
