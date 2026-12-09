<!-- Generated from skills/glasslikeui/components/DisclosureGroup.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { DisclosureGroup, List, ListRow } from '../../src/lib';
	let advancedOpen = $state(false);
</script>

<List>
  <DisclosureGroup title="Advanced" subtitle="3 settings" bind:open={advancedOpen}>
    <ListRow>Proxy</ListRow>
    <ListRow>Private relay</ListRow>
  </DisclosureGroup>
  <DisclosureGroup>
    {#snippet label()}<h2 id="notes">Release notes</h2>{/snippet}
    <p>What changed.</p>
  </DisclosureGroup>
</List>
