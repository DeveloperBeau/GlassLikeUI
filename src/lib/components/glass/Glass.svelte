<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		INTENSITY_CONFIG,
		VARIANT_CONFIG,
		DEFAULT_VARIANT,
		DEFAULT_INTENSITY,
		type GlassVariant,
		type GlassIntensity
	} from '../../constants/variants';
	import { PADDING, type CornerRadius, type Padding } from '../../constants';
	import {
		glassShapeStyle,
		DEFAULT_GLASS_SHAPE,
		type GlassShape
	} from '../../constants/shapes';
	import { fromAction } from 'svelte/attachments';
	import { deviceMotion } from '../../actions/deviceMotion';
	import { adaptiveTone, type GlassTone } from '../../actions/adaptiveTone';

	interface Props {
		children: Snippet;
		variant?: GlassVariant;
		intensity?: GlassIntensity;
		tint?: string;
		cornerRadius?: CornerRadius;
		/** Overrides cornerRadius entirely. Mirrors SwiftUI's glassEffect(in:). */
		shape?: GlassShape;
		padding?: Padding;
		shadow?: boolean;
		interactive?: boolean;
		motion?: boolean;
		/**
		 * How the text on the glass picks its colour. `auto` flips it between
		 * dark and light to suit the backdrop, as iOS 26 does. `light` and `dark`
		 * force the tone for a backdrop of that kind. `theme` keeps the theme's
		 * text colours.
		 */
		tone?: GlassTone;
		/**
		 * Lets a Menu or anchored Popover opened inside float in place rather
		 * than in the top layer, so Safari on iOS 26 keeps drawing the page
		 * under its toolbar. While one is open, the card stops isolating its
		 * content: anything in it with a z-index other than 0 or a blend mode
		 * then stacks or blends with the page. Leave it off for such a card.
		 */
		floatInPlace?: boolean;
		class?: string;
		style?: string;
	}

	let {
		children,
		variant = DEFAULT_VARIANT,
		intensity = DEFAULT_INTENSITY,
		tint = '',
		cornerRadius = 'lg',
		shape = DEFAULT_GLASS_SHAPE,
		padding = 'md',
		shadow = true,
		interactive = false,
		motion = false,
		tone = 'auto',
		floatInPlace = false,
		class: className = '',
		style: customStyle = ''
	}: Props = $props();

	// Fall back to the documented defaults: an unrecognised variant or intensity
	// would otherwise read a property of undefined and crash the render.
	const cfg = $derived(INTENSITY_CONFIG[intensity] ?? INTENSITY_CONFIG[DEFAULT_INTENSITY]);
	const vcfg = $derived(VARIANT_CONFIG[variant] ?? VARIANT_CONFIG[DEFAULT_VARIANT]);
	const shapeStyle = $derived(glassShapeStyle(shape, cornerRadius));
	// Marks a surface that shows the tint, not a background of the page's own.
	// A forced tone is in the markup, so it is there before any script runs,
	// ready, as nothing will measure it.
	const forcedTone = $derived(tone === 'light' || tone === 'dark' ? tone : undefined);
	const hasTint = $derived(
		!!tint && !/(^|;)\s*background(-color|-image)?\s*:/i.test(customStyle)
	);
</script>

