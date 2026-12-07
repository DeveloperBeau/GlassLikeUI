<!-- Generated from skills/glasslikeui/components/SearchField.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { SearchField } from '../../src/lib';
	let query = $state('');
</script>

<SearchField label="Search recipes" bind:value={query} onsubmit={(text) => console.log(text)} />
<SearchField variant="glass" bind:value={query} />
