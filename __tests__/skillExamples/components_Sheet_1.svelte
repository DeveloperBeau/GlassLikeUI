<!-- Generated from skills/glasslikeui/components/Sheet.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Button, Sheet } from '../../src/lib';
	let isOpen = $state(false);
</script>

<Button type="button" onclick={() => (isOpen = true)}>Options</Button>
<Sheet bind:isOpen title="Options" detents={[{ height: 240 }, 'large']} initialDetent={{ height: 240 }}>
  <p>Sheet content</p>
</Sheet>
