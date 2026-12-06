<!--
  Dim layer companion for variant="clear". Apply beneath clear glass over
  media-rich content to keep controls legible. It covers its nearest
  positioned ancestor.

  Over an image or video element, pass media and place the layer after the
  media and before the Glass, inside the positioned container that holds both:

    <div style="position: relative">
      <img src="..." alt="..." />
      <GlassDimLayer media />
      <Glass variant="clear">...</Glass>
    </div>

  Without media it sits behind the container's in-flow content, for a
  container whose media is its own background image.
-->
<script lang="ts">
	interface Props {
		opacity?: number;
		gradient?: boolean;
		/**
		 * Dim media elements (img, video, canvas) in the same container. The
		 * layer then paints over in-flow content before it and under positioned
		 * content after it, such as the Glass. Off by default, which keeps the
		 * layer behind the container's in-flow content, for a background image.
		 */
		media?: boolean;
		class?: string;
	}

	let { opacity = 0.35, gradient = true, media = false, class: className = '' }: Props = $props();
</script>

<div
	class="glass-dim-layer {className}"
	class:solid={!gradient}
	class:over-media={media}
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

	/* At z-index -1 the layer paints before in-flow content, so an img or video
	   beside it covers it and nothing is dimmed. At 0 it paints after in-flow
	   content and, in document order, before positioned content that follows,
	   such as the Glass. */
	.glass-dim-layer.over-media {
		z-index: 0;
	}
</style>
