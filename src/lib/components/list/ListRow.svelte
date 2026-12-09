<script lang="ts">
	import type { Snippet } from 'svelte';
	import { HStack } from '../layout';
	import { VStack } from '../layout';
	import { SymbolImage } from '../media';
	import { fromAction } from 'svelte/attachments';
	import {
		swipeActions as swipeGesture,
		edgeMostAction,
		type SwipeEdge,
		type SwipeEdgeActions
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
		/** Actions revealed by swiping right in LTR. Mirrors SwiftUI's `.swipeActions(edge: .leading)`. */
		leadingSwipeActions?: Snippet;
		/** Actions revealed by swiping left in LTR. Mirrors SwiftUI's `.swipeActions(edge: .trailing)`. */
		trailingSwipeActions?: Snippet;
		/** Whether a full swipe from the leading edge triggers its edge-most action. Defaults to true, as in SwiftUI. */
		leadingAllowsFullSwipe?: boolean;
		/** Whether a full swipe from the trailing edge triggers its edge-most action. Defaults to true, as in SwiftUI. */
		trailingAllowsFullSwipe?: boolean;
		/** Runs on a full leading swipe in place of clicking the edge-most leading action. Return `true` to keep the row swiped away instead of springing back. */
		onLeadingFullSwipe?: () => boolean | void;
		/** Runs on a full trailing swipe in place of clicking the edge-most trailing action. Return `true` to keep the row swiped away instead of springing back. */
		onTrailingFullSwipe?: () => boolean | void;
		/** Deprecated: use `leadingSwipeActions` or `trailingSwipeActions`. Actions on the `swipeEdge` edge. */
		swipeActions?: Snippet;
		/** Deprecated: the edge `swipeActions` belongs to. */
		swipeEdge?: SwipeEdge;
		/** Deprecated: full swipe for `swipeActions`. Off by default. */
		allowsFullSwipe?: boolean;
		/** Deprecated: runs on a full swipe of `swipeActions`. */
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
		leadingSwipeActions,
		trailingSwipeActions,
		leadingAllowsFullSwipe = true,
		trailingAllowsFullSwipe = true,
		onLeadingFullSwipe,
		onTrailingFullSwipe,
		swipeActions,
		swipeEdge = 'trailing',
		allowsFullSwipe = false,
		onFullSwipe,
		class: className = ''
	}: Props = $props();

	const isInteractive = $derived(interactive || !!href || !!onclick);

	// The deprecated single edge snippet fills its edge when the edge's own
	// snippet is not given.
	const legacyEdge = $derived(swipeEdge === 'leading' ? 'leading' : 'trailing');
	const usesLegacy = (edge: SwipeEdge) =>
		!!swipeActions && legacyEdge === edge && !(edge === 'leading' ? leadingSwipeActions : trailingSwipeActions);
	const leadingSnippet = $derived(leadingSwipeActions ?? (usesLegacy('leading') ? swipeActions : undefined));
	const trailingSnippet = $derived(trailingSwipeActions ?? (usesLegacy('trailing') ? swipeActions : undefined));
	const hasSwipe = $derived(!!leadingSnippet || !!trailingSnippet);

	let leadingStrip = $state<HTMLElement | null>(null);
	let trailingStrip = $state<HTMLElement | null>(null);
	let swipeRowElement = $state<HTMLElement | null>(null);

	function edgeOptions(edge: SwipeEdge): SwipeEdgeActions | undefined {
		const snippet = edge === 'leading' ? leadingSnippet : trailingSnippet;
		if (!snippet) return undefined;
		const actionsElement = edge === 'leading' ? leadingStrip : trailingStrip;
		if (usesLegacy(edge)) {
			// The deprecated full swipe leaves the row swiped away, as it always has.
			return {
				actionsElement,
				allowsFullSwipe,
				onFullSwipe: () => {
					onFullSwipe?.();
					return true;
				}
			};
		}
		const callback = edge === 'leading' ? onLeadingFullSwipe : onTrailingFullSwipe;
		return {
			actionsElement,
			allowsFullSwipe: edge === 'leading' ? leadingAllowsFullSwipe : trailingAllowsFullSwipe,
			// As in SwiftUI, a full swipe runs the edge-most action.
			onFullSwipe: callback ?? (() => edgeMostAction(actionsElement, edge)?.click())
		};
	}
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

