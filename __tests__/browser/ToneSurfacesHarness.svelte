<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { ActionSheet, Alert, Glass, Menu, MenuItem, MenuSection, MenuSubmenu, NavigationBar, Popover, Sheet } from '$lib';

	interface Props {
		/** Which surface to show over the light page. */
		scene: 'sheet' | 'sheet-small' | 'alert' | 'popover' | 'nav' | 'stripes' | 'action-sheet' | 'action-sheet-anchored' | 'menu' | 'menu-glass';
	}

	let { scene }: Props = $props();
	let open = $state(true);
	let anchor = $state<HTMLElement | null>(null);
</script>

<div class="tone-page">
	<button type="button" class="opener" bind:this={anchor}>Opener</button>
	<p>Page text under the glass</p>
	{#if scene === 'stripes'}
		<!-- Stripes far finer than the blur: the glass paints their mix. -->
		<div class="stripes">
			<Glass class="stripe-glass" padding="lg">
				<span class="stripe-secondary">Secondary text on glass</span>
				<span class="stripe-patch" aria-hidden="true"></span>
			</Glass>
		</div>
	{:else if scene === 'nav'}
		<NavigationBar title="Library" />
	{:else if scene === 'popover' && anchor}
		<Popover bind:isOpen={open} {anchor} title="Popover"><p class="popover-text">Popover body</p></Popover>
	{:else if scene === 'action-sheet'}
		<ActionSheet
			bind:isOpen={open}
			title="Delete this photo?"
			message="It is removed from every device."
			actions={[{ label: 'Delete Photo', role: 'destructive' }, { label: 'Duplicate' }, { label: 'Cancel', role: 'cancel' }]}
		/>
	{:else if scene === 'action-sheet-anchored' && anchor}
		<ActionSheet
			bind:isOpen={open}
			{anchor}
			title="Delete this photo?"
			message="It is removed from every device."
			actions={[{ label: 'Delete Photo', role: 'destructive' }, { label: 'Duplicate' }, { label: 'Cancel', role: 'cancel' }]}
		/>
	{:else if scene === 'menu'}
		<Menu>
			{#snippet label()}Options{/snippet}
			{#snippet children()}
				<MenuSection title="Arrange">
					<MenuItem>Show grid</MenuItem>
					<MenuSubmenu label="Sort by">
						<MenuItem>Name</MenuItem>
						<MenuItem>Date</MenuItem>
					</MenuSubmenu>
				</MenuSection>
				<MenuSection>
					<MenuItem destructive>Delete</MenuItem>
				</MenuSection>
			{/snippet}
		</Menu>
	{:else if scene === 'menu-glass'}
		<!-- Glass a page puts inside a menu, such as a preview card. -->
		<Menu>
			{#snippet label()}Options{/snippet}
			{#snippet children()}
				<Glass class="menu-glass" padding="md"><span class="menu-glass-text">Preview</span></Glass>
				<MenuItem destructive>Delete</MenuItem>
			{/snippet}
		</Menu>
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
	<Sheet bind:isOpen={open} title="Sheet"><p class="sheet-text">Body</p><div class="sheet-patch" aria-hidden="true"></div></Sheet>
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

	.stripes {
		padding: 40px 0;
		background: repeating-linear-gradient(90deg, #000 0 3px, #fff 3px 6px);
	}

	.stripes :global(.stripe-secondary) {
		display: block;
		color: var(--glass-fg-secondary, var(--color-text-secondary));
		font-size: 17px;
	}

	/* Empty strips of glass, to read the painted colour from. */
	:global(.sheet-patch) {
		height: 40px;
	}

	.stripes :global(.stripe-patch) {
		display: block;
		height: 40px;
	}
</style>
