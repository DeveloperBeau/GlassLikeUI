<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import { glassButtonVars } from '../../constants/variants';
	import { ariaLabelFor, warnIfUnnamed } from '../../actions/accessibleName';

	interface BaseProps {
		children: Snippet;
		/** `glass` and `glassProminent` are the iOS 26 toolbar glass buttons. */
		variant?: 'plain' | 'filled' | 'glass' | 'glassProminent';
		size?: 'sm' | 'md' | 'lg';
		onclick?: ((e: MouseEvent) => void) | undefined;
		disabled?: boolean;
		/** Native button type. Left unset, a button inside a form submits it (browser default). */
		type?: 'button' | 'submit' | 'reset' | undefined;
		class?: string;
	}

	/**
	 * An icon-only button needs a name: `label`, which is also the tooltip,
	 * `aria-label`, or `aria-labelledby` pointing at visible text. All three are
	 * optional in the type, so a wrapper can forward an optional label and a
	 * page can spread a record of attributes. A button left without any of them
	 * logs a warning in development.
	 */
	interface NameProps {
		/** The accessible name and tooltip. */
		label?: string | undefined;
		/** The accessible name, when it should differ from the tooltip or there is none. */
		'aria-label'?: string | undefined;
		/** The id of the element whose text names the button. */
		'aria-labelledby'?: string | undefined;
	}

	/**
	 * Any other button attribute, such as aria-expanded, aria-controls, id or a
	 * data attribute, is passed to the button.
	 */
	type RestProps = Omit<HTMLButtonAttributes, keyof BaseProps | keyof NameProps | 'style'>;

	type Props = BaseProps & NameProps & RestProps;

	let {
		children,
		variant = 'plain',
		size = 'md',
		label,
		'aria-label': ariaLabel,
		'aria-labelledby': ariaLabelledby,
		onclick,
		disabled = false,
		type,
		class: className = '',
		title: ownTitle,
		...rest
	}: Props = $props();

	// null for plain and filled, so they emit no backdrop layer.
	const glass = $derived(glassButtonVars(variant));
	const glassStyle = $derived(
		glass
			? `; --btn-glass-blur: ${glass.blur}px; --btn-glass-saturation: ${glass.saturation}; --btn-glass-opacity: ${glass.opacity};`
			: ''
	);

	// An empty aria-label would name the button with nothing, so leave it out.
	const accessibleLabel = $derived(ariaLabelFor({ label, ariaLabel }));
	const tooltip = $derived(ownTitle ?? (label?.trim() ? label : undefined));

	$effect(() => {
		warnIfUnnamed('IconButton', { label, ariaLabel, ariaLabelledby });
	});

	const sizeMap = {
		sm: 32,
		md: 40,
		lg: 48
	};
</script>

