<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { DisclosureGroup, Glass, List, ListRow } from '$lib';

	interface Props {
		/** A List card, or a plain List on Glass, whose tone follows the page. */
		scene: 'card' | 'glass';
		/** The page colour under the list. */
		pageColour?: string;
		dir?: 'ltr' | 'rtl';
		/** Gives the groups one name, so only one is open at a time. */
		name?: string;
		/** The first group's bound open value, reported back. */
		onfirst?: (open: boolean) => void;
		/** Every group's bound open value, reported back in order. */
		onall?: (open: boolean[]) => void;
		/** Adds a group whose header holds a button, which the docs advise against but a page may do. */
		withControl?: boolean;
		/** Counts clicks on that button. */
		oncontrol?: () => void;
	}

	let { scene, pageColour = '#000000', dir = 'ltr', name, onfirst, onall, withControl = false, oncontrol }: Props = $props();
	let firstOpen = $state(false);
	let secondOpen = $state(true);
	let thirdOpen = $state(false);
	// Spread, so an omitted name stays omitted.
	const shared = $derived(name === undefined ? {} : { name });

	$effect(() => {
		onfirst?.(firstOpen);
	});
	$effect(() => {
		onall?.([firstOpen, secondOpen, thirdOpen]);
	});
</script>

{#snippet groups()}
	<DisclosureGroup title="Version 2" subtitle="May" class="first" bind:open={firstOpen} {...shared}>
		<ListRow>Release notes</ListRow>
	</DisclosureGroup>
	<DisclosureGroup title="Version 1" class="second" bind:open={secondOpen} {...shared}>
		<p class="second-content">Older notes</p>
	</DisclosureGroup>
	<!-- The heading the docs recommend: before the group, hidden, in the flow. -->
	<h2 id="version-0" class="visually-hidden">Version 0</h2>
	<DisclosureGroup title="Version 0" class="third" bind:open={thirdOpen} {...shared}>
		<p class="third-content">The first notes</p>
	</DisclosureGroup>
	{#if withControl}
		<DisclosureGroup class="fourth">
			{#snippet label()}<span>With a control</span>
				<button type="button" class="header-control" onclick={() => oncontrol?.()}>Info</button>{/snippet}
			<p>Fourth notes</p>
		</DisclosureGroup>
	{/if}
{/snippet}

<div class="disclosure-page page-text" {dir} style:background={pageColour}>
	{#if scene === 'card'}
		<List>{@render groups()}</List>
	{:else}
		<!-- A plain List has no card, so its groups sit on the glass. -->
		<Glass class="list-glass" padding="none">
			<List style="plain">{@render groups()}</List>
		</Glass>
	{/if}
	<button type="button" class="after">After</button>
	<button type="button" class="open-third" onclick={() => (thirdOpen = true)}>Open the third</button>
</div>

<style>
	.disclosure-page {
		min-height: 900px;
		padding: 80px 0 16px;
	}

	.visually-hidden {
		width: 1px;
		height: 1px;
		margin: -1px 0 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* The text colours a page in each theme sets, which the library leaves to
	   the page: what a group falls back to off toned glass. */
	:global(.page-text) {
		--color-text: #f5f5f7;
		--color-text-secondary: #aeaeb2;
	}

	:global(:root[data-theme='light'] .page-text) {
		--color-text: #1d1d1f;
		--color-text-secondary: #545458;
	}
</style>
