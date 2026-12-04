<script lang="ts">
	import type { Snippet } from 'svelte';
	import { HStack } from '../layout';
	import { VStack } from '../layout';
	import { SymbolImage } from '../media';
	import { fromAction } from 'svelte/attachments';
	import {
		swipeActions as swipeGesture,
		type SwipeEdge
	} from '../../actions/swipeActions';

	interface Props {
		children: Snippet;
		leading?: Snippet;
		trailing?: Snippet;
		subtitle?: string;
		showDivider?: boolean;
		interactive?: boolean;
		href?: string;
		onclick?: () => void;
		/** Actions revealed by swiping. Mirrors SwiftUI's .swipeActions. */
		swipeActions?: Snippet;
		swipeEdge?: SwipeEdge;
		allowsFullSwipe?: boolean;
		onFullSwipe?: () => void;
		class?: string;
	}

	let {
		children,
		leading,
		trailing,
		subtitle = '',
		showDivider = true,
		interactive = false,
		href,
		onclick,
		swipeActions,
		swipeEdge = 'trailing',
		allowsFullSwipe = false,
		onFullSwipe,
		class: className = ''
	}: Props = $props();

	const isInteractive = $derived(interactive || !!href || !!onclick);

	let actionsElement = $state<HTMLElement | null>(null);
	let swipeRowElement = $state<HTMLElement | null>(null);
</script>

