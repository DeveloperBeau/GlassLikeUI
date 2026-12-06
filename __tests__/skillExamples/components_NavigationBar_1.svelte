<!-- Generated from skills/glasslikeui/components/NavigationBar.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { IconButton, NavigationBar, SymbolImage } from '../../src/lib';
	function save(): void {}
</script>

<NavigationBar title="Inbox" largeTitle>
  {#snippet trailing()}
    <IconButton label="Compose" variant="glass" type="button" onclick={save}><SymbolImage name="pencil" /></IconButton>
  {/snippet}
</NavigationBar>
