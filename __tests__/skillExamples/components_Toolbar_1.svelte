<!-- Generated from skills/glasslikeui/components/Toolbar.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { IconButton, SymbolImage, Toolbar, ToolbarItemGroup, ToolbarSpacer } from '../../src/lib';
	function remove(): void {}
	function save(): void {}
</script>

<Toolbar label="Editing">
  <ToolbarItemGroup label="Markup">
    <IconButton label="Draw" type="button" onclick={save}><SymbolImage name="pencil" /></IconButton>
    <IconButton label="Tag" type="button" onclick={save}><SymbolImage name="tag" /></IconButton>
  </ToolbarItemGroup>
  <ToolbarSpacer />
  <ToolbarItemGroup>
    <IconButton label="Delete" type="button" onclick={remove}><SymbolImage name="trash" /></IconButton>
  </ToolbarItemGroup>
</Toolbar>
