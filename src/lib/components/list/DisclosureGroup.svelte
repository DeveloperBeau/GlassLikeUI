<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		/** The content shown under the header while the group is open. */
		children: Snippet;
		/** The header text. Give `title` or `label`, so the header has a name. */
		title?: string;
		/** A header of your own in place of `title` and `subtitle`, such as a heading. */
		label?: Snippet;
		/** A second line under the title, as on a ListRow. */
		subtitle?: string;
		/** An icon before the title, as on a ListRow. */
		leading?: Snippet;
		/** Whether the content shows. Bind it to follow the user, or set it to start open. */
		open?: boolean;
		/** Groups with the same name open one at a time, as native details elements do. */
		name?: string;
		/** Whether a separator is drawn under the group. The last group in a list has none. */
		showDivider?: boolean;
		class?: string;
	}

	let {
		children,
		title = '',
		label,
		subtitle = '',
		leading,
		open = $bindable(false),
		name,
		showDivider = true,
		class: className = ''
	}: Props = $props();
</script>

<!-- A native details element, as SwiftUI's DisclosureGroup: it opens with no
     script, the browser's find in page opens it, and a screen reader hears
     expanded or collapsed from the summary. -->
<details class="disclosure-group {className}" class:has-divider={showDivider} bind:open {name}>
	<summary class="disclosure-header">
		{#if leading}
			<span class="disclosure-leading">{@render leading()}</span>
		{/if}
		{#if label}
			{@render label()}
		{:else}
			<span class="disclosure-main">
				<span class="disclosure-title">{title}</span>
				{#if subtitle}
					<span class="disclosure-subtitle">{subtitle}</span>
				{/if}
			</span>
		{/if}
		<svg
			class="disclosure-chevron"
			aria-hidden="true"
			focusable="false"
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="3"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<polyline points="9 18 15 12 9 6"></polyline>
		</svg>
	</summary>
	<div class="disclosure-content">
		{@render children()}
	</div>
</details>

<style>
	.disclosure-group {
		/* The same separator, highlight and secondary colours as a ListRow, so
		   the two sit in one List. Text on each holds 4.5:1. */
		--_separator: var(--glass-list-separator, rgba(84, 84, 88, 0.65));
		--_highlight: var(--glass-list-row-highlight, #3a3a3c);
		--_secondary: #aeaeb2;
		/* On toned glass (a plain List has no card, so its groups sit on the
		   glass) hover and press shade away from the label, as --glass-fg-wash
		   does. The tone's own hover and press tokens come first where the
		   stylesheet sets them. Off toned glass --glass-fg-wash is unset, so
		   these are unset too and the theme fills below apply. */
		--_tone-hover: color-mix(in srgb, var(--glass-fg-wash) 50%, transparent);
		--_tone-press: var(--glass-fg-wash);
		/* The chevron is secondary text, which holds 3:1 and more on every
		   fill the header takes. On toned glass it follows the tone. */
		--_chevron: var(--glass-fg-secondary, var(--color-text-secondary, var(--_secondary)));
		position: relative;
		display: block;
		width: 100%;
		/* The header and the content both sit on the card, or on the glass, so
		   both take the text colour that holds there. */
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default)));
	}

	:global(:where(:root[data-theme='light'])) .disclosure-group {
		--_separator: var(--glass-list-separator, rgba(60, 60, 67, 0.29));
		--_highlight: var(--glass-list-row-highlight, #d1d1d6);
		--_secondary: #545458;
	}

	/* More contrast: a firmer separator, as on a ListRow, and the chevron in
	   the label colour. */
	@media (prefers-contrast: more) {
		.disclosure-group {
			--_separator: var(--glass-list-separator, #8e8e93);
			--_chevron: var(--glass-fg, var(--color-text, var(--glass-text-color-default)));
		}
	}
	:global(:where([data-contrast='more'])) .disclosure-group {
		--_separator: var(--glass-list-separator, #8e8e93);
		--_chevron: var(--glass-fg, var(--color-text, var(--glass-text-color-default)));
	}

	/* The header is a ListRow: 44px with one line, 52px with a subtitle. */
	.disclosure-header {
		position: relative;
		/* Keeps its parts' z-index inside the header, so a glass card holding
		   it can let a menu float in place (see cardIsolation). */
		isolation: isolate;
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		padding: 6px 16px;
		box-sizing: border-box;
		/* No native triangle: the chevron stands in for it. */
		list-style: none;
		cursor: pointer;
		font-size: 17px;
		line-height: 22px;
		/* A tap selects no text, as on a ListRow that is a button. */
		-webkit-user-select: none;
		user-select: none;
		-webkit-tap-highlight-color: transparent;
	}

	.disclosure-header::-webkit-details-marker {
		display: none;
	}

	/* Only where a pointer can hover, so a tap on a touch screen leaves no
	   hover fill behind on the header. */
	@media (hover: hover) {
		.disclosure-header:hover {
			background: var(--glass-tone-hover-subtle, var(--_tone-hover, var(--glass-hover-subtle)));
		}
	}

	/* The iOS cell highlight while the header is held, as on a ListRow. */
	.disclosure-header:active {
		background: var(--glass-tone-press-subtle, var(--_tone-press, var(--_highlight)));
	}

	/* The summary is its own control, so it shrinks a little while held, as a
	   ListRow that is its own link or button does, and not at all under
	   reduced motion, where --glass-motion-enabled is 0. Not while a control
	   a page put in the header is held: :active reaches the summary then
	   too, and the shrink would move that control. */
	.disclosure-header:active:not(:has(a[href]:active)):not(:has(button:active)):not(:has(input:active)):not(:has(select:active)):not(:has(textarea:active)):not(:has([tabindex]:active)) {
		scale: calc(1 - 0.03 * var(--glass-motion-enabled));
	}

	/* An empty layer over the header, the same size at rest. While held it
	   reaches 2% past each edge, more than the 1.5% the shrink takes in, so a
	   press near the edge still lands on the header when it lets go. It sits
	   under the header's own parts, so a control in the header still takes
	   its clicks. */
	.disclosure-header::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.disclosure-header > :global(*) {
		position: relative;
		z-index: 1;
	}

	.disclosure-header:active::after {
		inset: -2%;
	}

	/* Shared focus ring, drawn inside because a List card clips. :where keeps
	   it at zero specificity, so a page's own focus rules win. */
	:where(.disclosure-header:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		box-shadow: inset 0 0 0 calc(2 * var(--glass-focus-ring-width, 2px)) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the card cuts it off. Only the offset outranks it. */
	.disclosure-header:where(:focus-visible) {
		outline-offset: calc(-1 * var(--glass-focus-ring-width, 2px));
	}

	.disclosure-leading {
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.disclosure-main {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.disclosure-subtitle {
		font-size: 13px;
		line-height: 18px;
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--_secondary)));
	}

	/* Trailing, pointing toward the end of the line while closed and down
	   while open, as in an iOS list. */
	.disclosure-chevron {
		flex-shrink: 0;
		width: 14px;
		height: 14px;
		margin-inline-start: auto;
		color: var(--_chevron);
		transition: rotate var(--transition-fast);
	}

	.disclosure-group[open] > .disclosure-header .disclosure-chevron {
		rotate: 90deg;
	}

	/* Right to left, the chevron points left while closed, then turns down. */
	.disclosure-chevron:dir(rtl) {
		scale: -1 1;
	}

	.disclosure-group[open] > .disclosure-header .disclosure-chevron:dir(rtl) {
		rotate: -90deg;
	}

	/* No turn under reduced motion, set for the page or for a section of it. */
	@media (prefers-reduced-motion: reduce) {
		.disclosure-chevron {
			transition: none;
		}
	}
	:global([data-reduced-motion='true']) .disclosure-chevron {
		transition: none;
	}

	/* The separator starts where the text does, as under a ListRow. */
	.disclosure-group.has-divider::after {
		content: '';
		position: absolute;
		inset-inline-start: 16px;
		inset-inline-end: 0;
		bottom: 0;
		border-bottom: 0.5px solid var(--_separator);
		pointer-events: none;
	}

	.disclosure-group:last-child::after {
		content: none;
	}

	@media (forced-colors: active) {
		.disclosure-group {
			--_separator: CanvasText;
		}

		.disclosure-chevron {
			color: CanvasText;
		}
	}
</style>