{#if hasSwipe}
	<div class="swipe-row" bind:this={swipeRowElement}>
		<!-- The strips sit around the row in reading order, leading actions
		     first, so the keyboard and screen readers reach them with no swipe.
		     Focus inside a strip opens it. -->
		{#if leadingSnippet}
			<div class="swipe-actions" data-swipe-edge="leading" bind:this={leadingStrip}>
				{@render leadingSnippet()}
			</div>
		{/if}
		<div
			class="swipe-content"
			{@attach fromAction(swipeGesture, () => ({
				leading: edgeOptions('leading'),
				trailing: edgeOptions('trailing'),
				stateElement: swipeRowElement
			}))}
		>
			{@render row()}
		</div>
		{#if trailingSnippet}
			<div class="swipe-actions" data-swipe-edge="trailing" bind:this={trailingStrip}>
				{@render trailingSnippet()}
			</div>
		{/if}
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
		/* On toned glass (a plain List has no card, so its rows sit on the
		   glass) hover and press lean away from the label, as --glass-fg-wash
		   does: lighter under the dark label of the light tone, darker under
		   the light label of the dark tone. The theme fills lean toward the
		   theme label, which on glass toned the other way hides the toned
		   label. Elsewhere --glass-fg-wash is unset, so both are unset too
		   and the theme fills below apply. */
		--_tone-hover: color-mix(in srgb, var(--glass-fg-wash) 50%, transparent);
		--_tone-press: var(--glass-fg-wash);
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
		/* The press hit layer (::after) reaches past the row while it is held,
		   so the row does not clip. Its content does (below). */
		position: relative;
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

	/* On toned glass hover and press shade away from the label: the tone's
	   own row shading (--glass-tone-hover-subtle and -press-subtle), then
	   --glass-fg-wash where only that is set, then the theme fills. A pointer
	   that cannot hover gets no hover fill, as on MenuItem and
	   DisclosureGroup. */
	@media (hover: hover) {
		.list-row.interactive:hover {
			background: var(--glass-tone-hover-subtle, var(--_tone-hover, var(--glass-hover-subtle)));
		}
	}

	/* The iOS cell highlight while the row is held. */
	.list-row.interactive:active {
		background: var(--glass-tone-press-subtle, var(--_tone-press, var(--_highlight)));
	}

	/* A row that is its own link or button also shrinks a little while held,
	   as MenuItem does, and not at all under reduced motion, where
	   --glass-motion-enabled is 0. scale changes no layout. A plain
	   interactive row does not: it matches :active while a control in it is
	   held, and shrinking would move that control out from under the
	   pointer, so a press near its edge would not click. Nor does a row being
	   swiped, which stays held through the drag: its strips are not scaled,
	   so a gap would open between them and the row. The same holds for a row
	   swiped open, whose strips show beside it. */
	a.list-row.interactive:active,
	button.list-row.interactive:active {
		scale: calc(1 - 0.03 * var(--glass-motion-enabled));
	}

	:global(.swipe-row[data-swipe-dragging]) a.list-row.interactive:active,
	:global(.swipe-row[data-swipe-dragging]) button.list-row.interactive:active,
	:global(.swipe-row[data-swipe-state='open']) a.list-row.interactive:active,
	:global(.swipe-row[data-swipe-state='open']) button.list-row.interactive:active,
	:global(.swipe-row[data-swipe-state='fullSwipe']) a.list-row.interactive:active,
	:global(.swipe-row[data-swipe-state='fullSwipe']) button.list-row.interactive:active {
		scale: none;
	}

	/* An empty layer over the row, the same size at rest. While held it
	   reaches 2% past each edge, more than the 1.5% the shrink takes in, so
	   the hit area stays where it was. It is always there, so a press does
	   not add or move a layer under the pointer. Only on a row that is its
	   own link or button, which holds no control of its own: over a plain
	   interactive row it would take the clicks of a control in the row. */
	a.list-row.interactive::after,
	button.list-row.interactive::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	a.list-row.interactive:active::after,
	button.list-row.interactive:active::after {
		inset: -2%;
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
		/* The 44pt includes the padding. */
		box-sizing: border-box;
		/* Clips the separator, which runs on past the trailing accessory. The
		   content fills the row, so this is the row's own box. */
		overflow: hidden;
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

	/* On toned glass the text follows the tone, as a plain List's rows sit
	   on the glass. Elsewhere, and on a List card, which resets the tone,
	   --glass-fg is unset and the theme colour stays. */
	.row-title {
		font-size: 17px;
		line-height: 22px;
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default)));
	}

	.row-subtitle {
		font-size: 13px;
		line-height: 18px;
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--_secondary)));
	}

	/* Tertiary follows the secondary tone, as the SymbolImage colours do. */
	.row-trailing {
		display: flex;
		align-items: center;
		color: var(--glass-fg-secondary, var(--color-text-tertiary));
	}

	/* Swipe actions. The action writes --swipe-x, the revealed distance of
	   each edge (--swipe-reveal-leading and --swipe-reveal-trailing) and
	   data-swipe-state onto .swipe-row, so the content and the strips read the
	   same numbers and cannot drift apart. */
	.swipe-row {
		position: relative;
		overflow: hidden;
		/* Not a scroll container, so focus on a closed action moved out of the
		   row (below) cannot scroll the row sideways. */
		overflow: clip;
	}

	/* iOS 26 draws each action as its own capsule, inset from the row with a
	   gap between them, rather than a full height block flush with the edge. */
	.swipe-actions {
		position: absolute;
		top: 0;
		bottom: 0;
		display: flex;
		align-items: stretch;
		gap: 8px;
		padding: 6px 8px;
		box-sizing: border-box;
	}

	/* Natural width, or the revealed distance when the row is dragged further:
	   the strip always reaches the content's edge. Only the distance the row has
	   uncovered shows, so a strip never shows through the row at rest. Leading
	   sits on the left in LTR and on the right in RTL. */
	.swipe-actions[data-swipe-edge='leading'] {
		inset-inline-start: 0;
		min-width: var(--swipe-reveal-leading, 0px);
		clip-path: inset(0 calc(100% - var(--swipe-reveal-leading, 0px)) 0 0);
	}

	.swipe-actions[data-swipe-edge='trailing'] {
		inset-inline-end: 0;
		min-width: var(--swipe-reveal-trailing, 0px);
		clip-path: inset(0 0 0 calc(100% - var(--swipe-reveal-trailing, 0px)));
	}

	/* Keyed on the direction the gesture read, which follows CSS direction as
	   well as dir, so the clips and the gesture always agree. */
	.swipe-row:global([data-swipe-direction='rtl']) .swipe-actions[data-swipe-edge='leading'] {
		clip-path: inset(0 0 0 calc(100% - var(--swipe-reveal-leading, 0px)));
	}

	.swipe-row:global([data-swipe-direction='rtl']) .swipe-actions[data-swipe-edge='trailing'] {
		clip-path: inset(0 calc(100% - var(--swipe-reveal-trailing, 0px)) 0 0);
	}

	/* A closed strip is moved far off to the left, past any row however wide,
	   still clipped by the row, whose overflow: clip keeps it out of the page's
	   scrollable area. Clip-path alone hides it
	   from sight but not from an assistive tap: VoiceOver activates a web
	   control by tapping the centre of its box, and with the strip in place,
	   or just past the row, that tap landed on the row or on a control beside
	   it. Off screen, the tap finds nothing, and WebKit clicks the action
	   itself. It is the same in either direction. It comes back at once when
	   the row opens or a drag starts, and leaves only after the closing clip
	   has run. */
	.swipe-row:not(:global([data-swipe-dragging])):not(:global([data-swipe-state='open'])):not(:global([data-swipe-state='fullSwipe'])) .swipe-actions {
		transform: translateX(-100000px);
		transition:
			min-width var(--transition-fast),
			clip-path var(--transition-fast),
			transform 0s linear 0.15s;
	}

	/* Every action is a capsule. :where() has zero specificity, so a caller's
	   own colours and shapes still win. */
	:where(.swipe-actions > :global(*)) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		min-width: 52px;
		padding: 0 16px;
		box-sizing: border-box;
		border: 0;
		border-radius: var(--glass-radius-full);
		/* systemGray, deep enough for a white label at 4.5:1. */
		background: #636366;
		color: #ffffff;
		font: 600 15px/20px var(--font-system, system-ui);
		cursor: pointer;
	}

	/* The capsule fill is dropped when colours are forced, so outline it. */
	@media (forced-colors: active) {
		:where(.swipe-actions > :global(*)) {
			border: 1px solid ButtonText;
		}
	}

	/* The edge-most action absorbs the extra width and keeps its label centred,
	   so on a full swipe its capsule stretches across the row. */
	:where(.swipe-actions[data-swipe-edge='trailing'] > :global(:last-child)),
	:where(.swipe-actions[data-swipe-edge='leading'] > :global(:first-child)) {
		flex: 1 0 auto;
		display: flex;
		align-items: center;
		justify-content: center;
		text-align: center;
	}

	/* Inside a List card the row takes the card's colour, which a page's own
	   --color-bg must not cover. Elsewhere it takes the page's. */
	.swipe-content {
		position: relative;
		background: var(--_row-bg, var(--color-bg, transparent));
		transform: translateX(var(--swipe-x, 0));
		touch-action: pan-y;
		/* A mouse drag slides the row, so it must not select the row's text. */
		-webkit-user-select: none;
		user-select: none;
	}

	/* Settled positions animate in step: the content slides and the strip
	   shrinks over the same duration. The drag itself tracks the finger, so
	   both are left untransitioned while data-swipe-dragging is set. The
	   attributes are written by the action, so the compiler cannot see them in
	   the markup: :global keeps these rules from being pruned away. */
	.swipe-row:global([data-swipe-state]):not(:global([data-swipe-dragging])) .swipe-content {
		transition: transform var(--transition-fast);
	}

	/* The strip's own transform is not animated here: it comes back on screen
	   at once (see the closed rule above). */
	.swipe-row:global([data-swipe-state]):not(:global([data-swipe-dragging])) .swipe-actions {
		transition:
			min-width var(--transition-fast),
			clip-path var(--transition-fast);
	}
</style>
