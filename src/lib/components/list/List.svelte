<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		children: Snippet;
		/** Mirrors SwiftUI's list styles. Every style but `plain` draws its rows on an opaque card. */
		style?: 'plain' | 'inset' | 'grouped' | 'insetGrouped';
		class?: string;
	}

	let {
		children,
		style: listStyle = 'insetGrouped',
		class: className = ''
	}: Props = $props();
</script>

<!-- Rows are content, so they sit on the opaque grouped card iOS uses
     (secondarySystemGroupedBackground), not on Liquid Glass: the HIG keeps
     glass for the controls and navigation layer above the content. -->
<div class="list list-{listStyle} {className}" class:list-card={listStyle !== 'plain'}>
	{@render children()}
</div>

<style>
	.list {
		--_list-bg: var(--glass-list-background, #1c1c1e);
		display: flex;
		flex-direction: column;
		width: 100%;
		box-sizing: border-box;
	}

	:global(:where(:root[data-theme='light'])) .list {
		--_list-bg: var(--glass-list-background, #ffffff);
	}

	/* --_row-bg tells a swipeable ListRow which colour to slide on. */
	.list-card {
		--_row-bg: var(--_list-bg);
		background: var(--_list-bg);
		overflow: hidden;
	}

	.list-plain {
		--_row-bg: initial;
		background: transparent;
	}

	/* Width auto, so the margins come out of the container, not on top of it. */
	.list-inset {
		width: auto;
		margin-inline: var(--glass-list-inset, 16px);
		border-radius: var(--glass-radius-sm);
	}

	.list-grouped {
		margin-inline: 0;
		border-radius: 0;
	}

	.list-insetGrouped {
		width: auto;
		margin-inline: var(--glass-list-inset, 16px);
		border-radius: var(--glass-list-radius, 26px);
	}

	/* The card fill is dropped when colours are forced, so outline it. */
	@media (forced-colors: active) {
		.list-card {
			border: 1px solid CanvasText;
		}
	}
</style>
