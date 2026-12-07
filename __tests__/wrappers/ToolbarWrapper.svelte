<script lang="ts">
	import Toolbar from '$lib/components/toolbar/Toolbar.svelte';
	import ToolbarItemGroup from '$lib/components/toolbar/ToolbarItemGroup.svelte';
	import ToolbarSpacer from '$lib/components/toolbar/ToolbarSpacer.svelte';

	interface Props {
		label?: string;
		orientation?: 'horizontal' | 'vertical';
		groupLabel?: string | undefined;
		withField?: boolean;
		disableShare?: boolean;
		class?: string;
	}

	let {
		label = 'Editing',
		orientation = 'horizontal',
		groupLabel,
		withField = false,
		disableShare = false,
		class: className = ''
	}: Props = $props();
</script>

<Toolbar {label} {orientation} class={className}>
	<ToolbarItemGroup label={groupLabel}>
		<button type="button">Undo</button>
		<button type="button">Redo</button>
	</ToolbarItemGroup>
	<ToolbarSpacer sizing="fixed" />
	<ToolbarItemGroup>
		<button type="button" disabled={disableShare}>Share</button>
	</ToolbarItemGroup>
	<ToolbarSpacer />
	{#if withField}
		<input aria-label="Search" />
	{/if}
	<ToolbarItemGroup variant="clear">
		<button type="button">Done</button>
	</ToolbarItemGroup>
</Toolbar>
<button type="button">Outside</button>
