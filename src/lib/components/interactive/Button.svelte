<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import { glassButtonVars, type ButtonVariant } from '../../constants/variants';

	interface Props {
		children: Snippet;
		variant?: ButtonVariant;
		size?: 'sm' | 'md' | 'lg';
		fullWidth?: boolean;
		disabled?: boolean;
		href?: string | undefined;
		/** Anchor target (href only). target="_blank" gets rel="noopener noreferrer" unless rel is set. */
		target?: '_blank' | '_self' | '_parent' | '_top' | undefined;
		rel?: string | undefined;
		onclick?: ((e: MouseEvent) => void) | undefined;
		/** Native button type. Left unset, a button inside a form submits it (browser default). */
		type?: 'button' | 'submit' | 'reset' | undefined;
		class?: string;
	}

	let {
		children,
		variant = 'filled',
		size = 'md',
		fullWidth = false,
		disabled = false,
		href,
		target,
		rel,
		onclick,
		type,
		class: className = ''
	}: Props = $props();

	const sizeStyles = {
		sm: { padding: '8px 16px', fontSize: '0.875rem' },
		md: { padding: '12px 24px', fontSize: '1rem' },
		lg: { padding: '16px 32px', fontSize: '1.0625rem' }
	};

	const styles = $derived(sizeStyles[size]);

	// null for the solid variants, so they emit no backdrop-filter layer.
	const glass = $derived(glassButtonVars(variant));
	const glassStyle = $derived(
		glass
			? `--btn-glass-blur: ${glass.blur}px;
			--btn-glass-saturation: ${glass.saturation};
			--btn-glass-opacity: ${glass.opacity};`
			: ''
	);
</script>

