<!-- Generated from skills/glasslikeui/components/Alert.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Alert } from '../../src/lib';
	let isOpen = $state(false);
	function remove(): void {}
</script>

<Alert
  bind:isOpen
  title="Delete photo?"
  message="This photo will be deleted from all your devices."
  actions={[
    { label: 'Cancel', role: 'cancel' },
    { label: 'Delete', role: 'destructive', onclick: remove }
  ]}
/>
