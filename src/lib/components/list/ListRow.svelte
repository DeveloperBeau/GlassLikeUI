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
		display: block;
		width: 100%;
		padding: 0;
		background: transparent;
		border: none;
		text-decoration: none;
		color: inherit;
		text-align: left;
		font-family: inherit;
		cursor: default;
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

	.list-row.interactive:active {
		background: var(--glass-active-subtle);
	}

	/* Scoped under .list-row so it outranks HStack's own padding reset
	   (.hstack.svelte-x) instead of depending on stylesheet order. */
	.list-row :global(.row-content) {
		padding: var(--spacing-sm) var(--spacing-md);
		min-height: 44px;
	}

	.list-row.has-divider {
		border-bottom: 1px solid var(--glass-divider);
	}

	.list-row:last-child {
		border-bottom: none;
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

	.row-title {
		font-size: 1rem;
		color: var(--color-text);
	}

	.row-subtitle {
		font-size: 0.8125rem;
		color: var(--color-text-secondary);
		margin-top: 2px;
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

	.swipe-actions[data-swipe-edge='trailing'] {
		right: 0;
	}

	.swipe-actions[data-swipe-edge='leading'] {
		left: 0;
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
			min-width var(--transition-fast);
	}
</style>