{#if motion}
	<div
		class="glass-surface has-rim {variant} {className}"
		data-glass-shape={shape}
		data-glass-tone={forcedTone}
		data-float-in-place={floatInPlace ? '' : undefined}
		data-glass-tone-ready={forcedTone ? '' : undefined}
		class:has-lensing={cfg.displacementScale > 0}
		class:has-tint={hasTint}
		class:has-shadow={shadow}
		class:is-interactive={interactive}
		{@attach fromAction(deviceMotion, () => ({}))}
		{@attach fromAction(adaptiveTone, () => ({ tone }))}
		style="
			--glass-blur: {cfg.blur}px;
			--glass-saturation: {cfg.saturation};
			--glass-displacement-scale: {cfg.displacementScale};
			--glass-opacity: {vcfg.opacityDark};
			--glass-radius: {shapeStyle.radius};
			{shapeStyle.aspectRatio ? `aspect-ratio: ${shapeStyle.aspectRatio};` : ''}
			{tint ? `--glass-surface-bg: ${tint};` : ''}
			padding: {PADDING[padding]};
			{customStyle}
		"
	>
		<span class="glass-rim" aria-hidden="true"></span>
		<div class="glass-content">
			{@render children()}
		</div>
	</div>
{:else}
	<div
		class="glass-surface has-rim {variant} {className}"
		data-glass-shape={shape}
		data-glass-tone={forcedTone}
		data-float-in-place={floatInPlace ? '' : undefined}
		data-glass-tone-ready={forcedTone ? '' : undefined}
		class:has-lensing={cfg.displacementScale > 0}
		class:has-tint={hasTint}
		class:has-shadow={shadow}
		class:is-interactive={interactive}
		{@attach fromAction(adaptiveTone, () => ({ tone }))}
		style="
			--glass-blur: {cfg.blur}px;
			--glass-saturation: {cfg.saturation};
			--glass-displacement-scale: {cfg.displacementScale};
			--glass-opacity: {vcfg.opacityDark};
			--glass-radius: {shapeStyle.radius};
			{shapeStyle.aspectRatio ? `aspect-ratio: ${shapeStyle.aspectRatio};` : ''}
			{tint ? `--glass-surface-bg: ${tint};` : ''}
			padding: {PADDING[padding]};
			{customStyle}
		"
	>
		<span class="glass-rim" aria-hidden="true"></span>
		<div class="glass-content">
			{@render children()}
		</div>
	</div>
{/if}

<style>
	/* Zero specificity, so a class passed to Glass can place the surface, such
	   as the TabView bar's position: fixed. */
	:where(.glass-surface) {
		position: relative;
	}

	.glass-surface {
		isolation: isolate;
		background: var(--glass-surface-bg);
		border-radius: var(--glass-radius, var(--glass-radius-lg));
		overflow: hidden;
		/* The adaptive tone (see adaptiveTone), or the colour around it. On
		   the color property currentColor is the inherited colour. The text
		   cross-fades as the tone flips, and switches at once under reduced
		   motion, where --transition is 0s. */
		color: var(--glass-fg, currentColor);
		font-family: var(--font-system);
	}

	/* Fades only once the first tone is in (see adaptiveTone). */
	.glass-surface:global([data-glass-tone-ready]) {
		transition: color var(--transition);
	}

	/* Three layers, painted in tree order at the same level: ::before blurs
	   the page behind the glass, .glass-rim draws the lens rim and sheen over
	   that, and .glass-content comes last, on top. The rim was ::after, which
	   paints after the content, so the content needed z-index 2 and the
	   surface its own stacking context to stay over it. As an element before
	   the content, it needs neither (see the release below). */
	.glass-surface::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 0;
		border-radius: inherit;
		backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturation));
		-webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturation));
		pointer-events: none;
	}

	.glass-rim {
		position: absolute;
		inset: 0;
		z-index: 0;
		border-radius: inherit;
		pointer-events: none;
		border: var(--glass-border-width) solid var(--glass-border);
		/* The lens rim: a thin specular line and a soft glow inside every edge,
		   the same on all four sides. No filter displaces the shape, so the
		   silhouette stays crisp, as iOS 26 glass does. */
		box-shadow:
			inset 0 0 0 0.5px var(--glass-highlight),
			inset 0 0 10px 0 rgba(255, 255, 255, 0.06);
		background: linear-gradient(
			var(--glass-highlight-angle),
			rgba(255, 255, 255, calc(0.05 * var(--glass-motion-enabled))) 0%,
			transparent 40%,
			transparent 60%,
			rgba(0, 0, 0, calc(0.03 * var(--glass-motion-enabled))) 100%
		);
		/* Normal blending. An overlay blend here made Chromium treat the surface as
		   its own backdrop root, so the backdrop layer blurred only the surface's
		   fill: no blur of the page, and the fill painted twice. */
	}

	/* Isolated, so a blend mode inside cannot reach the lens layers and a
	   z-index inside stays in the card. z-index auto overrides the 2 lens.css
	   gives markup without a rim element. */
	.glass-content {
		position: relative;
		z-index: auto;
		isolation: isolate;
		height: 100%;
	}

	/* On a card with floatInPlace, while a Menu or anchored Popover floats in
	   place inside (data-layer="page", see floatingLayer.ts), the surface and
	   its content stop isolating, so the panel's z-index lifts it over the
	   page, a later card and a fixed header included, rather than only over
	   this card. The glass paints the same either way; what the card holds
	   paints the same unless it has a z-index other than 0 or a blend mode.
	   An interactive card keeps its isolation: a panel never floats in place
	   in one (see floatingLayer.ts), but an engine without popover leaves a
	   panel there marked data-layer="page". */
	.glass-surface[data-float-in-place]:not(.is-interactive):has(:global([data-layer='page'])),
	.glass-surface[data-float-in-place]:not(.is-interactive):has(:global([data-layer='page'])) > .glass-content {
		isolation: auto;
	}

	/* Control shapes centre their content on both axes. The surface does the
	   centring rather than a percentage height on .glass-content: WebKit
	   resolves that percentage against the aspect-ratio box without removing
	   the padding, so the content overflowed and a circle label sat one
	   padding-width below centre. :where keeps callers able to override. */
	:where(.glass-surface[data-glass-shape='capsule']),
	:where(.glass-surface[data-glass-shape='circle']) {
		display: flex;
		align-items: center;
		justify-content: center;
	}

	:where(.glass-surface[data-glass-shape='capsule']) > .glass-content,
	:where(.glass-surface[data-glass-shape='circle']) > .glass-content {
		height: auto;
		min-width: 0;
		max-width: 100%;
		text-align: center;
	}

	:where(.glass-surface[data-glass-shape='circle']) > .glass-content {
		display: flex;
		align-items: center;
		justify-content: center;
	}

	/* A rect surface holding one text-level child (see GLASS_LONE_LABEL_ELEMENTS)
	   centres it the same way. The :has() guard keeps panels, cards and stacks,
	   whose child is a div or several children, laid out exactly as before. */
	:where(.glass-surface:has(> .glass-content > :global(:where(span, label, strong, b, em, small, svg, img):only-child))) {
		display: flex;
		align-items: center;
		justify-content: center;
	}

	:where(.glass-surface:has(> .glass-content > :global(:where(span, label, strong, b, em, small, svg, img):only-child))) > .glass-content {
		height: auto;
		min-width: 0;
		max-width: 100%;
		text-align: center;
	}

	.glass-surface.has-shadow {
		box-shadow:
			0 8px 32px -8px var(--glass-shadow),
			0 2px 8px -2px var(--glass-shadow);
	}

	.glass-surface.is-interactive {
		cursor: pointer;
		transition: transform var(--transition-fast), box-shadow var(--transition-fast);
	}
	.glass-surface.is-interactive:global([data-glass-tone-ready]) {
		transition: transform var(--transition-fast), box-shadow var(--transition-fast), color var(--transition);
	}
	.glass-surface.is-interactive:hover {
		transform: scale(calc(1 + 0.01 * var(--glass-motion-enabled)));
		box-shadow:
			0 12px 40px -8px var(--glass-shadow),
			0 4px 12px -2px var(--glass-shadow),
			0 0 0 1px var(--glass-highlight);
	}
	.glass-surface.is-interactive:active {
		transform: scale(calc(1 - 0.005 * var(--glass-motion-enabled)));
	}

	/* Reduced transparency: no blur, no lens and no blended highlight. Glass writes
	   its effect values inline, where no token can reach them, so the properties
	   that read them are replaced. The tokens make the background solid, and the
	   lens layer keeps only its thin rim, so contrast checkers can read it.
	   A tint is see-through, so a tinted surface paints it over an opaque base;
	   otherwise the background is left alone, so one of the page's own still wins.
	   :where keeps each rule as specific as the one it replaces. */
	@media (prefers-reduced-transparency: reduce) {
		.glass-surface:where(:not(.has-tint))::before {
			content: none;
		}
		.glass-surface::before {
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
		}
		.glass-rim {
			background: none;
			box-shadow: inset 0 0 0 0.5px var(--glass-highlight);
		}
		.glass-surface:where(.has-tint) {
			background: rgb(var(--glass-surface-color, 28, 28, 30));
		}
		.glass-surface:where(.has-tint)::before {
			background: var(--glass-surface-bg);
		}
	}
	:global(:where([data-reduced-transparency='true'])) .glass-surface:where(:not(.has-tint))::before {
		content: none;
	}
	:global(:where([data-reduced-transparency='true'])) .glass-surface::before {
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
	}
	:global(:where([data-reduced-transparency='true'])) .glass-rim {
		background: none;
		box-shadow: inset 0 0 0 0.5px var(--glass-highlight);
	}
	:global(:where([data-reduced-transparency='true'])) .glass-surface:where(.has-tint) {
		background: rgb(var(--glass-surface-color, 28, 28, 30));
	}
	:global(:where([data-reduced-transparency='true'])) .glass-surface:where(.has-tint)::before {
		background: var(--glass-surface-bg);
	}
</style>
