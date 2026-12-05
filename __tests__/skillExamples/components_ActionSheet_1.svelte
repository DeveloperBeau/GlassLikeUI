<!-- Generated from skills/glasslikeui/components/ActionSheet.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { ActionSheet } from '../../src/lib';
	function discard(): void {}
	let isOpen = $state(false);
	function save(): void {}
	let source = $state<HTMLElement>();
</script>

<button bind:this={source} type="button" onclick={() => (isOpen = true)}>Discard</button>
<ActionSheet
  bind:isOpen
  anchor={source}
  title="Discard this draft?"
  actions={[
    { label: 'Discard Draft', role: 'destructive', onclick: discard },
    { label: 'Save Draft', onclick: save },
    { label: 'Cancel', role: 'cancel' }
  ]}
/>
