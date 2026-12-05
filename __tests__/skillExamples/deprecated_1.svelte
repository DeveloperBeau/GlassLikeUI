<!-- Generated from skills/glasslikeui/deprecated.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { ListRow } from '../../src/lib';
	const item = { title: 'Inbox' };
	function remove(): void {}
</script>

<!-- Before (deprecated) -->
<ListRow swipeEdge="trailing">
  {item.title}
  {#snippet swipeActions()}<button onclick={remove}>Delete</button>{/snippet}
</ListRow>

<!-- After, same behaviour -->
<ListRow trailingAllowsFullSwipe={false}>
  {item.title}
  {#snippet trailingSwipeActions()}
    <button style="background: var(--color-danger)" onclick={remove}>Delete</button>
  {/snippet}
</ListRow>
