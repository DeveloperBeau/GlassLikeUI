<!-- Generated from skills/glasslikeui/components/Menu.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Menu, MenuItem, MenuSection, MenuSubmenu } from '../../src/lib';
	function copy(): void {}
	let grid = $state(false);
	function remove(): void {}
	let sort = $state('name');
</script>

<Menu morph>
  {#snippet label()}Options{/snippet}
  <MenuSection title="Edit" size="medium">
    <MenuItem icon="doc.on.doc" onclick={copy}>Copy</MenuItem>
    <MenuItem icon="trash" destructive onclick={remove}>Delete</MenuItem>
  </MenuSection>
  <MenuSection>
    <MenuItem checked={grid} onclick={() => (grid = !grid)}>Show grid</MenuItem>
    <MenuSubmenu label="Sort by">
      <MenuItem checked={sort === 'name'} onclick={() => (sort = 'name')}>Name</MenuItem>
      <MenuItem checked={sort === 'date'} onclick={() => (sort = 'date')}>Date</MenuItem>
    </MenuSubmenu>
  </MenuSection>
</Menu>
