<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { Button, DisclosureGroup, Glass, GlassCard, GlassDimLayer, GlassSection, Menu, MenuItem, MenuSection, Popover, SegmentedControl, Slider, Toolbar, ToolbarItemGroup } from '$lib';
	import Glass115 from './glass115/Glass.svelte';

	/** What the first card holds beside its Menu and Popover, at its top right. */
	type Extra = 'none' | 'below' | 'dim' | 'blend' | 'badge' | 'zero';

	interface Props {
		/** Where the first card sits, from the top of the viewport. */
		cardTop?: number;
		/** Draw the cards with the 1.15.0 Glass, unchanged but for its import paths (see glass115/). */
		legacy?: boolean;
		/** Put a stand-in for an in-place panel in the first card, so the glass lets go of its isolation. */
		release?: boolean;
		/** A tint on the first card. */
		tint?: string;
		/** The Menu and Popover inside a modal dialog's glass card. */
		inDialog?: boolean;
		extra?: Extra;
		/** An earlier sticky header at z-index 1, under the fixed one. */
		sticky?: boolean;
		/** A library control in the first card, which keeps its own z-index to itself. */
		part?: 'none' | 'button' | 'slider' | 'disclosure' | 'segmented';
		/** Opt the first card, and the dialog's card, in to floating a panel in place. */
		floatInPlace?: boolean;
		/** Make the first card interactive. */
		interactive?: boolean;
		/** A card inside a card, with a Menu in the inner one: which of the two opt in. */
		nested?: 'none' | 'both' | 'inner';
		/** A library component that draws a Glass surface, with a Menu inside. */
		host?: 'none' | 'card' | 'section' | 'toolbar';
		/** Pass floatInPlace to that component. */
		hostFloat?: boolean;
	}

	let {
		cardTop = 60,
		legacy = false,
		release = false,
		tint = '',
		inDialog = false,
		extra = 'none',
		sticky = false,
		part = 'none',
		floatInPlace = false,
		interactive = false,
		nested = 'none',
		host = 'none',
		hostFloat = false
	}: Props = $props();
	let loading = $state(false);
	let level = $state(40);
	let segment = $state('a');
	let popoverOpen = $state(false);
	let showMenu = $state(true);
	let picked = $state('');
	let dialog = $state<HTMLDialogElement>();
	const Card = $derived(legacy ? Glass115 : Glass);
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

<div class="stage">
	<header class="fixed-header">Fixed header</header>
	<div class="cards" style:padding-top="{cardTop}px">
		{#if sticky}<div class="sticky-header">Sticky header</div>{/if}
		<div class="shot">
			<Card class="card first-card" {tint} {floatInPlace} {interactive}>
				<p class="card-text">Card text the panel must cover</p>
				{#if showMenu}{@render menu('Options')}{/if}
				<Popover bind:isOpen={popoverOpen} title="Details" compactAdaptation="popover">
					{#snippet label()}Details{/snippet}
					<p>Anchored popover body, tall enough to reach past the card.</p>
					<p>Second line.</p>
					<p>Third line.</p>
				</Popover>
				{#if extra === 'below'}<div class="probe below"></div>{/if}
				{#if extra === 'zero'}<div class="probe zero"></div>{/if}
				{#if extra === 'blend'}<div class="probe blend"></div>{/if}
				{#if extra === 'badge'}<div class="probe badge">3</div>{/if}
				{#if extra === 'dim'}<GlassDimLayer opacity={0.6} gradient={false} />{/if}
				{#if part !== 'none'}
					<div class="part">
						{#if part === 'button'}<Button {loading} variant="filled">Save</Button>{/if}
						{#if part === 'slider'}<Slider label="Level" bind:value={level} />{/if}
						{#if part === 'disclosure'}<DisclosureGroup title="More"><p>Inside</p></DisclosureGroup>{/if}
						{#if part === 'segmented'}
							<SegmentedControl
								label="View"
								segments={[{ value: 'a', label: 'Day' }, { value: 'b', label: 'Week' }, { value: 'c', label: 'Month' }]}
								bind:value={segment}
							/>
						{/if}
					</div>
				{/if}
				<div class="probe-area" aria-hidden="true"></div>
				{#if release}<span data-layer="page" hidden></span>{/if}
			</Card>
		</div>
		<Card class="card later-card">
			<p class="later-text">A later card, painted after the first</p>
		</Card>
		{#if host === 'card'}
			<GlassCard class="host" floatInPlace={hostFloat} padding="sm">{@render menu('Host options')}</GlassCard>
		{:else if host === 'section'}
			<GlassSection class="host" floatInPlace={hostFloat}>{@render menu('Host options')}</GlassSection>
		{:else if host === 'toolbar'}
			<Toolbar label="Tools">
				<ToolbarItemGroup floatInPlace={hostFloat}>{@render menu('Host options')}</ToolbarItemGroup>
			</Toolbar>
		{/if}
		{#if host !== 'none'}
			<Glass class="card after-host">
				<p>After the host</p>
			</Glass>
		{/if}
		{#if nested !== 'none'}
			<Glass class="outer-card" floatInPlace={nested === 'both'} padding="sm">
				<Glass class="inner-card" floatInPlace padding="sm">
					{@render menu('Nested options')}
				</Glass>
			</Glass>
			<Glass class="card after-nested">
				<p>After the nested cards</p>
			</Glass>
		{/if}
	</div>
	<nav class="fixed-bar">Fixed bar</nav>
	<button type="button" class="open-dialog" onclick={() => dialog?.showModal()}>Open dialog</button>
	<button type="button" class="remove-menu" onclick={() => (showMenu = false)}>Remove menu</button>
	<button type="button" class="toggle-loading" onclick={() => (loading = !loading)}>Toggle loading</button>
	<p class="picked">{picked}</p>
</div>

<dialog class="modal" bind:this={dialog}>
	{#if inDialog}
		<Glass class="card dialog-card" {floatInPlace}>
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

	/* Painted before the cards, at the z-index a card's badge also has. */
	.sticky-header {
		position: sticky;
		top: 40px;
		z-index: 1;
		height: 40px;
		background: #334155;
		color: #fff;
	}

	/* At the top right of the first card, where neither panel reaches. */
	.probe,
	.probe-area {
		position: absolute;
		top: 4px;
		right: 4px;
		width: 28px;
		height: 22px;
	}

	.probe-area {
		pointer-events: none;
	}

	.probe.below {
		z-index: -1;
		background: #dc2626;
	}

	.probe.zero {
		z-index: 0;
		background: #dc2626;
	}

	.probe.blend {
		background: #ffffff;
		mix-blend-mode: difference;
	}

	.probe.badge {
		z-index: 1;
		background: #f97316;
		color: #fff;
		border-radius: 11px;
		font-size: 12px;
		text-align: center;
	}

	/* A card holding a control grows to fit it. */
	.cards :global(.card:has(.part)) {
		height: auto;
	}

	.open-dialog {
		position: absolute;
		top: 700px;
		left: 20px;
	}

	.remove-menu {
		position: absolute;
		top: 700px;
		left: 160px;
	}

	.modal {
		width: 340px;
		height: 160px;
		padding: 8px;
	}
</style>
