<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		DEFAULT_PROGRESS_LABEL,
		DEFAULT_PROGRESS_VIEW_STYLE,
		PROGRESS_SIZE_PX,
		isDeterminate,
		progressAria,
		progressFraction,
		resolveProgressStyle,
		ringDash,
		spinnerSpokeOpacities,
		type ProgressSize,
		type ProgressViewStyle
	} from '../../constants/progress';

	interface Props {
		/** Completed amount. Leave unset (or null) for an indeterminate view. */
		value?: number | null | undefined;
		/** The value that means complete. Defaults to 1, as in SwiftUI. */
		total?: number;
		/** `automatic` draws a bar when determinate and a spinner when not. */
		progressViewStyle?: ProgressViewStyle;
		size?: ProgressSize;
		/** Visible label, which also names the progressbar. */
		label?: string | undefined;
		/** A custom label, in place of `label`. */
		children?: Snippet | undefined;
		/** Visible text for the current value, such as "40%". Also read as aria-valuetext. */
		currentValueLabel?: string | undefined;
		/** Accessible name when there is no visible label. Defaults to "Loading", so the progressbar is never nameless. */
		accessibilityLabel?: string | undefined;
		/** Sets the view on a glass platter. */
		glass?: boolean;
		class?: string;
	}

	let {
		value,
		total = 1,
		progressViewStyle = DEFAULT_PROGRESS_VIEW_STYLE,
		size = 'md',
		label,
		children,
		currentValueLabel,
		accessibilityLabel,
		glass = false,
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const labelId = `${uid}-label`;

	const determinate = $derived(isDeterminate(value));
	const fraction = $derived(progressFraction(value, total));
	const shape = $derived(resolveProgressStyle(progressViewStyle, determinate));
	const aria = $derived(progressAria(value, total, currentValueLabel));
	const px = $derived(PROGRESS_SIZE_PX[size] ?? PROGRESS_SIZE_PX.md);
	const hasLabel = $derived(!!children || !!label);
	const valueLabelId = `${uid}-value`;
	// A progressbar needs a name (axe aria-progressbar-name).
	const fallbackName = $derived(accessibilityLabel || DEFAULT_PROGRESS_LABEL);
	const spokes = spinnerSpokeOpacities();
	// A 20 unit view box, scaled to the size; the ring's stroke sits inside it.
	const RING_RADIUS = 8.5;
	const dash = $derived(ringDash(fraction ?? 0, RING_RADIUS));
</script>

<div
	class="progress-view style-{shape} size-{size} {className}"
	class:determinate
	class:indeterminate={!determinate}
	class:is-glass={glass}
	data-progress-style={shape}
	role="progressbar"
	aria-labelledby={hasLabel ? labelId : undefined}
	aria-label={hasLabel ? undefined : fallbackName}
	aria-describedby={!determinate && currentValueLabel ? valueLabelId : undefined}
	{...aria}
	style="--progress-fraction: {fraction ?? 0}; --progress-diameter: {px.diameter}px; --progress-track: {px.track}px;"
>
	<!-- As on iOS: the label sits above a bar and below a spinner or ring, with
	     the value label last either way. DOM order, so reading order matches. -->
	{#if shape === 'linear'}
		{@render labelText()}
	{/if}

	{#if shape === 'linear'}
		<span class="progress-track" aria-hidden="true">
			<span class="progress-fill"></span>
		</span>
	{:else if determinate}
		<svg class="progress-ring" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
			<circle class="ring-track" cx="10" cy="10" r={RING_RADIUS} />
			<circle
				class="ring-fill"
				cx="10"
				cy="10"
				r={RING_RADIUS}
				stroke-dasharray={dash.length}
				stroke-dashoffset={dash.offset}
			/>
		</svg>
	{:else}
		<svg class="progress-spinner" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
			{#each spokes as opacity, i (i)}
				<line
					x1="10"
					y1="2"
					x2="10"
					y2="5.5"
					opacity={opacity}
					transform="rotate({-i * (360 / spokes.length)} 10 10)"
				/>
			{/each}
		</svg>
	{/if}

	{#if shape !== 'linear'}
		{@render labelText()}
	{/if}

	{#if currentValueLabel}
		<!-- A progressbar's children are presentational, so the text reaches assistive
		     tech as aria-valuetext (determinate) or aria-describedby (indeterminate). -->
		<span class="progress-value-label" id={valueLabelId} aria-hidden={determinate ? 'true' : undefined}>{currentValueLabel}</span>
	{/if}
</div>

{#snippet labelText()}
	{#if hasLabel}
		<span class="progress-label" id={labelId}>
			{#if children}{@render children()}{:else}{label}{/if}
		</span>
	{/if}
{/snippet}

<style>
	.progress-view {
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		/* The adaptive tone of the glass it sits on (see adaptiveTone), or the
		   theme colour. The glass platter starts afresh (glasslikeui.css), so it
		   keeps the theme colour its own fill was made for. */
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)));
		font-size: 0.9375rem;
		box-sizing: border-box;
		position: relative;
	}

	/* A bar fills the width it is given, label above and value below. */
	.progress-view.style-linear {
		display: flex;
		align-items: stretch;
		width: 100%;
	}

	.progress-label {
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)));
	}

	.progress-value-label {
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--glass-text-color-default, #f5f5f7)));
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
	}

	/* Linear: a translucent track, as iOS's system fill, with an accent bar. */
	.progress-track {
		position: relative;
		display: block;
		height: var(--progress-track);
		border-radius: var(--glass-radius-full, 9999px);
		background: var(--glass-progress-track, rgba(120, 120, 128, 0.36));
		overflow: hidden;
	}

	.progress-fill {
		position: absolute;
		inset-block: 0;
		inset-inline-start: 0;
		border-radius: inherit;
		background: var(--color-accent);
	}

	/* Logical size, so the bar grows from the right under dir="rtl". */
	.determinate .progress-fill {
		inline-size: calc(var(--progress-fraction) * 100%);
		transition: inline-size var(--transition-fast, 150ms ease);
	}

	.indeterminate .progress-fill {
		inline-size: 30%;
		animation: progress-slide 1.4s ease-in-out infinite;
	}

	.progress-ring,
	.progress-spinner {
		display: block;
		width: var(--progress-diameter);
		height: var(--progress-diameter);
	}

	.ring-track,
	.ring-fill {
		fill: none;
		stroke-width: 3;
	}

	.ring-track {
		stroke: var(--glass-progress-track, rgba(120, 120, 128, 0.36));
	}

	/* Starts at twelve o'clock and runs clockwise. */
	.ring-fill {
		stroke: var(--color-accent);
		stroke-linecap: round;
		transform: rotate(-90deg);
		transform-origin: 50% 50%;
		transition: stroke-dashoffset var(--transition-fast, 150ms ease);
	}

	/* The iOS activity indicator: grey spokes, stepping round once a second. */
	.progress-spinner {
		color: var(--progress-spinner-color, var(--glass-fg-secondary, var(--color-text-secondary, var(--glass-text-color-default, #f5f5f7))));
		animation: progress-spin 1s steps(8, end) infinite;
	}

	.progress-spinner line {
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}

	/* Glass platter: a blurred capsule behind the whole view. */
	.progress-view.is-glass {
		padding: 10px 14px;
		border-radius: var(--glass-radius-lg, 16px);
		background: var(--glass-surface-bg, rgba(28, 28, 30, 0.3));
		backdrop-filter: blur(20px) saturate(1.8);
		-webkit-backdrop-filter: blur(20px) saturate(1.8);
		border: var(--glass-border-width, 0.5px) solid var(--glass-border, rgba(255, 255, 255, 0.12));
		box-shadow: inset 0 1px 0 0 var(--glass-highlight, rgba(255, 255, 255, 0.08));
	}

	@keyframes progress-spin {
		to {
			transform: rotate(360deg);
		}
	}

	@keyframes progress-slide {
		from {
			inset-inline-start: -30%;
		}
		to {
			inset-inline-start: 100%;
		}
	}

	@keyframes progress-pulse {
		50% {
			opacity: 0.45;
		}
	}

	/* Reduced motion: nothing spins or slides. A slow fade still says busy;
	   a determinate bar jumps to its value. */
	@media (prefers-reduced-motion: reduce) {
		.progress-spinner {
			animation: progress-pulse 2s ease-in-out infinite;
		}
		.indeterminate .progress-fill {
			inline-size: 100%;
			animation: progress-pulse 2s ease-in-out infinite;
		}
		.determinate .progress-fill,
		.ring-fill {
			transition: none;
		}
	}
	:global([data-reduced-motion='true']) .progress-spinner {
		animation: progress-pulse 2s ease-in-out infinite;
	}
	:global([data-reduced-motion='true']) .indeterminate .progress-fill {
		inline-size: 100%;
		animation: progress-pulse 2s ease-in-out infinite;
	}
	:global([data-reduced-motion='true']) .determinate .progress-fill,
	:global([data-reduced-motion='true']) .ring-fill {
		transition: none;
	}

	/* Reduced transparency: a solid platter. */
	@media (prefers-reduced-transparency: reduce) {
		.progress-view.is-glass {
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
			background: rgb(var(--glass-surface-color, 28, 28, 30));
		}
	}
	:global(:where([data-reduced-transparency='true'])) .progress-view.is-glass {
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
		background: rgb(var(--glass-surface-color, 28, 28, 30));
	}
</style>
