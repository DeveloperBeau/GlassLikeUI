<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { List, ListRow, ScrollView, Slider } from '$lib';

	interface Props {
		/** Called when a pull refreshes. */
		onRefresh?: () => void | Promise<void>;
		/** Called with the name of the swipe action or row that ran. */
		onAction?: (name: string) => void;
	}

	let { onRefresh = () => {}, onAction = () => {} }: Props = $props();
</script>

<ScrollView class="refresh-scroller" {onRefresh}>
	{#each { length: 40 }, i (i)}
		<p class="refresh-row">Row {i + 1}</p>
	{/each}
</ScrollView>

<List class="swipe-list">
	<ListRow onclick={() => onAction('row')}>
		Message from Ada
		{#snippet leadingSwipeActions()}
			<button type="button" class="pin" onclick={() => onAction('pin')}>Pin</button>
		{/snippet}
		{#snippet trailingSwipeActions()}
			<button type="button" class="archive" onclick={() => onAction('archive')}>Archive</button>
			<button type="button" class="delete" onclick={() => onAction('delete')}>Delete</button>
		{/snippet}
	</ListRow>
</List>

<div class="slider-slot">
	<Slider label="Balance" value={75} step={25} ticks neutralValue={50} />
</div>

<style>
	.slider-slot {
		width: 300px;
		padding: 20px;
	}

	:global(.refresh-scroller) {
		position: relative;
		height: 400px;
	}

	.refresh-row {
		margin: 0;
		padding: 12px 16px;
	}
</style>