{#if href}
	<!-- A disabled link keeps its element but loses its destination: with no href
	     it cannot be focused or followed. The role keeps it announced as a link. -->
	<a
		href={disabled ? undefined : href}
		target={disabled ? undefined : target}
		rel={disabled ? undefined : (rel ?? (target === '_blank' ? 'noopener noreferrer' : undefined))}
		role={disabled ? 'link' : undefined}
		aria-disabled={disabled ? 'true' : undefined}
		class="button variant-{variant} size-{size} {className}"
		class:full-width={fullWidth}
		class:disabled
		class:is-glass={!!glass}
		class:is-tinted={glass?.tinted}
		onclick={disabled ? undefined : onclick}
		{@attach fitFocusRing}
		style="
			--btn-padding: {styles.padding};
			--btn-font-size: {styles.fontSize};
			{glassStyle}
		"
	>
		{@render children()}
	</a>
{:else}
	<button
		class="button variant-{variant} size-{size} {className}"
		class:full-width={fullWidth}
		class:is-glass={!!glass}
		class:is-tinted={glass?.tinted}
		{disabled}
		{onclick}
		{type}
		{@attach fitFocusRing}
		style="
			--btn-padding: {styles.padding};
			--btn-font-size: {styles.fontSize};
			{glassStyle}
		"
	>
		{@render children()}
	</button>
{/if}

<style>
	.button {
		/* A <button> is border-box in the browser's own styles, an <a> is not.
		   Set for both, so a full width link keeps its padding inside its width. */
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: var(--btn-padding);
		font-size: var(--btn-font-size);
		font-weight: 500;
		font-family: inherit;
		border: none;
		border-radius: var(--glass-radius-full);
		cursor: pointer;
		text-decoration: none;
		transition: all var(--transition-fast);
		position: relative;
		overflow: hidden;
		/* The accent as text, from this button's own accent colour. */
		--_accent-text: var(--color-accent-text, color-mix(in srgb, var(--color-accent) var(--glass-accent-text-strength, 33%), var(--glass-text-toward, white)));
		--_accent-text-hover: var(--color-accent-text-hover, var(--color-accent-text, color-mix(in srgb, var(--color-accent) var(--glass-accent-text-strength-hover, 26%), var(--glass-text-toward, white))));
	}

	.button.full-width {
		width: 100%;
	}

	/* Shared focus ring. :where keeps it at zero specificity, so a page's own
	   focus rules win. */
	:where(.button:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
	}

	/* The same ring moved inside, for a part flush in a container that would clip
	   it (see focusRingFit). The label colour stands out on the part's own fill. */
	:where(.button:global([data-focus-ring='inset']):focus-visible) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the container cuts it off. Only the offset outranks it. */
	.button:global([data-focus-ring='inset']):where(:focus-visible) {
		outline-offset: calc(-2 * var(--glass-focus-ring-width, 2px));
	}

	.button.disabled {
		opacity: 0.5;
		pointer-events: none;
	}

	/* Filled variant */
	.button.variant-filled {
		background: var(--color-accent);
		color: var(--color-on-accent, white);
		box-shadow: 0 4px 16px -4px var(--color-accent-50);
	}

	.button.variant-filled:hover {
		background: var(--color-accent-hover);
		box-shadow: 0 8px 28px -6px var(--color-accent-50);
	}

	.button.variant-filled:active {
		background: var(--color-accent-active);
		box-shadow: 0 2px 10px -4px var(--color-accent-50);
	}

	/* Outlined variant */
	.button.variant-outlined {
		background: transparent;
		color: var(--_accent-text);
		border: 1.5px solid var(--color-accent);
	}

	.button.variant-outlined:hover {
		background: var(--color-accent-10);
		border-color: var(--color-accent-hover);
		color: var(--_accent-text-hover);
	}

	.button.variant-outlined:active {
		background: var(--color-accent-15);
	}

	/* Plain variant */
	.button.variant-plain {
		background: transparent;
		color: var(--_accent-text);
	}

	.button.variant-plain:hover {
		color: var(--_accent-text-hover);
		text-decoration: underline;
	}

	/* Tinted variant */
	.button.variant-tinted {
		background: var(--color-accent-15);
		color: var(--_accent-text);
	}

	.button.variant-tinted:hover {
		background: var(--color-accent-25);
		color: var(--_accent-text-hover);
	}

	.button.variant-tinted:active {
		background: var(--color-accent-10);
	}

	/* Glass variants (SwiftUI .glass / .glassProminent) */
	.button.is-glass {
		background: transparent;
		/* The theme's text colour when the page sets no --color-text, rather than
		   whatever the page inherits, which may be dark on the dark glass. */
		color: var(--color-text, var(--glass-text-color-default, #f5f5f7));
		isolation: isolate;
	}

	/* A page can restyle the fill with --glass-button-fill, and its hover and
	   pressed fills with --glass-button-fill-hover and -active. Unset, those two
	   follow --glass-button-fill if that is set. Reduced transparency reads none
	   of them. */

	/* Both layers sit at negative z-index inside the isolated button: behind the
	   label, which is unpositioned and would otherwise be painted over. */
	.button.is-glass::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		/* Smoked glass: whatever is behind, even white, the fill stays dark enough
		   for a light label at 4.5:1. A white fill cannot over a bright backdrop. */
		background: var(--glass-button-fill, rgba(62, 62, 64, 0.75));
		backdrop-filter: blur(var(--btn-glass-blur)) saturate(var(--btn-glass-saturation));
		-webkit-backdrop-filter: blur(var(--btn-glass-blur)) saturate(var(--btn-glass-saturation));
		pointer-events: none;
	}

	.button.is-glass::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		pointer-events: none;
		border: var(--glass-border-width) solid var(--glass-border);
		box-shadow: inset 0 1px 0 0 var(--glass-highlight);
	}

	.button.is-glass > :global(*) {
		position: relative;
		z-index: 2;
	}

	/* Deepens on hover and press: brightening would cost the label its contrast. */
	.button.is-glass:hover::before {
		background: var(--glass-button-fill-hover, var(--glass-button-fill, rgba(50, 50, 52, 0.75)));
	}

	.button.is-glass:active::before {
		background: var(--glass-button-fill-active, var(--glass-button-fill, rgba(38, 38, 40, 0.75)));
	}

	/* The light theme has a dark label, so its white fill is opaque enough to hold
	   it at 4.5:1 even over black, and brightens on hover and press. :where adds
	   no specificity, so the prominent and reduced transparency rules below still
	   win. */
	:global(:where(:root[data-theme='light'])) .button.is-glass::before {
		background: var(--glass-button-fill, rgba(255, 255, 255, 0.55));
	}

	:global(:where(:root[data-theme='light'])) .button.is-glass:hover::before {
		background: var(--glass-button-fill-hover, var(--glass-button-fill, rgba(255, 255, 255, 0.65)));
	}

	:global(:where(:root[data-theme='light'])) .button.is-glass:active::before {
		background: var(--glass-button-fill-active, var(--glass-button-fill, rgba(255, 255, 255, 0.75)));
	}

	/* Prominent glass: a see-through accent fill, shaded so the label holds 4.5:1
	   whatever is behind it. An accent label on an accent wash could not. */
	.button.is-glass.is-tinted {
		color: var(--color-on-accent, white);
	}

	.button.is-glass.is-tinted::before {
		background: color-mix(
			in srgb,
			color-mix(in srgb, var(--color-accent) 80%, black) 84%,
			transparent
		);
	}

	.button.is-glass.is-tinted:hover::before {
		background: color-mix(
			in srgb,
			color-mix(in srgb, var(--color-accent) 76%, black) 84%,
			transparent
		);
	}

	.button.is-glass.is-tinted:active::before {
		background: color-mix(
			in srgb,
			color-mix(in srgb, var(--color-accent) 72%, black) 84%,
			transparent
		);
	}

	/* Reduced transparency: no see-through layer, and a solid fill on the button
	   itself, where contrast checkers can read it and no fill or rule given to
	   ::before can cover it. Plain glass mixes its white fill into the surface
	   colour. Prominent glass becomes solid accent, shaded on hover and press from
	   the accent where the button is, so a wrapper's own accent carries through.
	   The attribute works on the root or on any ancestor. */
	@media (prefers-reduced-transparency: reduce) {
		.button.is-glass::before {
			content: none;
		}
		.button.is-glass {
			background: color-mix(
				in srgb,
				white calc(var(--btn-glass-opacity) * 93%),
				rgb(var(--glass-surface-color, 28, 28, 30))
			);
		}
		.button.is-glass:hover {
			background: color-mix(
				in srgb,
				white calc(var(--btn-glass-opacity) * 76%),
				rgb(var(--glass-surface-color, 28, 28, 30))
			);
		}
		.button.is-glass:active {
			background: color-mix(
				in srgb,
				white calc(var(--btn-glass-opacity) * 60%),
				rgb(var(--glass-surface-color, 28, 28, 30))
			);
		}
		.button.is-glass.is-tinted {
			color: var(--color-on-accent, white);
			background: var(--color-accent);
		}
		.button.is-glass.is-tinted:hover {
			background: color-mix(in srgb, var(--color-accent) 85%, black);
		}
		.button.is-glass.is-tinted:active {
			background: color-mix(in srgb, var(--color-accent) 85%, black);
		}
	}
	:global(:where([data-reduced-transparency='true'])) .button.is-glass::before {
		content: none;
	}
	:global(:where([data-reduced-transparency='true'])) .button.is-glass {
		background: color-mix(
			in srgb,
			white calc(var(--btn-glass-opacity) * 93%),
			rgb(var(--glass-surface-color, 28, 28, 30))
		);
	}
	:global(:where([data-reduced-transparency='true'])) .button.is-glass:hover {
		background: color-mix(
			in srgb,
			white calc(var(--btn-glass-opacity) * 76%),
			rgb(var(--glass-surface-color, 28, 28, 30))
		);
	}
	:global(:where([data-reduced-transparency='true'])) .button.is-glass:active {
		background: color-mix(
			in srgb,
			white calc(var(--btn-glass-opacity) * 60%),
			rgb(var(--glass-surface-color, 28, 28, 30))
		);
	}
	:global(:where([data-reduced-transparency='true'])) .button.is-glass.is-tinted {
		color: var(--color-on-accent, white);
		background: var(--color-accent);
	}
	:global(:where([data-reduced-transparency='true'])) .button.is-glass.is-tinted:hover {
		background: color-mix(in srgb, var(--color-accent) 85%, black);
	}
	:global(:where([data-reduced-transparency='true'])) .button.is-glass.is-tinted:active {
		background: color-mix(in srgb, var(--color-accent) 85%, black);
	}

	/* Destructive variant */
	.button.variant-destructive {
		background: var(--color-danger);
		color: var(--color-on-danger, white);
		box-shadow: 0 4px 16px -4px color-mix(in srgb, var(--color-danger) 50%, transparent);
	}

	.button.variant-destructive:hover {
		background: var(--color-danger-hover);
		box-shadow: 0 8px 28px -6px color-mix(in srgb, var(--color-danger) 50%, transparent);
	}

	.button.variant-destructive:active {
		background: var(--color-danger-active);
		box-shadow: 0 2px 10px -4px color-mix(in srgb, var(--color-danger) 50%, transparent);
	}
	/* The inner tone of the focus ring, filling the gap inside the outline. Two
	   tones hold 3:1 against any backdrop, which one cannot. Doubled and placed
	   last so the variant shadows do not hide it. */
	.button.button:focus-visible {
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}
</style>
