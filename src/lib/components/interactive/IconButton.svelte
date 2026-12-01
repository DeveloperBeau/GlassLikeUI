<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fitFocusRing } from '../../actions/focusRingFit';

	interface Props {
		children: Snippet;
		variant?: 'plain' | 'filled';
		size?: 'sm' | 'md' | 'lg';
		label?: string | undefined;
		onclick?: ((e: MouseEvent) => void) | undefined;
		disabled?: boolean;
		/** Native button type. Left unset, a button inside a form submits it (browser default). */
		type?: 'button' | 'submit' | 'reset' | undefined;
		class?: string;
	}

	let {
		children,
		variant = 'plain',
		size = 'md',
		label = '',
		onclick,
		disabled = false,
		type,
		class: className = ''
	}: Props = $props();

	const sizeMap = {
		sm: 32,
		md: 40,
		lg: 48
	};
</script>

<button
	class="icon-button variant-{variant} size-{size} {className}"
	aria-label={label}
	title={label}
	{onclick}
	{disabled}
	{type}
	{@attach fitFocusRing}
	style="--btn-size: {sizeMap[size]}px"
>
	{@render children()}
</button>

<style>
	.icon-button {
		display: flex;
		align-items: center;
		justify-content: center;
		width: var(--btn-size);
		height: var(--btn-size);
		border: none;
		border-radius: var(--glass-radius-full);
		cursor: pointer;
		transition: all var(--transition-fast);
		background: transparent;
		color: var(--color-text-secondary);
	}

	.icon-button:hover {
		color: var(--color-text);
	}

	/* Shared focus ring. :where keeps it at zero specificity, so a page's own
	   focus rules win. */
	:where(.icon-button:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* The same ring moved inside, for a part flush in a container that would clip
	   it (see focusRingFit). The label colour stands out on the part's own fill. */
	:where(.icon-button:global([data-focus-ring='inset']):focus-visible) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the container cuts it off. Only the offset outranks it. */
	.icon-button:global([data-focus-ring='inset']):where(:focus-visible) {
		outline-offset: calc(-2 * var(--glass-focus-ring-width, 2px));
	}

	.icon-button:disabled {
		opacity: 0.5;
		pointer-events: none;
	}

	.icon-button.variant-plain {
		background: transparent;
	}

	.icon-button.variant-plain:hover {
		background: var(--glass-hover-subtle);
	}

	.icon-button.variant-filled {
		background: var(--color-accent);
		color: var(--color-on-accent, white);
	}

	.icon-button.variant-filled:hover {
		background: var(--color-accent-hover);
	}
</style>