<button
	{...rest}
	class="icon-button variant-{variant} size-{size} {className}"
	aria-label={accessibleLabel}
	aria-labelledby={ariaLabelledby}
	title={tooltip}
	{onclick}
	{disabled}
	{type}
	class:is-glass={!!glass}
	class:is-tinted={glass?.tinted}
	{@attach fitFocusRing}
	style="--btn-size: {sizeMap[size]}px{glassStyle}"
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
		/* The adaptive tone of the glass it sits on (see adaptiveTone), or the
		   theme colour. */
		color: var(--glass-fg-secondary, var(--color-text-secondary));
	}

	.icon-button:hover {
		color: var(--glass-fg, var(--color-text));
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
		background: var(--glass-tone-hover-subtle, var(--glass-hover-subtle));
	}

	/* Pressed, it shrinks a little, as on iOS, and not at all under reduced
	   motion, where --glass-motion-enabled is 0. scale changes no layout. The
	   ::after keeps the hit area where it was, so a press near the edge
	   still lands on the control when it lets go. */
	.icon-button.variant-plain:active {
		scale: calc(1 - 0.03 * var(--glass-motion-enabled));
	}

	/* An empty layer over the control, the same size at rest. While held it
	   reaches 2% past each edge, more than the 1.5% the shrink takes in, so
	   the hit area stays where it was. It is always there, so a press does
	   not add or move a layer under the pointer. */
	.icon-button.variant-plain {
		position: relative;
	}

	.icon-button.variant-plain::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.icon-button.variant-plain:active::after {
		inset: -2%;
	}

	.icon-button.variant-filled {
		background: var(--color-accent);
		color: var(--color-on-accent, white);
	}

	.icon-button.variant-filled:hover {
		background: var(--color-accent-hover);
	}
	/* Glass variants, the iOS 26 toolbar glass buttons. The same layers and
	   fills as the glass Button, so the two cannot drift apart (a test compares
	   them). */
	.icon-button.is-glass {
		position: relative;
		transition: all var(--transition-fast), scale 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
		background: transparent;
		/* The theme's text colour when the page sets no --color-text, rather than
		   whatever the page inherits, which may be dark on the dark glass. */
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)));
		isolation: isolate;
	}

	/* A page can restyle the fill with --glass-button-fill, and its hover and
	   pressed fills with --glass-button-fill-hover and -active. Unset, those two
	   follow --glass-button-fill if that is set. Reduced transparency reads none
	   of them. */

	/* Both layers sit at negative z-index inside the isolated button: behind the
	   label, which is unpositioned and would otherwise be painted over. */
	.icon-button.is-glass::before {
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

	.icon-button.is-glass::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		pointer-events: none;
		border: var(--glass-border-width) solid var(--glass-border);
		/* The rim of Glass: a thin line and a soft glow inside every edge. */
		box-shadow:
			inset 0 0 0 0.5px var(--glass-highlight),
			inset 0 0 10px 0 rgba(255, 255, 255, 0.06);
	}

	.icon-button.is-glass > :global(*) {
		position: relative;
		z-index: 2;
	}

	/* Deepens on hover and press: brightening would cost the label its contrast. */
	.icon-button.is-glass:hover::before {
		background: var(--glass-button-fill-hover, var(--glass-button-fill, rgba(50, 50, 52, 0.75)));
	}

	.icon-button.is-glass:active::before {
		background: var(--glass-button-fill-active, var(--glass-button-fill, rgba(38, 38, 40, 0.75)));
	}

	/* Pressed, glass grows a little and settles back with a small overshoot, as
	   iOS 26 glass scales and bounces (WWDC25 323). Not under reduced motion. */
	.icon-button.is-glass:active {
		scale: 1.04;
	}

	@media (prefers-reduced-motion: reduce) {
		.icon-button.is-glass:active {
			scale: none;
		}
	}
	:global(:where([data-reduced-motion='true'])) .icon-button.is-glass:active {
		scale: none;
	}

	/* The light theme has a dark label, so its white fill is opaque enough to hold
	   it at 4.5:1 even over black, and brightens on hover and press. :where adds
	   no specificity, so the prominent and reduced transparency rules below still
	   win. */
	:global(:where(:root[data-theme='light'])) .icon-button.is-glass::before {
		background: var(--glass-button-fill, rgba(255, 255, 255, 0.55));
	}

	:global(:where(:root[data-theme='light'])) .icon-button.is-glass:hover::before {
		background: var(--glass-button-fill-hover, var(--glass-button-fill, rgba(255, 255, 255, 0.65)));
	}

	:global(:where(:root[data-theme='light'])) .icon-button.is-glass:active::before {
		background: var(--glass-button-fill-active, var(--glass-button-fill, rgba(255, 255, 255, 0.75)));
	}

	/* Prominent glass: a see-through accent fill, shaded so the label holds 4.5:1
	   whatever is behind it. An accent label on an accent wash could not. */
	.icon-button.is-glass.is-tinted {
		color: var(--color-on-accent, white);
	}

	.icon-button.is-glass.is-tinted::before {
		background: color-mix(
			in srgb,
			color-mix(in srgb, var(--color-accent) 80%, black) 84%,
			transparent
		);
	}

	.icon-button.is-glass.is-tinted:hover::before {
		background: color-mix(
			in srgb,
			color-mix(in srgb, var(--color-accent) 76%, black) 84%,
			transparent
		);
	}

	.icon-button.is-glass.is-tinted:active::before {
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
		.icon-button.is-glass::before {
			content: none;
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
		}
		/* The line alone, as on Glass. */
		.icon-button.is-glass::after {
			box-shadow: inset 0 0 0 0.5px var(--glass-highlight);
		}
		.icon-button.is-glass {
			background: color-mix(
				in srgb,
				white calc(var(--btn-glass-opacity) * 93%),
				rgb(var(--glass-surface-color, 28, 28, 30))
			);
		}
		.icon-button.is-glass:hover {
			background: color-mix(
				in srgb,
				white calc(var(--btn-glass-opacity) * 76%),
				rgb(var(--glass-surface-color, 28, 28, 30))
			);
		}
		.icon-button.is-glass:active {
			background: color-mix(
				in srgb,
				white calc(var(--btn-glass-opacity) * 60%),
				rgb(var(--glass-surface-color, 28, 28, 30))
			);
		}
		.icon-button.is-glass.is-tinted {
			color: var(--color-on-accent, white);
			background: var(--color-accent);
		}
		.icon-button.is-glass.is-tinted:hover {
			background: color-mix(in srgb, var(--color-accent) 85%, black);
		}
		.icon-button.is-glass.is-tinted:active {
			background: color-mix(in srgb, var(--color-accent) 85%, black);
		}
	}
	:global(:where([data-reduced-transparency='true'])) .icon-button.is-glass::before {
		content: none;
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
	}
	:global(:where([data-reduced-transparency='true'])) .icon-button.is-glass::after {
		box-shadow: inset 0 0 0 0.5px var(--glass-highlight);
	}
	:global(:where([data-reduced-transparency='true'])) .icon-button.is-glass {
		background: color-mix(
			in srgb,
			white calc(var(--btn-glass-opacity) * 93%),
			rgb(var(--glass-surface-color, 28, 28, 30))
		);
	}
	:global(:where([data-reduced-transparency='true'])) .icon-button.is-glass:hover {
		background: color-mix(
			in srgb,
			white calc(var(--btn-glass-opacity) * 76%),
			rgb(var(--glass-surface-color, 28, 28, 30))
		);
	}
	:global(:where([data-reduced-transparency='true'])) .icon-button.is-glass:active {
		background: color-mix(
			in srgb,
			white calc(var(--btn-glass-opacity) * 60%),
			rgb(var(--glass-surface-color, 28, 28, 30))
		);
	}
	:global(:where([data-reduced-transparency='true'])) .icon-button.is-glass.is-tinted {
		color: var(--color-on-accent, white);
		background: var(--color-accent);
	}
	:global(:where([data-reduced-transparency='true'])) .icon-button.is-glass.is-tinted:hover {
		background: color-mix(in srgb, var(--color-accent) 85%, black);
	}
	:global(:where([data-reduced-transparency='true'])) .icon-button.is-glass.is-tinted:active {
		background: color-mix(in srgb, var(--color-accent) 85%, black);
	}
</style>
