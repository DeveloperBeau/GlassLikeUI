<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { ActionSheet, Glass, Menu, MenuItem, MenuSection, MenuSubmenu, Sheet } from '$lib';

	interface Props {
		/** Where the card with the menu sits, from the top of the viewport. */
		cardTop?: number;
		/** Extra rows, to make the menu taller than the room beside its button. */
		extraItems?: number;
	}

	let { cardTop = 40, extraItems = 0 }: Props = $props();
	let sheetOpen = $state(false);
	let actionsOpen = $state(false);
	let actionsOpener = $state<HTMLButtonElement>();
</script>

<div class="stage">
	<div class="card-slot" style:top="{cardTop}px">
		<Glass variant="clear" class="clip-card">
			<p class="card-text">Card text the menu must cover</p>
			<Menu morph>
				{#snippet label()}Options{/snippet}
				{#snippet children()}
					<MenuSection>
						<MenuItem>Show grid</MenuItem>
						<MenuItem>Duplicate</MenuItem>
						<MenuSubmenu label="Sort by">
							<MenuItem>Name</MenuItem>
							<MenuItem>Date</MenuItem>
						</MenuSubmenu>
					</MenuSection>
					<MenuSection>
						<MenuItem destructive>Delete</MenuItem>
					</MenuSection>
					{#if extraItems > 0}
						<MenuSection>
							{#each { length: extraItems }, i (i)}
								<MenuItem>Extra {i + 1}</MenuItem>
							{/each}
						</MenuSection>
					{/if}
				{/snippet}
			</Menu>
		</Glass>
	</div>
	<button type="button" class="open-sheet" onclick={() => (sheetOpen = true)}>Open a sheet</button>
	<button type="button" class="open-actions" bind:this={actionsOpener} onclick={() => (actionsOpen = true)}>Delete</button>
</div>

<ActionSheet
	bind:isOpen={actionsOpen}
	anchor={actionsOpener}
	title="Delete this photo?"
	actions={[{ label: 'Delete Photo', role: 'destructive' }, { label: 'Cancel', role: 'cancel' }]}
/>

<Sheet bind:isOpen={sheetOpen} title="Drag me">
	<p class="sheet-text">Pull up or down and let go.</p>
</Sheet>

<style>
	.stage {
		position: relative;
		height: 2000px;
		background: linear-gradient(#1e3a8a, #831843);
	}

	.card-slot {
		position: absolute;
		left: 20px;
		width: 340px;
	}

	/* The site's demo card: clipped, so a panel left inside it is cut off. */
	.card-slot :global(.clip-card) {
		height: 120px;
		overflow: hidden;
		padding: 16px;
	}

	.open-sheet {
		position: absolute;
		top: 900px;
		left: 20px;
	}

	/* A toolbar button near the bottom right of a phone screen. */
	.open-actions {
		position: fixed;
		bottom: 24px;
		right: 24px;
		width: 60px;
		height: 40px;
	}
</style>
