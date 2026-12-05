<!-- Generated from skills/glasslikeui/components/ListRow.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { List, ListRow, SymbolImage } from '../../src/lib';
	function copy(): void {}
	const item = { title: 'Inbox' };
	function remove(): void {}
</script>

<List>
  <ListRow subtitle="Yesterday" onclick={copy}>
    {item.title}
    {#snippet leading()}<SymbolImage name="envelope" />{/snippet}
    {#snippet trailingSwipeActions()}
      <button style="background: var(--color-danger)" onclick={remove}>Delete</button>
    {/snippet}
  </ListRow>
</List>
