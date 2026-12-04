<script lang="ts">
	import type { Snippet } from 'svelte';
	import { menuSectionSize, type MenuSectionSize } from '../../actions/menuLogic';

	interface Props {
		children: Snippet;
		/** A heading shown over the section's items, and the name of its group. */
		title?: string;
		/**
		 * How the items are laid out, as UIMenu's preferredElementSize does.
		 * `large` (the default) is the usual list. `medium` puts up to four items
		 * in a row, icon over title. `small` puts icons in a row and keeps each
		 * title as the item's accessible name only.
		 */
		size?: MenuSectionSize;
		class?: string;
	}

	let { children, title, size = 'large', class: className = '' }: Props = $props();

	const layout = $derived(menuSectionSize(size));
</script>

<div
	role="group"
	aria-label={title}
	class="menu-section size-{layout} {className}"
	data-size={layout}
>
	{#if title}
		<div class="menu-section-title" aria-hidden="true">{title}</div>
	{/if}
	<div class="menu-section-items">
		{@render children()}
	</div>
</div>

<style>
	/* iOS 26 sets only groups apart, with a thin line inset from the panel
	   edges (WWDC25 323, HIG Menus). Items inside a group have none. The line
	   goes over a section that follows anything, and under a section that a
	   loose item or submenu follows. */
	:global(.menu-section + .menu-section)::before,
	:global(.menu-item + .menu-section)::before,
	:global(.menu-submenu + .menu-section)::before,
	.menu-section:has(:global(+ .menu-item))::after,
	.menu-section:has(:global(+ .menu-submenu))::after {
		content: '';
		display: block;
		margin: 8px 16px;
		/* A border, not a background, so forced colours keep the line. */
		border-top: var(--glass-border-width) solid var(--glass-divider);
	}

	.menu-section-title {
		padding: 6px 16px 4px;
		font-size: 15px;
		font-weight: 400;
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)));
	}

	.size-medium .menu-section-items,
	.size-small .menu-section-items {
		display: flex;
	}

	.size-medium .menu-section-items :global(.menu-item),
	.size-small .menu-section-items :global(.menu-item) {
		flex: 1 1 0;
		justify-content: center;
		min-width: 0;
	}

	.size-medium .menu-section-items :global(.menu-item) {
		flex-direction: column;
		gap: 4px;
		font-size: 0.75rem;
		text-align: center;
	}

	.size-medium .menu-section-items :global(.menu-item-label) {
		flex: none;
	}

	/* Small keeps the title for assistive technology only. */
	.size-small .menu-section-items :global(.menu-item-label) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

</style>
