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
  <!-- A link target and a heading for screen readers, outside the header. -->
  <h3 id="notes" class="visually-hidden">Release notes</h3>
  <DisclosureGroup title="Release notes">
    <p class="notes">What changed.</p>
  </DisclosureGroup>
</List>

<style>
  .visually-hidden {
    width: 1px;
    height: 1px;
    margin: -1px 0 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* The content has no padding of its own. */
  .notes {
    margin: 0;
    padding: 8px 16px 16px;
  }
</style>
