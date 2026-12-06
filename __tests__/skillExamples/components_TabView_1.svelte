<!-- Generated from skills/glasslikeui/components/TabView.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { TabView } from '../../src/lib';
	let activeTab = $state('home');
</script>

<TabView
  bind:activeTab
  label="Sections"
  minimizeBehavior="onScrollDown"
  tabs={[
    { id: 'home', label: 'Home' },
    { id: 'inbox', label: 'Inbox', badge: 3 },
    { id: 'search', label: 'Search', role: 'search' }
  ]}
>
  {#snippet children(id)}<p>Showing {id}</p>{/snippet}
</TabView>
