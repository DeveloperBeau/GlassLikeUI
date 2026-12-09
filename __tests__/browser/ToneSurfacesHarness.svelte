<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { ActionSheet, Alert, Button, Glass, List, ListRow, Menu, MenuItem, MenuSection, MenuSubmenu, NavigationBar, Popover, Sheet } from '$lib';

	interface Props {
		/** Which surface to show over the light page. */
		scene:
			| 'sheet'
			| 'sheet-small'
			| 'alert'
			| 'popover'
			| 'nav'
			| 'nav-button'
			| 'stripes'
			| 'action-sheet'
			| 'action-sheet-anchored'
			| 'menu'
			| 'menu-glass'
			| 'glass-list'
			| 'sheet-list'
			| 'glass-buttons'
			| 'sheet-buttons'
			| 'local-accent';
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
	{:else if scene === 'nav-button'}
		<!-- A plain button in the bar, as an Edit or Done action. -->
		<NavigationBar title="Library">
			{#snippet leading()}<Button variant="plain" buttonRole="destructive" class="nav-destructive-button">Delete</Button>{/snippet}
			{#snippet trailing()}<Button variant="plain" class="nav-plain-button">Edit</Button>{/snippet}
		</NavigationBar>
	{:else if scene === 'glass-list'}
		<!-- A plain List has no card, so its rows sit on the glass. -->
		<Glass class="list-glass" padding="none">
			<div class="page-text">
				<List style="plain">
					<ListRow onclick={() => {}} subtitle="Subtitle">Row title</ListRow>
					<ListRow>Second row{#snippet trailing()}Detail{/snippet}</ListRow>
				</List>
			</div>
		</Glass>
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
	{:else if scene === 'local-accent'}
		<!-- A wrapper with its own accent, set inline and from a stylesheet, in a
		     toned bar and on the bare page. -->
		<NavigationBar>
			{#snippet leading()}<span style="--color-accent: #c800c8"><Button variant="plain" class="bar-inline-accent">Own</Button></span>{/snippet}
			{#snippet trailing()}<span class="own-accent glass-accent-scope"><Button variant="plain" class="bar-scope-accent">Own</Button></span>{/snippet}
		</NavigationBar>
		<span style="--color-accent: #c800c8"><Button variant="plain" class="bare-inline-accent">Own</Button></span>
		<span class="own-accent glass-accent-scope"><Button variant="plain" class="bare-scope-accent">Own</Button></span>
	{:else if scene === 'glass-buttons'}
		<Glass class="buttons-glass" padding="md">{@render buttons()}</Glass>
	{:else if scene === 'alert'}
		<Alert
			bind:isOpen={open}
			title="Alert"
			message="Message"
			actions={[{ label: 'Delete', role: 'destructive' }, { label: 'Cancel', role: 'cancel' }]}
		/>
	{/if}
</div>

{#snippet buttons()}
	<!-- Every Button variant with no fill of its own, plain and destructive. -->
	<div class="button-grid">
		{#each ['plain', 'outlined', 'tinted'] as const as variant (variant)}
			<Button {variant} class="placed-{variant}">Edit</Button>
			<Button {variant} buttonRole="destructive" class="placed-{variant}-destructive">Delete</Button>
		{/each}
	</div>
{/snippet}

{#if scene === 'sheet'}
	<Sheet bind:isOpen={open} title="Sheet"><p class="sheet-text">Body</p><div class="sheet-patch" aria-hidden="true"></div></Sheet>
{:else if scene === 'sheet-list'}
	<Sheet bind:isOpen={open} title="Sheet">
		<div class="page-text">
			<List style="plain">
				<ListRow onclick={() => {}} subtitle="Subtitle">Row title</ListRow>
				<ListRow>Second row{#snippet trailing()}Detail{/snippet}</ListRow>
			</List>
		</div>
	</Sheet>
{:else if scene === 'sheet-buttons'}
	<Sheet bind:isOpen={open} title="Sheet">{@render buttons()}</Sheet>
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

	/* The text colours a page in each theme sets, which the library leaves to
	   the page: what a row falls back to off toned glass. */
	:global(.page-text) {
		--color-text: #f5f5f7;
		--color-text-secondary: #aeaeb2;
		--color-text-tertiary: #8e8e93;
	}

	:global(:root[data-theme='light'] .page-text) {
		--color-text: #1d1d1f;
		--color-text-secondary: #545458;
		--color-text-tertiary: #8e8e93;
	}

	:global(.own-accent) {
		--color-accent: #c800c8;
	}

	/* Padded, so the glass shows around every outline. */
	:global(.button-grid) {
		padding: 12px;
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
		justify-items: start;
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
