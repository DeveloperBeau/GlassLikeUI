<script lang="ts">
	import { badgeDisplay, badgeSpokenText, DEFAULT_BADGE_MAX } from '../../constants/badge';

	interface Props {
		/**
		 * The badge text. With `count` or `dot` it is the words assistive
		 * technology reads instead, such as "3 unread messages".
		 */
		label?: string;
		/** A count, shown in a compact pill. Below 1 hides the badge; above `max` reads "99+". */
		count?: number;
		/** The largest count shown before it reads as `max` and a plus. Defaults to 99. */
		max?: number;
		/** Shows a dot with no text. Give `label` for the words read aloud. */
		dot?: boolean;
		/** `notification` is the red, white text badge of tab bars and app icons. */
		variant?: 'default' | 'accent' | 'notification';
		size?: 'sm' | 'md';
		class?: string;
	}

	let {
		label = '',
		count,
		max = DEFAULT_BADGE_MAX,
		dot = false,
		variant = 'default',
		size = 'md',
		class: className = ''
	}: Props = $props();

	// A plain label keeps the text badge it always was. count and dot use the
	// compact forms.
	const compact = $derived(dot || count !== undefined);
	const display = $derived(dot ? badgeDisplay(true) : badgeDisplay(count, max));
	const spoken = $derived(badgeSpokenText(display, label));
</script>

{#if !compact}
	<span class="badge variant-{variant} size-{size} {className}">
		{label}
	</span>
{:else if display.kind === 'dot'}
	<span class="badge form-dot variant-{variant} size-{size} {className}" data-badge-form="dot">
		<span class="badge-sr">{spoken}</span>
	</span>
{:else if display.kind === 'text'}
	<span class="badge form-count variant-{variant} size-{size} {className}" data-badge-form="count">
		{#if label.trim()}
			<span aria-hidden="true">{display.text}</span>
			<span class="badge-sr">{spoken}</span>
		{:else}
			{display.text}
		{/if}
	</span>
{/if}

<style>
	.badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--glass-radius-full);
		/* iOS draws a filled capsule with no outline, and sets the label
		   semibold. */
		border: none;
		font-weight: 600;
		white-space: nowrap;
		--_accent-text: var(--color-accent-text, color-mix(in srgb, var(--color-accent) var(--glass-accent-text-strength, 33%), var(--glass-text-toward, white)));
		/* A grey that holds 3:1 on the theme's pages, for the default dot. */
		--_dot: #8e8e93;
	}

	:global(:where(:root[data-theme='light'])) .badge {
		--_dot: #7c7c80;
	}

	.badge.size-sm {
		padding: 4px 10px;
		font-size: 0.6875rem;
	}

	.badge.size-md {
		padding: 6px 14px;
		font-size: 0.75rem;
	}

	/* The compact count pill: as tall as it is wide for one digit, growing for
	   more. Tabular figures keep a changing count from shifting. */
	.badge.form-count {
		box-sizing: border-box;
		min-width: 20px;
		height: 20px;
		padding: 0 6px;
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}

	.badge.form-count.size-sm {
		min-width: 16px;
		height: 16px;
		padding: 0 4px;
		font-size: 0.625rem;
	}

	.badge.form-dot {
		box-sizing: border-box;
		width: 10px;
		height: 10px;
		padding: 0;
	}

	.badge.form-dot.size-sm {
		width: 8px;
		height: 8px;
	}

	.badge.variant-default {
		/* On toned glass the fill leans away from the text (--glass-fg-wash) and
		   the text follows the tone (see adaptiveTone). Elsewhere both are the
		   theme's. */
		background: var(--glass-fg-wash, var(--glass-badge-bg));
		color: var(--glass-fg-secondary, var(--color-text-secondary));
	}

	/* A tint of the accent with the label in the accent, as iOS tints a
	   capsule. */
	.badge.variant-accent {
		background: var(--color-accent-15);
		color: var(--_accent-text);
	}

	/* White on the danger red (#d23c3c by default) is 4.7:1, above the 4.5:1
	   that small text needs. iOS's own system red would be 3.6:1. */
	.badge.variant-notification {
		background: var(--glass-badge-notification-bg, var(--color-danger));
		color: var(--glass-badge-notification-text, #ffffff);
	}

	/* A dot has no text to carry it, so it is drawn solid, at 3:1 or more on
	   the page: grey, or the accent as text. On toned glass the grey follows
	   the tone. */
	.badge.form-dot.variant-default {
		background: var(--glass-fg-secondary, var(--_dot));
	}

	.badge.form-dot.variant-accent {
		background: var(--_accent-text);
	}

	/* More contrast keeps an edge round every badge, as the old border did. */
	@media (prefers-contrast: more) {
		.badge {
			border: var(--glass-border-width) solid currentColor;
		}
	}
	:global(:where([data-contrast='more'])) .badge {
		border: var(--glass-border-width) solid currentColor;
	}

	/* Forced colours drop the fill, so an outline keeps the capsule's edge.
	   No variant sets a border of its own, so this one applies to them all. */
	@media (forced-colors: active) {
		.badge {
			border: 1px solid CanvasText;
		}
	}

	/* Read by assistive technology, not drawn. */
	.badge-sr {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip: rect(0 0 0 0);
		clip-path: inset(50%);
		white-space: nowrap;
		border: 0;
	}
</style>
