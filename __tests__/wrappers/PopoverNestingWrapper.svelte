<script lang="ts">
	import Popover from '$lib/components/glass/Popover.svelte';
	import Menu from '$lib/components/menu/Menu.svelte';
	import MenuItem from '$lib/components/menu/MenuItem.svelte';
	import Sheet from '$lib/components/glass/Sheet.svelte';

	interface Props {
		mode: 'menu' | 'nested' | 'sheet';
		onOuterClose?: () => void;
		onSheetClose?: () => void;
	}

	let { mode, onOuterClose, onSheetClose = () => {} }: Props = $props();
	let outer = $state(false);
	let sheetOpen = $state(true);
</script>

{#snippet content()}
	{#if mode === 'menu' || mode === 'sheet'}
		<Menu>
			{#snippet label()}Actions{/snippet}
			{#snippet children()}
				<MenuItem>First</MenuItem>
			{/snippet}
		</Menu>
	{/if}
	{#if mode === 'nested'}
		<Popover title="Inner">
			{#snippet label()}More{/snippet}
			<button type="button">Deep action</button>
		</Popover>
	{/if}
{/snippet}

{#if mode === 'sheet'}
	<Sheet bind:isOpen={sheetOpen} title="Sheet" onClose={onSheetClose}>
		<Popover bind:isOpen={outer} title="Outer" compactAdaptation="popover" onClose={onOuterClose}>
			{#snippet label()}Open outer{/snippet}
			{@render content()}
		</Popover>
	</Sheet>
{:else}
	<Popover bind:isOpen={outer} title="Outer" onClose={onOuterClose}>
		{#snippet label()}Open outer{/snippet}
		{@render content()}
	</Popover>
{/if}
<button type="button">Elsewhere</button>
