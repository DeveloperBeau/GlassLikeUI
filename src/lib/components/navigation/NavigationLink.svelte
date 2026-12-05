<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fitFocusRing } from '../../actions/focusRingFit';

	interface Props {
		children: Snippet;
		href: string;
		active?: boolean;
		class?: string;
	}

	let {
		children,
		href,
		active = false,
		class: className = ''
	}: Props = $props();
</script>

<a {href} class="navigation-link {className}" class:active aria-current={active ? 'page' : undefined}
	{@attach fitFocusRing}
>
	{@render children()}
</a>

<style>
	.navigation-link {
		display: inline-flex;
		align-items: center;
		padding: 8px 16px;
		font-size: 0.875rem;
		font-weight: 500;
		/* The adaptive tone of the glass it sits on (see adaptiveTone), or the
		   theme colour. */
		color: var(--glass-fg-secondary, var(--color-text-secondary));
		text-decoration: none;
		border-radius: var(--glass-radius-full);
		transition: color var(--transition-spring);
		position: relative;
		z-index: 1;
	}

	/* Shared focus ring. :where keeps it at zero specificity, so a page's own
	   focus rules win. */
	:where(.navigation-link:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* The same ring moved inside, for a part flush in a container that would clip
	   it (see focusRingFit). The label colour stands out on the part's own fill. */
	:where(.navigation-link:global([data-focus-ring='inset']):focus-visible) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the container cuts it off. Only the offset outranks it. */
	.navigation-link:global([data-focus-ring='inset']):where(:focus-visible) {
		outline-offset: calc(-2 * var(--glass-focus-ring-width, 2px));
	}

	.navigation-link:hover {
		color: var(--glass-fg, var(--color-text));
	}

	/* The active link has a fill of its own, as a filled Button does, so its label
	   holds 4.5:1 over any page or bar behind it. */
	.navigation-link.active {
		background: var(--color-accent);
		color: var(--color-on-accent, white);
		transition: color var(--transition-spring), background-color var(--transition-spring);
	}

	.navigation-link.active:hover {
		background: var(--color-accent-hover);
		color: var(--color-on-accent, white);
	}

	.navigation-link.active:active {
		background: var(--color-accent-active);
	}
</style>
