<script lang="ts">
	import { Glass, List, ListRow, Toggle, Badge, NavigationLink } from '$lib';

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
