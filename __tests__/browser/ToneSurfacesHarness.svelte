<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { Alert, NavigationBar, Popover, Sheet } from '$lib';

	interface Props {
		/** Which surface to show over the light page. */
		scene: 'sheet' | 'sheet-small' | 'alert' | 'popover' | 'nav';
	}

	let { scene }: Props = $props();
	let open = $state(true);
	let anchor = $state<HTMLElement | null>(null);
</script>

<div class="tone-page">
	<button type="button" class="opener" bind:this={anchor}>Opener</button>
	<p>Page text under the glass</p>
	{#if scene === 'nav'}
		<NavigationBar title="Library" />
	{:else if scene === 'popover' && anchor}
		<Popover bind:isOpen={open} {anchor} title="Popover"><p class="popover-text">Popover body</p></Popover>
	{:else if scene === 'alert'}
		<Alert
			bind:isOpen={open}
			title="Alert"
			message="Message"
			actions={[{ label: 'Delete', role: 'destructive' }, { label: 'Cancel', role: 'cancel' }]}
		/>
	{/if}
</div>

{#if scene === 'sheet'}
	<Sheet bind:isOpen={open} title="Sheet"><p class="sheet-text">Body</p></Sheet>
{:else if scene === 'sheet-small'}
	<!-- At the small detent only the top quarter of the sheet is in view. -->
	<Sheet bind:isOpen={open} title="Sheet" detents={['small']}><p class="sheet-text">Body</p></Sheet>
{/if}

<style>
	/* The test sets a page colour that does not suit the theme. */
	.tone-page {
		min-height: 1200px;
		padding: 80px 16px 16px;
		background: #ffffff;
		color: #000000;
	}
</style>
