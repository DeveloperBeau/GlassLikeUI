<!--
  Dim layer companion for variant="clear". Apply beneath clear glass over
  media-rich content to keep controls legible. Place it inside the positioned
  container that holds the media, after the media and before the Glass:

    <div style="position: relative">
      <img src="..." alt="..." />
      <GlassDimLayer />
      <Glass variant="clear">...</Glass>
    </div>
-->
<script lang="ts">
	interface Props {
		opacity?: number;
		gradient?: boolean;
		class?: string;
	}

	let { opacity = 0.35, gradient = true, class: className = '' }: Props = $props();
</script>

<div
	class="glass-dim-layer {className}"
	class:solid={!gradient}
	style="--dim-opacity: {opacity};"
	aria-hidden="true"
></div>

<style>
	.glass-dim-layer {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		background: linear-gradient(
			to bottom,
			rgba(0, 0, 0, calc(var(--dim-opacity) * 0.5)) 0%,
			rgba(0, 0, 0, var(--dim-opacity)) 100%
		);
	}
	.glass-dim-layer.solid {
		background: rgba(0, 0, 0, var(--dim-opacity));
	}

	/* Next to media in the same container, z-index -1 paints the layer before
	   the media, which is in-flow content, so the media covers it and nothing
	   is dimmed. There the layer comes up to z-index 0: over the media, and
	   under positioned content after it, such as the Glass. A container whose
	   media is its own background image keeps -1, so text in it stays on top. */
	:global(:has(> img)) > .glass-dim-layer,
	:global(:has(> picture)) > .glass-dim-layer,
	:global(:has(> video)) > .glass-dim-layer,
	:global(:has(> canvas)) > .glass-dim-layer,
	:global(:has(> svg)) > .glass-dim-layer,
	:global(:has(> iframe)) > .glass-dim-layer {
		z-index: 0;
	}
</style>
