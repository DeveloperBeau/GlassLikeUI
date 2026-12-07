<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { ActionSheet, Alert, Button, Glass, IconButton, List, ListRow, Popover, Sheet } from '$lib';

	interface Props {
		/** Which floating surface to show. */
		scene: 'sheet' | 'sheet-flush' | 'sheet-nonmodal' | 'action-sheet' | 'action-sheet-anchored' | 'alert' | 'popover' | 'glass-in-glass' | 'buttons' | 'swipe' | 'tone' | 'two-sheets' | 'trap-radios' | 'trap-details' | 'trap-shadow' | 'trap-scroller';
	}

	let { scene }: Props = $props();
	let open = $state(true);
	// The second sheet opens from the first, after it is up, as a page would.
	let second = $state(false);
	$effect(() => {
		if (scene !== 'two-sheets') return;
		const timer = setTimeout(() => (second = true), 600);
		return () => clearTimeout(timer);
	});
	if (typeof customElements !== 'undefined' && !customElements.get('x-shadow-pair')) {
		customElements.define(
			'x-shadow-pair',
			class extends HTMLElement {
				constructor() {
					super();
					this.attachShadow({ mode: 'open' }).innerHTML = '<button class="s1">S1</button><button class="s2">S2</button>';
				}
			}
		);
	}
	let anchor = $state<HTMLElement | null>(null);
	const actions = [
		{ label: 'Delete', role: 'destructive' as const },
		{ label: 'Duplicate' },
		{ label: 'Cancel', role: 'cancel' as const }
	];
</script>

<div class="stage">
	<button type="button" class="opener" bind:this={anchor}>Opener</button>
	<p class="page-text">Page text behind the glass</p>

	{#if scene === 'sheet' || scene === 'sheet-flush' || scene === 'sheet-nonmodal'}
		<!-- The sheet is mounted after the stage, below. -->
	{:else if scene === 'action-sheet' || scene === 'action-sheet-anchored'}
		{#if anchor}
			<ActionSheet bind:isOpen={open} title="Photo" {actions} anchor={scene === 'action-sheet-anchored' ? anchor : null} />
		{/if}
	{:else if scene === 'alert'}
		<Alert bind:isOpen={open} title="Alert" message="Message" actions={[{ label: 'OK' }]} />
	{:else if scene === 'popover'}
		{#if anchor}
			<Popover bind:isOpen={open} {anchor} title="Popover"><p>Popover body</p><button type="button" class="in-popover">In the popover</button></Popover>
		{/if}
	{:else if scene === 'glass-in-glass'}
		<Glass class="outer-glass" padding="lg">
			<p>Outer</p>
			<Glass class="inner-glass"><span>Inner</span></Glass>
		</Glass>
	{:else if scene === 'buttons'}
		<Button variant="glass" class="probe">Glass</Button>
		<Button variant="glassProminent" class="probe">Prominent</Button>
		<IconButton variant="glass" label="Close" class="probe">x</IconButton>
		<IconButton variant="glassProminent" label="Add" class="probe">+</IconButton>
	{:else if scene === 'tone'}
		<div class="tone-stage">
			<Glass tone="auto" class="tone-glass"><span class="tone-title">Over a light backdrop</span></Glass>
		</div>
	{:else if scene === 'swipe'}
		<button type="button" class="before-list">Before</button>
		<List>
			<ListRow onclick={() => {}} class="swipe-row-main">
				Inbox
				{#snippet leadingSwipeActions()}
					<Button variant="filled" class="unread">Unread</Button>
				{/snippet}
				{#snippet trailingSwipeActions()}
					<Button variant="filled" class="pin">Pin</Button>
					<Button variant="filled" role="destructive" class="delete">Delete</Button>
				{/snippet}
			</ListRow>
		</List>
		<button type="button" class="after-list">After</button>
	{/if}
</div>

{#if scene === 'two-sheets'}
	<Sheet bind:isOpen={open} title="A" detents={['large']} initialDetent="large" class="sheet-a"><p>A body</p></Sheet>
	<Sheet bind:isOpen={second} title="B" detents={['medium']} class="sheet-b"><p>B body</p><button type="button" class="b1">B one</button><button type="button" class="b2">B two</button></Sheet>
{:else if scene.startsWith('trap-')}
	<Sheet bind:isOpen={open} title="Trap" showHandle={false}>
		{#if scene === 'trap-radios'}
			<button type="button" class="before">before</button>
			<label><input type="radio" name="g" class="r1" checked />1</label>
			<label><input type="radio" name="g" class="r2" />2</label>
			<label><input type="radio" name="g" class="r3" />3</label>
			<button type="button" class="after">after</button>
		{:else if scene === 'trap-details'}
			<details><summary class="sum">More</summary><button type="button" class="hid">hidden</button></details>
			<button type="button" class="after">after</button>
			<button type="button" class="last">last</button>
		{:else if scene === 'trap-shadow'}
			<button type="button" class="before">before</button>
			<x-shadow-pair class="host"></x-shadow-pair>
			<button type="button" class="after">after</button>
		{:else}
			<button type="button" class="before">before</button>
			<div class="scroller" style="height: 60px; overflow: auto"><p style="height: 400px">Long text with no controls</p></div>
			<button type="button" class="after">after</button>
		{/if}
	</Sheet>
{:else if scene === 'sheet' || scene === 'sheet-flush' || scene === 'sheet-nonmodal'}
	<Sheet bind:isOpen={open} title="Sheet" inset={scene !== 'sheet-flush'} modal={scene !== 'sheet-nonmodal'}>
		<p class="sheet-text">Body</p>
		<Button variant="glass" class="in-sheet">In the sheet</Button>
	</Sheet>
{/if}

<style>
	.stage {
		position: relative;
		min-height: 900px;
		padding: 16px;
		background: repeating-linear-gradient(90deg, #000 0 3px, #fff 3px 6px);
	}

	/* A light backdrop, solid so the painted colour is known exactly. */
	.tone-stage {
		padding: 24px;
		background: #e9ebee;
	}

	.page-text {
		color: #e11;
		background: #ff0;
		font-weight: 700;
	}
</style>
