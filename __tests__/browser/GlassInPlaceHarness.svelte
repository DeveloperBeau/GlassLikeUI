<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import '$lib/styles/lens.css';
	import { Glass, Menu, MenuItem, MenuSection, Popover } from '$lib';

	interface Props {
		/** Where the first card sits, from the top of the viewport. */
		cardTop?: number;
		/** Draw the cards with the 1.15.0 layering: an isolated surface, the rim on ::after, the content at z-index 2. */
		legacy?: boolean;
		/** Put a stand-in for an in-place panel in the first card, so the glass lets go of its isolation. */
		release?: boolean;
		/** A tint on the first card. */
		tint?: string;
		/** The Menu and Popover inside a modal dialog's glass card. */
		inDialog?: boolean;
	}

	let { cardTop = 60, legacy = false, release = false, tint = '', inDialog = false }: Props = $props();
	let popoverOpen = $state(false);
	let picked = $state('');
	let dialog = $state<HTMLDialogElement>();
</script>

{#snippet menu(name: string)}
	<Menu>
		{#snippet label()}{name}{/snippet}
		{#snippet children()}
			<MenuSection>
				<MenuItem onclick={() => (picked = `${name} grid`)}>Show grid</MenuItem>
				<MenuItem>Duplicate</MenuItem>
				<MenuItem>Rename</MenuItem>
				<MenuItem>Move</MenuItem>
			</MenuSection>
			<MenuSection>
				<MenuItem destructive>Delete</MenuItem>
			</MenuSection>
		{/snippet}
	</Menu>
{/snippet}

<div class="stage" class:legacy-layers={legacy}>
	<header class="fixed-header">Fixed header</header>
	<div class="cards" style:padding-top="{cardTop}px">
		<div class="shot">
			<Glass class="card first-card" {tint}>
				<p class="card-text">Card text the panel must cover</p>
				{@render menu('Options')}
				<Popover bind:isOpen={popoverOpen} title="Details" compactAdaptation="popover">
					{#snippet label()}Details{/snippet}
					<p>Anchored popover body, tall enough to reach past the card.</p>
					<p>Second line.</p>
					<p>Third line.</p>
				</Popover>
				{#if release}<span data-layer="page" hidden></span>{/if}
			</Glass>
		</div>
		<Glass class="card later-card">
			<p class="later-text">A later card, painted after the first</p>
		</Glass>
	</div>
	<nav class="fixed-bar">Fixed bar</nav>
	<button type="button" class="open-dialog" onclick={() => dialog?.showModal()}>Open dialog</button>
	<p class="picked">{picked}</p>
</div>

<dialog class="modal" bind:this={dialog}>
	{#if inDialog}
		<Glass class="card dialog-card">
			{@render menu('Dialog options')}
		</Glass>
	{/if}
</dialog>

<style>
	.stage {
		position: relative;
		min-height: 1600px;
		background: linear-gradient(135deg, #1e3a8a, #f59e0b 50%, #831843);
	}

	.cards {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding-left: 20px;
		padding-right: 20px;
	}

	.shot {
		padding: 24px;
		margin: -24px;
	}

	/* A clipped card, too short for the panel, so a panel left inside it is cut off. */
	.cards :global(.card) {
		height: 110px;
		overflow: hidden;
		padding: 12px;
	}

	.fixed-header,
	.fixed-bar {
		position: fixed;
		left: 0;
		right: 0;
		z-index: 50;
		background: #0b6e4f;
		color: #fff;
	}

	.fixed-header {
		top: 0;
		height: 40px;
	}

	.fixed-bar {
		bottom: 0;
		height: 300px;
	}

	.open-dialog {
		position: absolute;
		top: 700px;
		left: 20px;
	}

	.modal {
		width: 340px;
		height: 160px;
		padding: 8px;
	}

	/* The 1.15.0 layering, for the pixel comparison: the surface isolated, the
	   lens rim and sheen on ::after at z-index 1, the content at z-index 2. */
	.legacy-layers :global(.glass-surface.card) {
		isolation: isolate;
	}
	.legacy-layers :global(.glass-surface.card > .glass-rim) {
		display: none;
	}
	.legacy-layers :global(.glass-surface.card::after) {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 1;
		border-radius: inherit;
		pointer-events: none;
		border: var(--glass-border-width) solid var(--glass-border);
		box-shadow:
			inset 0 0 0 0.5px var(--glass-highlight),
			inset 0 0 10px 0 rgba(255, 255, 255, 0.06);
		background: linear-gradient(
			var(--glass-highlight-angle),
			rgba(255, 255, 255, calc(0.05 * var(--glass-motion-enabled))) 0%,
			transparent 40%,
			transparent 60%,
			rgba(0, 0, 0, calc(0.03 * var(--glass-motion-enabled))) 100%
		);
	}
	.legacy-layers :global(.glass-surface.card > .glass-content) {
		z-index: 2;
		isolation: auto;
	}
	:global(:where([data-reduced-transparency='true'])) .legacy-layers :global(.glass-surface.card:not(.has-tint)::before) {
		content: none;
	}
	:global(:where([data-reduced-transparency='true'])) .legacy-layers :global(.glass-surface.card.has-tint::before) {
		background: var(--glass-surface-bg);
	}
	:global(:where([data-reduced-transparency='true'])) .legacy-layers :global(.glass-surface.card::after) {
		background: none;
		box-shadow: inset 0 0 0 0.5px var(--glass-highlight);
	}
</style>
