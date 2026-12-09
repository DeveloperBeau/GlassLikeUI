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
	}

	let { scene, pageColour = '#000000', dir = 'ltr', name, onfirst }: Props = $props();
	let firstOpen = $state(false);
	// Spread, so an omitted name stays omitted.
	const shared = $derived(name === undefined ? {} : { name });

	$effect(() => {
		onfirst?.(firstOpen);
	});
</script>

{#snippet groups()}
	<DisclosureGroup title="Version 2" subtitle="May" class="first" bind:open={firstOpen} {...shared}>
		<ListRow>Release notes</ListRow>
	</DisclosureGroup>
	<DisclosureGroup title="Version 1" class="second" open {...shared}>
		<p class="second-content">Older notes</p>
	</DisclosureGroup>
	<DisclosureGroup class="third" {...shared}>
		{#snippet label()}<h2 id="version-0" class="heading">Version 0</h2>{/snippet}
		<p class="third-content">The first notes</p>
	</DisclosureGroup>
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
</div>

<style>
	.disclosure-page {
		min-height: 900px;
		padding: 80px 0 16px;
	}

	.heading {
		margin: 0;
		font: inherit;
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
