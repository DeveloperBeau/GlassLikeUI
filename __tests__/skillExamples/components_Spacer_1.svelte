<!-- Generated from skills/glasslikeui/components/Spacer.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { HStack, IconButton, Spacer, SymbolImage } from '../../src/lib';
	function close(): void {}
</script>

<HStack>
  <span>Title</span>
  <Spacer />
  <IconButton label="Close" type="button" onclick={close}><SymbolImage name="xmark" /></IconButton>
</HStack>
