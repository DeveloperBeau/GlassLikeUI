<script lang="ts">
	import Menu from '$lib/components/menu/Menu.svelte';
	import MenuItem from '$lib/components/menu/MenuItem.svelte';
	import MenuSection from '$lib/components/menu/MenuSection.svelte';
	import MenuSubmenu from '$lib/components/menu/MenuSubmenu.svelte';

	interface Props {
		morph?: boolean;
		size?: 'small' | 'medium' | 'large';
		onpick?: (name: string) => void;
	}

	let { morph = false, size = 'large', onpick = () => {} }: Props = $props();
	let grid = $state(true);
</script>

<Menu {morph}>
	{#snippet label()}
		Options
	{/snippet}
	{#snippet children()}
		<MenuSection title="Edit" {size}>
			<MenuItem icon="doc.on.doc" onclick={() => onpick('copy')}>Copy</MenuItem>
			<MenuItem icon="trash" disabled onclick={() => onpick('delete')}>Delete</MenuItem>
		</MenuSection>
		<MenuSection>
			<MenuItem checked={grid} onclick={() => { grid = !grid; onpick('grid'); }}>Show grid</MenuItem>
			<MenuSubmenu label="Sort by" icon="chevron.down">
				<MenuItem checked={true} onclick={() => onpick('name')}>Name</MenuItem>
				<MenuItem checked={false} onclick={() => onpick('date')}>Date</MenuItem>
			</MenuSubmenu>
			<MenuItem href="/help" disabled>Help</MenuItem>
		</MenuSection>
	{/snippet}
</Menu>
<button type="button">Outside</button>