{#snippet rowInner()}
	<HStack spacing="sm" alignment="center" class="row-content">
		{#if leading}
			<div class="row-leading">
				{@render leading()}
			</div>
		{/if}

		<VStack spacing="none" alignment="leading" class="row-main">
			<div class="row-title">
				{@render children()}
			</div>
			{#if subtitle}
				<div class="row-subtitle">{subtitle}</div>
			{/if}
		</VStack>

		{#if trailing}
			<div class="row-trailing">
				{@render trailing()}
			</div>
		{:else if isInteractive && (href || onclick)}
			<SymbolImage name="chevron.right" size="sm" color="tertiary" />
		{/if}
	</HStack>
{/snippet}

{#snippet row()}
	{#if href}
		<a
			{href}
			class="list-row {className}"
			class:interactive={isInteractive}
			class:has-divider={showDivider}
		>
			{@render rowInner()}
		</a>
	{:else if onclick}
		<button
			type="button"
			class="list-row {className}"
			class:interactive={isInteractive}
			class:has-divider={showDivider}
			{onclick}
		>
			{@render rowInner()}
		</button>
	{:else}
		<div
			class="list-row {className}"
			class:interactive={isInteractive}
			class:has-divider={showDivider}
		>
			{@render rowInner()}
		</div>
	{/if}
{/snippet}

{#if swipeActions}
	<div class="swipe-row" bind:this={swipeRowElement}>
		<!-- Behind the row until revealed, so it stays out of the reading order. -->
		<div
			class="swipe-actions"
			data-swipe-edge={swipeEdge}
			aria-hidden="true"
			bind:this={actionsElement}
		>
			{@render swipeActions()}
		</div>
		<div
			class="swipe-content"
			{@attach fromAction(swipeGesture, () => ({
				edge: swipeEdge,
				actionsElement,
				stateElement: swipeRowElement,
				allowsFullSwipe,
				onFullSwipe
			}))}
		>
			{@render row()}
		</div>
	</div>
{:else}
	{@render row()}
{/if}

<style>
	.list-row {
		/* iOS separator and cell highlight colours. Text on both holds 4.5:1. */
		--_separator: var(--glass-list-separator, rgba(84, 84, 88, 0.65));
		--_highlight: var(--glass-list-row-highlight, #3a3a3c);
		--_secondary: #aeaeb2;
		display: block;
		width: 100%;
		padding: 0;
		background: transparent;
		border: none;
		text-decoration: none;
		color: inherit;
		text-align: start;
		font-family: inherit;
		cursor: default;
		/* Clips the separator, which runs on past the trailing accessory. */
		overflow: hidden;
	}

	:global(:where(:root[data-theme='light'])) .list-row {
		--_separator: var(--glass-list-separator, rgba(60, 60, 67, 0.29));
		--_highlight: var(--glass-list-row-highlight, #d1d1d6);
		--_secondary: #545458;
	}

	@media (prefers-contrast: more) {
		.list-row {
			--_separator: var(--glass-list-separator, #8e8e93);
		}
	}
	:global(:where([data-contrast='more'])) .list-row {
		--_separator: var(--glass-list-separator, #8e8e93);
	}

	.list-row.interactive {
		cursor: pointer;
	}

	/* Shared focus ring, drawn inside because the container clips. :where keeps
	   it at zero specificity, so a page's own focus rules win. */
	:where(.list-row:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		box-shadow: inset 0 0 0 calc(2 * var(--glass-focus-ring-width, 2px)) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the container cuts it off. Only the offset outranks it. */
	.list-row:where(:focus-visible) {
		outline-offset: calc(-1 * var(--glass-focus-ring-width, 2px));
	}

	.list-row.interactive:hover {
		background: var(--glass-hover-subtle);
	}

	/* The iOS cell highlight while the row is held. */
	.list-row.interactive:active {
		background: var(--_highlight);
	}

	@media (forced-colors: active) {
		.list-row {
			--_separator: CanvasText;
		}
	}

	/* Scoped under .list-row so it outranks HStack's own padding reset
	   (.hstack.svelte-x) instead of depending on stylesheet order. 6px above
	   and below makes a 44pt row of one line and a 52pt row with a subtitle. */
	.list-row :global(.row-content) {
		padding: 6px 16px;
		min-height: 44px;
	}

	.row-leading {
		display: flex;
		align-items: center;
		justify-content: center;
	}

	:global(.row-main) {
		flex: 1;
		min-width: 0;
	}

	/* The text column fills the row's height, so its bottom edge is the row's
	   (less the padding) and the separator can start where the text starts. */
	.list-row :global(.row-main) {
		position: relative;
		align-self: stretch;
		justify-content: center;
	}

	.list-row.has-divider :global(.row-main)::after {
		content: '';
		position: absolute;
		inset-inline-start: 0;
		inset-inline-end: -100vw;
		bottom: -6px;
		border-bottom: 0.5px solid var(--_separator);
		pointer-events: none;
	}

	/* The last row of a list has no separator under it. A swipeable row is the
	   only child of its own wrapper, so its wrapper is the one to ask. */
	.list-row:last-child:not(.swipe-content > .list-row) :global(.row-main)::after,
	.swipe-row:last-child .list-row :global(.row-main)::after {
		content: none;
	}

	.row-title {
		font-size: 17px;
		line-height: 22px;
		color: var(--color-text, var(--glass-text-color-default));
	}

	.row-subtitle {
		font-size: 13px;
		line-height: 18px;
		color: var(--color-text-secondary, var(--_secondary));
	}

	.row-trailing {
		display: flex;
		align-items: center;
		color: var(--color-text-tertiary);
	}

	/* Swipe actions. The action writes --swipe-x, --swipe-reveal and
	   data-swipe-state onto .swipe-row, so the content and the strip read the
	   same numbers and cannot drift apart. */
	.swipe-row {
		position: relative;
		overflow: hidden;
	}

	.swipe-actions {
		position: absolute;
		top: 0;
		bottom: 0;
		display: flex;
		align-items: stretch;
		/* Natural width, or the revealed distance when the row is dragged
		   further: the strip always reaches the content's edge. */
		min-width: var(--swipe-reveal, 0px);
	}

	/* Only the distance the row has uncovered shows, so the strip cannot show
	   through the row at rest, whatever the row's background. */
	.swipe-actions[data-swipe-edge='trailing'] {
		right: 0;
		clip-path: inset(0 0 0 calc(100% - var(--swipe-reveal, 0px)));
	}

	.swipe-actions[data-swipe-edge='leading'] {
		left: 0;
		clip-path: inset(0 calc(100% - var(--swipe-reveal, 0px)) 0 0);
	}

	/* The edge-most action absorbs the extra width and keeps its label centred.
	   :where() has zero specificity, so a caller's own rules still win. */
	:where(.swipe-actions[data-swipe-edge='trailing'] > :global(:last-child)),
	:where(.swipe-actions[data-swipe-edge='leading'] > :global(:first-child)) {
		flex: 1 0 auto;
		display: flex;
		align-items: center;
		justify-content: center;
		text-align: center;
	}

	.swipe-content {
		position: relative;
		background: var(--color-bg, transparent);
		transform: translateX(var(--swipe-x, 0));
		touch-action: pan-y;
	}

	/* Settled positions animate in step: the content slides and the strip
	   shrinks over the same duration. The drag itself tracks the finger, so
	   both are left untransitioned while data-swipe-dragging is set. The
	   attributes are written by the action, so the compiler cannot see them in
	   the markup: :global keeps these rules from being pruned away. */
	.swipe-row:global([data-swipe-state]):not(:global([data-swipe-dragging])) .swipe-content,
	.swipe-row:global([data-swipe-state]):not(:global([data-swipe-dragging])) .swipe-actions {
		transition:
			transform var(--transition-fast),
			min-width var(--transition-fast),
			clip-path var(--transition-fast);
	}
</style>
