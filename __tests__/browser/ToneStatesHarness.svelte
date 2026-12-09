<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import {
		ActionSheet,
		Alert,
		Glass,
		IconButton,
		List,
		ListRow,
		Menu,
		MenuItem,
		MenuSection,
		MenuSubmenu,
		NavigationLink,
		Picker,
		SegmentedControl,
		Stepper,
		TabView
	} from '$lib';

	interface Props {
		/** Which controls to show over the page. */
		scene: 'action-sheet' | 'alert' | 'menu' | 'glass' | 'list' | 'tabs';
	}

	let { scene }: Props = $props();
	let open = $state(true);
	let guests = $state(2);
	let flavour = $state('vanilla');
	let view = $state('list');
	const tabs = [
		{ id: 'home', label: 'Home' },
		{ id: 'inbox', label: 'Inbox' }
	];
</script>

<div class="tone-page">
	<p>Page text under the glass</p>
	{#if scene === 'action-sheet'}
		<ActionSheet
			bind:isOpen={open}
			title="Delete this photo?"
			actions={[{ label: 'Delete Photo', role: 'destructive' }, { label: 'Duplicate' }, { label: 'Cancel', role: 'cancel' }]}
		/>
	{:else if scene === 'alert'}
		<Alert
			bind:isOpen={open}
			title="Alert"
			message="Message"
			actions={[{ label: 'Delete', role: 'destructive' }, { label: 'Keep' }]}
		/>
	{:else if scene === 'menu'}
		<Menu>
			{#snippet label()}Options{/snippet}
			{#snippet children()}
				<MenuSection>
					<MenuItem>Show grid</MenuItem>
					<MenuSubmenu label="Sort by">
						<MenuItem>Name</MenuItem>
					</MenuSubmenu>
				</MenuSection>
				<MenuSection>
					<MenuItem destructive>Delete</MenuItem>
				</MenuSection>
			{/snippet}
		</Menu>
	{:else if scene === 'glass'}
		<Glass class="state-glass" padding="lg">
			<Picker label="Flavour" bind:value={flavour} options={[{ value: 'vanilla', label: 'Vanilla' }, { value: 'mint', label: 'Mint' }]} class="state-picker" />
			<Stepper label="Guests" bind:value={guests} min={0} max={9} class="state-stepper" />
			<SegmentedControl label="View" bind:value={view} segments={[{ value: 'list', label: 'List' }, { value: 'grid', label: 'Grid' }]} class="state-segmented" />
			<IconButton label="Share" class="state-icon">+</IconButton>
			<NavigationLink href="#here" class="state-link">Link</NavigationLink>
		</Glass>
	{:else if scene === 'list'}
		<!-- An inset list is an opaque card in the theme's colours, not toned. -->
		<List>
			<ListRow onclick={() => {}}>Row</ListRow>
		</List>
	{:else if scene === 'tabs'}
		<TabView {tabs} label="Sections">
			{#snippet children()}<p>Tab content</p>{/snippet}
		</TabView>
	{/if}
</div>

<style>
	/* The page's own text colours, which the library leaves to the page: what
	   the theme text falls back to off toned glass. */
	:global(:root) {
		--color-text: #f5f5f7;
		--color-text-secondary: #aeaeb2;
	}

	:global(:root[data-theme='light']) {
		--color-text: #1d1d1f;
		--color-text-secondary: #545458;
	}

	.tone-page {
		min-height: 1200px;
		padding: 80px 16px 16px;
		background: #ffffff;
		/* The theme text, as a page in that theme sets it. */
		color: var(--color-text);
	}

	.tone-page :global(.state-glass) {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
</style>
