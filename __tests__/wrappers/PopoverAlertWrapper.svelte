<script lang="ts">
	import Popover from '$lib/components/glass/Popover.svelte';
	import Alert from '$lib/components/dialog/Alert.svelte';
	import ActionSheet from '$lib/components/dialog/ActionSheet.svelte';

	let alertOpen = $state(false);
	let sheetOpen = $state(false);
	let popoverOpen = $state(false);
</script>

<Popover bind:isOpen={popoverOpen} title="Board">
	{#snippet label()}Board{/snippet}
	<button type="button" onclick={() => (alertOpen = true)}>Delete board</button>
	<button type="button" onclick={() => (sheetOpen = true)}>More</button>
	<Alert
		bind:isOpen={alertOpen}
		title="Delete board?"
		actions={[{ label: 'Cancel', role: 'cancel' }, { label: 'Delete', role: 'destructive' }]}
	/>
	<ActionSheet bind:isOpen={sheetOpen} title="More" actions={[{ label: 'Cancel', role: 'cancel' }, { label: 'Archive' }]} />
</Popover>
