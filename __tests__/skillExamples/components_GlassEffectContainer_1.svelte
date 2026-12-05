<!-- Generated from skills/glasslikeui/components/GlassEffectContainer.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { GlassEffectContainer, IconButton, SymbolImage } from '../../src/lib';
	function save(): void {}
	function share(): void {}
</script>

<GlassEffectContainer spacing="xs">
  <IconButton label="Bold" variant="glass" type="button" onclick={save}><SymbolImage name="textformat" /></IconButton>
  <IconButton label="Link" variant="glass" type="button" onclick={share}><SymbolImage name="link" /></IconButton>
</GlassEffectContainer>
