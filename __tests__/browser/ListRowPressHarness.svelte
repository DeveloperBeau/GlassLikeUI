<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { Button, Glass, List, ListRow } from '$lib';

	interface Props {
		scene: 'rows' | 'late-delete';
	}

	let { scene }: Props = $props();
	let rowClicks = $state(0);
	let trailingClicks = $state(0);
	let editing = $state(false);

	export function edit() {
		editing = true;
	}
</script>

<div class="press-page" data-row-clicks={rowClicks} data-trailing-clicks={trailingClicks}>
	{#if scene === 'rows'}
		<List style="plain">
			<ListRow onclick={() => rowClicks++} class="press-button-row">Button row</ListRow>
			<ListRow href="#row" class="press-link-row">Link row</ListRow>
			<ListRow interactive class="press-div-row">
				Row with a control
				{#snippet trailing()}<Button variant="plain" class="press-trailing" onclick={() => trailingClicks++}>Edit</Button>{/snippet}
			</ListRow>
			<ListRow onclick={() => rowClicks++} class="press-swipe-row">
				Swipe me
				{#snippet trailingSwipeActions()}<button type="button">Delete</button>{/snippet}
			</ListRow>
		</List>
	{:else}
		<!-- A fixed size, so adding the button does not resize the glass, which
		     would have it measured again anyway. -->
		<Glass class="late-glass" padding="md">
			{#if editing}<Button variant="plain" buttonRole="destructive" class="late-delete">Delete</Button>{/if}
		</Glass>
	{/if}
</div>

<style>
	.press-page {
		padding: 80px 0 16px;
		min-height: 900px;
	}

	:global(.press-trailing) {
		width: 60px;
	}

	.press-page :global(.late-glass) {
		width: 300px;
		height: 120px;
		box-sizing: border-box;
	}
</style>
