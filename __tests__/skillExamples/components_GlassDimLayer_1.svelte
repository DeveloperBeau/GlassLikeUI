<!-- Generated from skills/glasslikeui/components/GlassDimLayer.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Glass, GlassDimLayer } from '../../src/lib';
	const hero = '/hero.jpg';
</script>

<div class="media" data-glass-backdrop="dark">
  <img src={hero} alt="Harbour at dusk" />
  <GlassDimLayer opacity={0.4} />
  <Glass variant="clear" class="caption"><span>Harbour at dusk</span></Glass>
</div>

<style>
  .media { position: relative; isolation: isolate; aspect-ratio: 16 / 9; }
  .media img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    z-index: -2; /* below the dim layer's -1, or it paints over the scrim */
  }
  .media :global(.caption) { position: absolute; inset-inline: 16px; bottom: 16px; }
</style>
