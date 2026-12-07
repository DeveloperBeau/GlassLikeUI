<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { List, ListRow, ScrollView } from '$lib';

	interface Props {
		/** Called when a pull refreshes. */
		onRefresh?: () => void | Promise<void>;
		/** Called with the name of the control that ran. */
		onAction?: (name: string) => void;
	}

	let { onRefresh = () => {}, onAction = () => {} }: Props = $props();
</script>

<!-- A refreshable list with a horizontal carousel, an inner vertical scroller
     and a text area at its top, as an app's feed has. -->
<ScrollView class="nested-scroller" {onRefresh}>
	<div class="carousel">
		{#each { length: 10 }, i (i)}<div class="card">Card {i + 1}</div>{/each}
	</div>
	<div class="inner">
		{#each { length: 40 }, i (i)}<p class="line">Inner {i + 1}</p>{/each}
	</div>
	<textarea class="notes" rows="4">{Array.from({ length: 40 }, (_, i) => `Note ${i + 1}`).join('\n')}</textarea>
	{#each { length: 40 }, i (i)}<p class="line">Row {i + 1}</p>{/each}
</ScrollView>

<ScrollView class="sideways" axis="horizontal" {onRefresh}>
	{#each { length: 10 }, i (i)}<div class="card">Page {i + 1}</div>{/each}
</ScrollView>

<!-- A list wider than the viewport, in a sideways scroller. -->
<div class="wide-scroller">
	<div class="wide">
		<List>
			<ListRow onclick={() => onAction('wide-row')}>
				Wide row
				{#snippet trailingSwipeActions()}
					<button type="button" class="wide-archive" onclick={() => onAction('archive')}>Archive</button>
					<button type="button" class="wide-delete" onclick={() => onAction('delete')}>Delete</button>
				{/snippet}
			</ListRow>
		</List>
	</div>
</div>

<!-- A list in a narrow column beside another control, as in a split view. -->
<div class="split">
	<div class="column">
		<List>
			<ListRow onclick={() => onAction('row')}>
				Narrow row
				{#snippet leadingSwipeActions()}
					<button type="button" class="narrow-pin" onclick={() => onAction('pin')}>Pin</button>
				{/snippet}
				{#snippet trailingSwipeActions()}
					<button type="button" class="narrow-archive" onclick={() => onAction('archive')}>Archive</button>
					<button type="button" class="narrow-delete" onclick={() => onAction('delete')}>Delete</button>
				{/snippet}
			</ListRow>
		</List>
	</div>
	<div class="detail">
		<button type="button" class="neighbour" onclick={() => onAction('neighbour')}>Neighbour</button>
	</div>
</div>

<style>
	:global(.nested-scroller) {
		position: relative;
		height: 400px;
	}

	:global(.sideways) {
		height: 100px;
	}

	.carousel {
		display: flex;
		gap: 8px;
		height: 100px;
		overflow-x: auto;
	}

	.card {
		flex: 0 0 200px;
		background: #ccc;
	}

	.inner {
		height: 150px;
		overflow-y: auto;
		background: #eee;
	}

	.notes {
		display: block;
		width: 300px;
		height: 100px;
	}

	.line {
		margin: 0;
		padding: 12px;
	}

	.wide-scroller {
		width: 390px;
		overflow-x: auto;
	}

	.wide {
		width: 1000px;
	}

	.split {
		display: flex;
		width: 390px;
	}

	.column {
		width: 200px;
	}

	.detail {
		flex: 1;
	}

	.neighbour {
		width: 100%;
		height: 80px;
	}
</style>
