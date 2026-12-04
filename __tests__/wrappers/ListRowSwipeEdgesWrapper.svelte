<script lang="ts">
	import { ListRow } from '$lib';

	interface Props {
		dir?: 'ltr' | 'rtl';
		rows?: number;
		withLeading?: boolean;
		withTrailing?: boolean;
		leadingAllowsFullSwipe?: boolean;
		trailingAllowsFullSwipe?: boolean;
		onLeadingFullSwipe?: () => void;
		onTrailingFullSwipe?: () => void;
		onPin?: () => void;
		onUnread?: () => void;
		onDelete?: () => void;
		onArchive?: () => void;
		/** Also pass the deprecated single edge snippet, on this edge. */
		legacyEdge?: 'leading' | 'trailing';
		onLegacy?: () => void;
	}

	let {
		dir = 'ltr',
		rows = 1,
		withLeading = true,
		withTrailing = true,
		leadingAllowsFullSwipe,
		trailingAllowsFullSwipe,
		onLeadingFullSwipe,
		onTrailingFullSwipe,
		onPin = () => {},
		onUnread = () => {},
		onDelete = () => {},
		onArchive = () => {},
		legacyEdge,
		onLegacy = () => {}
	}: Props = $props();

	const rest = $derived({
		...(withLeading ? { leadingSwipeActions: leadingSnippet } : {}),
		...(withTrailing ? { trailingSwipeActions: trailingSnippet } : {}),
		...(leadingAllowsFullSwipe === undefined ? {} : { leadingAllowsFullSwipe }),
		...(trailingAllowsFullSwipe === undefined ? {} : { trailingAllowsFullSwipe }),
		...(onLeadingFullSwipe === undefined ? {} : { onLeadingFullSwipe }),
		...(onTrailingFullSwipe === undefined ? {} : { onTrailingFullSwipe }),
		...(legacyEdge === undefined ? {} : { swipeActions: legacySnippet, swipeEdge: legacyEdge })
	});
</script>

{#snippet leadingSnippet()}
	<button type="button" data-testid="pin" onclick={onPin}>Pin</button>
	<button type="button" data-testid="unread" onclick={onUnread}>Unread</button>
{/snippet}

{#snippet trailingSnippet()}
	<button type="button" data-testid="archive" onclick={onArchive}>Archive</button>
	<button type="button" data-testid="delete" onclick={onDelete}>Delete</button>
{/snippet}

{#snippet legacySnippet()}
	<button type="button" data-testid="legacy" onclick={onLegacy}>Legacy</button>
{/snippet}

<div {dir}>
	{#each Array(rows) as _, i (i)}
		<ListRow {...rest}>
			{#snippet children()}Row {i}{/snippet}
		</ListRow>
	{/each}
</div>
