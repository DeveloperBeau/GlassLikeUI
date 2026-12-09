<script lang="ts">
	import DisclosureGroup from '$lib/components/list/DisclosureGroup.svelte';

	interface Props {
		title?: string;
		subtitle?: string;
		open?: boolean;
		name?: string;
		showDivider?: boolean;
		withLabel?: boolean;
		withLeading?: boolean;
		/** A second group with the same name, to check that only one opens. */
		withSibling?: boolean;
		/** Reports every value the binding takes. */
		onopenchange?: (open: boolean) => void;
		class?: string;
	}

	let {
		title,
		subtitle,
		open = $bindable(),
		name,
		showDivider,
		withLabel = false,
		withLeading = false,
		withSibling = false,
		onopenchange,
		class: className = ''
	}: Props = $props();

	let bound = $state(open ?? false);
	let siblingOpen = $state(false);

	$effect(() => {
		onopenchange?.(bound);
	});

	// Spread conditionally so an omitted prop stays omitted and the component's
	// own default is what gets exercised.
	const rest = $derived({
		...(title === undefined ? {} : { title }),
		...(subtitle === undefined ? {} : { subtitle }),
		...(name === undefined ? {} : { name }),
		...(showDivider === undefined ? {} : { showDivider }),
		...(withLabel ? { label: labelSnippet } : {}),
		...(withLeading ? { leading: leadingSnippet } : {})
	});
</script>

{#snippet labelSnippet()}
	<h2 id="custom-heading" data-testid="label">Custom heading</h2>
{/snippet}

{#snippet leadingSnippet()}
	<span data-testid="leading">L</span>
{/snippet}

{#if open === undefined}
	<DisclosureGroup {...rest} class={className}>
		<p data-testid="content">Hidden details</p>
	</DisclosureGroup>
{:else}
	<DisclosureGroup {...rest} bind:open={bound} class={className}>
		<p data-testid="content">Hidden details</p>
	</DisclosureGroup>
{/if}

{#if withSibling}
	<DisclosureGroup title="Sibling" {...name === undefined ? {} : { name }} bind:open={siblingOpen}>
		<p data-testid="sibling-content">Sibling details</p>
	</DisclosureGroup>
	<output data-testid="sibling-open">{siblingOpen}</output>
{/if}

<output data-testid="bound-open">{bound}</output>
<button type="button" data-testid="set-open" onclick={() => (bound = true)}>Open</button>
<button type="button" data-testid="set-closed" onclick={() => (bound = false)}>Close</button>
