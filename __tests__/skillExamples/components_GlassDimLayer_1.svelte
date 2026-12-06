<!-- Generated from skills/glasslikeui/components/GlassDimLayer.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Glass, GlassDimLayer } from '../../src/lib';
	const hero = '/hero.jpg';
</script>

<div class="media" data-glass-backdrop="dark">
  <img src={hero} alt="Harbour at dusk" />
  <GlassDimLayer opacity={0.4} media />
  <Glass variant="clear" class="caption"><span>Harbour at dusk</span></Glass>
</div>

<style>
  .media { position: relative; }
  .media img { display: block; width: 100%; height: auto; }
  .media :global(.caption) { position: absolute; inset-inline: 16px; bottom: 16px; }
</style>
