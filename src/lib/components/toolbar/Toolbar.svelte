<script lang="ts">
	import type { Snippet } from 'svelte';
	import { toolbarFocus } from '../../actions/toolbarFocus';

	interface Props {
		/** The accessible name of the toolbar. */
		label: string;
		/** The direction the items run in, and the arrow keys that move between them. */
		orientation?: 'horizontal' | 'vertical';
		/** The items: ToolbarItemGroup, ToolbarSpacer and single controls. */
		children: Snippet;
		class?: string;
	}

	let { label, orientation = 'horizontal', children, class: className = '' }: Props = $props();
</script>

<div
	class="toolbar {className}"
	class:is-vertical={orientation === 'vertical'}
	role="toolbar"
	aria-label={label}
	aria-orientation={orientation}
	{@attach (node: HTMLDivElement) => toolbarFocus(node, orientation)}
>
	{@render children()}
</div>

<style>
	/* The toolbar itself has no fill. As on iOS 26, its items float on their
	   own glass: each ToolbarItemGroup is one capsule, and spacers split them. */
	.toolbar {
		display: flex;
		flex-direction: row;
		align-items: center;
		gap: var(--toolbar-gap, var(--spacing-xs));
		min-width: 0;
	}

	.toolbar.is-vertical {
		flex-direction: column;
	}
</style>
