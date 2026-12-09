<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getIconPath } from '../../icons';

	interface Props {
		children: Snippet;
		icon?: string;
		href?: string;
		onclick?: () => void;
		destructive?: boolean;
		/**
		 * Makes the item a checkable one (`menuitemcheckbox`) showing a checkmark
		 * when true. Leave it unset for a plain item. The menu does not flip it:
		 * update it from `onclick`.
		 */
		checked?: boolean;
		/** Shows the item dimmed. It stays focusable, as the menu pattern asks, but does nothing. */
		disabled?: boolean;
		class?: string;
	}

	let {
		children,
		icon,
		href,
		onclick,
		destructive = false,
		checked,
		disabled = false,
		class: className = ''
	}: Props = $props();

	// Security Note: iconPath is always from the hardcoded ICONS map, never user input.
	const iconPath = $derived(icon ? getIconPath(icon) : '');
	const checkable = $derived(checked !== undefined);
	const role = $derived(checkable ? 'menuitemcheckbox' : 'menuitem');

	function activate() {
		if (!disabled) onclick?.();
	}
</script>

{#snippet glyph(path: string, className: string)}
	<svg
		class={className}
		xmlns="http://www.w3.org/2000/svg"
		width="18"
		height="18"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
		focusable="false"
	>
		{@html path}
	</svg>
{/snippet}

{#snippet rowContent()}
	{#if checkable}
		<span class="menu-item-check" aria-hidden="true">
			{#if checked}{@render glyph(getIconPath('check'), 'menu-item-check-glyph')}{/if}
		</span>
	{/if}
	{#if icon}
		{@render glyph(iconPath, 'menu-item-icon')}
	{/if}
	<span class="menu-item-label">{@render children()}</span>
{/snippet}

{#if href && !disabled}
	<a
		{href}
		{role}
		aria-checked={checkable ? checked : undefined}
		tabindex="-1"
		class="menu-item {className}"
		class:destructive
	>
		{@render rowContent()}
	</a>
{:else}
	<button
		type="button"
		{role}
		aria-checked={checkable ? checked : undefined}
		aria-disabled={disabled ? 'true' : undefined}
		tabindex="-1"
		class="menu-item {className}"
		class:destructive
		class:disabled
		onclick={activate}
	>
		{@render rowContent()}
	</button>
{/if}

<style>
	.menu-item {
		display: flex;
		align-items: center;
		gap: 10px;
		box-sizing: border-box;
		width: 100%;
		/* iOS 26 rows are taller, and rounded concentric with the panel, which
		   insets them 8px (see Menu). The focus ring follows the rounding. */
		min-height: 44px;
		padding: 10px 16px;
		background: none;
		border: none;
		border-radius: calc(var(--glass-radius-xl) - 8px);
		font: inherit;
		font-size: 17px;
		text-align: start;
		text-decoration: none;
		color: var(--glass-fg, var(--color-text));
		cursor: pointer;
		--_danger-text: var(--color-danger-text, color-mix(in srgb, var(--color-danger) var(--glass-danger-text-strength, 25%), var(--glass-text-toward, white)));
	}

	.menu-item:hover {
		background: var(--glass-tone-hover-subtle, var(--glass-hover-subtle));
	}

	/* Before :active, so a held row shows its press fill: a menu moves focus
	   to the row under the pointer, and that focus matches :focus-visible. */
	.menu-item:focus-visible {
		background: var(--glass-tone-hover-subtle, var(--glass-hover-subtle));
	}

	/* Pressed, it shrinks a little, as on iOS, and not at all under reduced
	   motion, where --glass-motion-enabled is 0. scale changes no layout. The
	   ::after keeps the hit area where it was, so a press near the edge
	   still lands on the control when it lets go. */
	.menu-item:active {
		scale: calc(1 - 0.03 * var(--glass-motion-enabled));
		background: var(--glass-tone-press-subtle, var(--glass-active-subtle));
	}

	/* An empty layer over the control, the same size at rest. While held it
	   reaches 2% past each edge, more than the 1.5% the shrink takes in, so
	   the hit area stays where it was. It is always there, so a press does
	   not add or move a layer under the pointer. */
	.menu-item {
		position: relative;
	}

	.menu-item::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.menu-item:active::after {
		inset: -2%;
	}


	/* Shared focus ring, drawn inside because the container clips. :where keeps
	   it at zero specificity, so a page's own focus rules win. */
	:where(.menu-item:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		box-shadow: inset 0 0 0 calc(2 * var(--glass-focus-ring-width, 2px)) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the container cuts it off. Only the offset outranks it. */
	.menu-item:where(:focus-visible) {
		outline-offset: calc(-1 * var(--glass-focus-ring-width, 2px));
	}

	/* A page's own --color-danger-text first. Then, on a toned menu, as much
	   of the danger colour as holds 4.5:1 there (see adaptiveTone). Else the
	   theme's danger text. */
	.menu-item.destructive {
		color: var(--color-danger-text, var(--glass-fg-danger, var(--_danger-text)));
	}

	/* Dimmed, but still readable: WCAG exempts disabled controls from the
	   contrast minimum, and iOS greys them the same way. */
	.menu-item.disabled {
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)));
		opacity: 0.55;
		cursor: default;
	}

	.menu-item.disabled:hover,
	.menu-item.disabled:active {
		background: none;
		scale: none;
	}

	/* The checkmark column is kept on every checkable item, so labels line up
	   whether or not their item is checked. */
	.menu-item-check {
		display: inline-flex;
		flex-shrink: 0;
		width: 18px;
		justify-content: center;
	}

	.menu-item :global(.menu-item-icon),
	.menu-item :global(.menu-item-check-glyph) {
		flex-shrink: 0;
	}

	.menu-item-label {
		flex: 1;
		min-width: 0;
	}
</style>
