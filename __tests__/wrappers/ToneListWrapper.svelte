<script lang="ts">
	import Glass from '$lib/components/glass/Glass.svelte';
	import List from '$lib/components/list/List.svelte';
	import ListRow from '$lib/components/list/ListRow.svelte';
	import Toggle from '$lib/components/interactive/Toggle.svelte';
	import Badge from '$lib/components/interactive/Badge.svelte';
	import NavigationLink from '$lib/components/navigation/NavigationLink.svelte';

	interface Props {
		listStyle?: 'plain' | 'inset' | 'grouped' | 'insetGrouped';
	}

	let { listStyle = 'insetGrouped' }: Props = $props();
</script>

<Glass tone="light">
	{#snippet children()}
		<List style={listStyle}>
			{#snippet children()}
				<ListRow>
					{#snippet children()}<Toggle label="Wi-Fi" />{/snippet}
				</ListRow>
			{/snippet}
		</List>
		<Badge label="New" />
		<NavigationLink href="/a">{#snippet children()}Home{/snippet}</NavigationLink>
	{/snippet}
</Glass>
