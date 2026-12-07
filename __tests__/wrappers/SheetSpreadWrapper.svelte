<script lang="ts">
	import Sheet from '$lib/components/glass/Sheet.svelte';
	import type { SheetDetent } from '$lib/actions/dragSnapMath';

	// The props arrive as one derived object spread onto Sheet, so every update
	// builds a fresh initialDetent object even when its value is the same.
	interface Props {
		title?: string;
		initialHeight?: number;
		onDetentChange?: (detent: SheetDetent) => void;
	}

	let { title = 'One', initialHeight = 300, onDetentChange }: Props = $props();

	const sheetProps = $derived({
		title,
		detents: [{ height: 300 }, { height: 250 }, 'medium', 'large'] as SheetDetent[],
		initialDetent: { height: initialHeight } as SheetDetent,
		...(onDetentChange === undefined ? {} : { onDetentChange })
	});
</script>

<Sheet isOpen={true} {...sheetProps}>
	{#snippet children()}
		<p>Content</p>
	{/snippet}
</Sheet>
