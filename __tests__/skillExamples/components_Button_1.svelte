<!-- Generated from skills/glasslikeui/components/Button.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Button, HStack } from '../../src/lib';
	function discard(): void {}
	function remove(): void {}
</script>

<HStack spacing="sm">
  <Button variant="glass" type="button" onclick={discard}>Cancel</Button>
  <Button variant="glassProminent" buttonRole="confirm" type="submit">Save</Button>
  <Button variant="tinted" buttonRole="destructive" type="button" onclick={remove}>Delete</Button>
  <Button href="/docs" variant="plain">Read the docs</Button>
</HStack>
