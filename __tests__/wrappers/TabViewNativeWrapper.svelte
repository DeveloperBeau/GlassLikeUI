<script lang="ts">
	import TabView from '$lib/components/interactive/TabView.svelte';

	interface TabSpec {
		id: string;
		label: string;
		badge?: number | string | boolean;
		badgeLabel?: string;
		role?: 'search';
		icon?: boolean;
	}

	interface Props {
		tabs: TabSpec[];
		activeTab?: string;
		onchange?: (id: string) => void;
		withContent?: boolean;
		withAccessory?: boolean;
		inline?: boolean;
		minimizeBehavior?: 'never' | 'onScrollDown' | 'onScrollUp';
	}

	let {
		tabs: specs,
		activeTab = $bindable(specs[0]?.id ?? ''),
		onchange,
		withContent = false,
		withAccessory = false,
		inline = false,
		minimizeBehavior
	}: Props = $props();

	const tabs = $derived(
		specs.map(({ icon, ...rest }) => ({ ...rest, ...(icon ? { icon: iconSnippet } : {}) }))
	);

	const rest = $derived({
		...(onchange === undefined ? {} : { onchange }),
		...(minimizeBehavior === undefined ? {} : { minimizeBehavior }),
		...(withContent ? { children: contentSnippet } : {}),
		...(withAccessory ? { bottomAccessory: accessorySnippet } : {})
	});
</script>

{#snippet iconSnippet()}
	<i data-testid="tab-icon">*</i>
{/snippet}

{#snippet contentSnippet(active: string)}
	<p data-testid="tab-content">Showing {active}</p>
{/snippet}

{#snippet accessorySnippet({ placement }: { placement: 'expanded' | 'inline' })}
	<button type="button" data-testid="accessory" data-placement={placement}>Now playing</button>
{/snippet}

<TabView {tabs} bind:activeTab {inline} label="Sections" {...rest} />
