<!-- Generated from skills/glasslikeui/components/GlassCard.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Button, GlassCard } from '../../src/lib';
	function manage(): void {}
</script>

<GlassCard padding="md">
  {#snippet header()}<strong>Storage</strong>{/snippet}
  <p>12 GB of 50 GB used.</p>
  {#snippet footer()}<Button variant="glass" type="button" onclick={manage}>Manage</Button>{/snippet}
</GlassCard>
