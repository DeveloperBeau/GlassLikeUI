<!-- Generated from skills/glasslikeui/components/ScrollView.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { List, ListRow, ScrollView } from '../../src/lib';
	const item = { title: 'Inbox' };
	async function reload(): Promise<void> {}
</script>

<ScrollView edgeEffect="soft" onRefresh={reload}>
  <List>
    <ListRow>{item.title}</ListRow>
  </List>
</ScrollView>
