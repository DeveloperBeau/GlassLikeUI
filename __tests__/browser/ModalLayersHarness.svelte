<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { ActionSheet, Alert, Menu, MenuItem, MenuSection, Popover, Sheet } from '$lib';

	interface Props {
		/** What the card around the Menu and the anchored Popover does to what is inside it. */
		around?: 'plain' | 'overflow' | 'transform';
		/** The page colour behind everything. */
		page?: string;
		/** Clear glass, so the tone of an Alert follows only what is behind it. */
		clearGlass?: boolean;
	}

	let { around = 'plain', page = '#ffffff', clearGlass = false }: Props = $props();
	let alertOpen = $state(false);
	let actionsOpen = $state(false);
	let sheetOpen = $state(false);
	let popoverSheetOpen = $state(false);
	let anchoredOpen = $state(false);
	let picked = $state('');
	let rawDialog = $state<HTMLDialogElement>();
</script>

<div class="stage" style:background={page} style:--glass-sheet-bg={clearGlass ? 'transparent' : undefined}>
	<div class="card {around}">
		<p class="card-text">Card text</p>
		<Menu>
			{#snippet label()}Options{/snippet}
			{#snippet children()}
				<MenuSection>
					<MenuItem onclick={() => (picked = 'grid')}>Show grid</MenuItem>
					<MenuItem>Duplicate</MenuItem>
					<MenuItem>Rename</MenuItem>
					<MenuItem>Move</MenuItem>
				</MenuSection>
				<MenuSection>
					<MenuItem destructive>Delete</MenuItem>
				</MenuSection>
			{/snippet}
		</Menu>
		<Popover bind:isOpen={anchoredOpen} title="Details" compactAdaptation="popover">
			{#snippet label()}Details{/snippet}
			<p>Anchored popover body, tall enough to reach past the card.</p>
			<p>Second line.</p>
			<p>Third line.</p>
		</Popover>
	</div>
	<button type="button" class="behind">Behind</button>
	<button type="button" class="open-alert" onclick={() => (alertOpen = true)}>Alert</button>
	<button type="button" class="open-actions" onclick={() => (actionsOpen = true)}>Actions</button>
	<button type="button" class="open-sheet" onclick={() => (sheetOpen = true)}>Sheet</button>
	<Popover bind:isOpen={popoverSheetOpen} title="As a sheet">
		{#snippet label()}Popover sheet{/snippet}
		<p>On a phone the popover is a sheet.</p>
		<Menu>
			{#snippet label()}Popover options{/snippet}
			{#snippet children()}
				<MenuItem onclick={() => (picked = 'popover item')}>Popover item</MenuItem>
				<MenuItem>Another</MenuItem>
			{/snippet}
		</Menu>
	</Popover>
	<button type="button" class="open-raw" onclick={() => rawDialog?.showModal()}>Raw dialog</button>
	<p class="picked">{picked}</p>
</div>

<Alert
	bind:isOpen={alertOpen}
	title="Delete board?"
	actions={[{ label: 'Cancel', role: 'cancel' }, { label: 'Delete', role: 'destructive' }]}
/>

<ActionSheet
	bind:isOpen={actionsOpen}
	title="Delete this photo?"
	actions={[{ label: 'Delete Photo', role: 'destructive' }, { label: 'Cancel', role: 'cancel' }]}
/>

<Sheet bind:isOpen={sheetOpen} title="Sheet with a menu">
	<div class="in-sheet">
		<Menu>
			{#snippet label()}Sheet options{/snippet}
			{#snippet children()}
				<MenuItem onclick={() => (picked = 'sheet item')}>Sheet item</MenuItem>
				<MenuItem>Another</MenuItem>
			{/snippet}
		</Menu>
	</div>
</Sheet>

<!-- A modal dialog with nothing around the menu that clips it, so the menu
     floats in place inside the dialog. -->
<dialog class="raw" bind:this={rawDialog}>
	<div class="in-raw">
		<Menu>
			{#snippet label()}Raw options{/snippet}
			{#snippet children()}
				<MenuItem onclick={() => (picked = 'raw item')}>Raw item</MenuItem>
				<MenuItem>Another</MenuItem>
				<MenuItem>Third</MenuItem>
				<MenuItem>Fourth</MenuItem>
			{/snippet}
		</Menu>
	</div>
</dialog>

<style>
	.stage {
		position: relative;
		height: 2000px;
		padding-top: 40px;
	}

	.card {
		margin: 0 20px;
		height: 100px;
		padding: 12px;
		border-radius: 16px;
		background: #ddd;
	}

	/* Overflow alone does not clip a panel fixed to the viewport. */
	.card.overflow {
		overflow: hidden;
	}

	/* A transform holds fixed descendants, so a panel left inside is cut off. */
	.card.transform {
		overflow: hidden;
		transform: translateZ(0);
	}

	.raw {
		width: 300px;
		height: 60px;
		padding: 8px;
	}

	.raw::backdrop {
		background: rgba(0, 0, 0, 0.4);
	}
</style>
