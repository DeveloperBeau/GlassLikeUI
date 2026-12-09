<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import { refreshAdaptiveTone } from '../../actions/adaptiveTone';
	import { glassButtonVars, type ButtonVariant } from '../../constants/variants';
	import {
		DEFAULT_BUTTON_SHAPE,
		buttonBlocked,
		buttonBoxStyle,
		resolveButtonRole,
		type ButtonRoleInput,
		type ButtonShape,
		type ButtonSize
	} from '../../constants/buttons';
	import ProgressView from './ProgressView.svelte';

	interface OwnProps {
		children: Snippet;
		variant?: ButtonVariant;
		/** `xl` is iOS 26's extra large control size. */
		size?: ButtonSize;
		/** Border shape, as SwiftUI's buttonBorderShape. `circle` suits an icon. */
		shape?: ButtonShape;
		/**
		 * As SwiftUI's ButtonRole. `destructive` turns the accent red; `confirm`
		 * (alias `primary`) sets the label in semibold; `cancel` has no look.
		 */
		buttonRole?: ButtonRoleInput | undefined;
		/** Shows a spinner in place of the label and blocks activation, keeping focus. */
		loading?: boolean;
		/** Spoken while loading, in place of the label. Defaults to the label. */
		loadingLabel?: string | undefined;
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

	/**
	 * Any other attribute, such as aria-expanded, aria-controls, id or a data
	 * attribute, is passed to the button or link. Loading and disabled states
	 * set aria-busy, aria-disabled, aria-label, role and tabindex while they
	 * last, and the values passed here hold otherwise.
	 */
	type Props = OwnProps & Omit<HTMLAttributes<HTMLElement>, keyof OwnProps | 'style'>;

	let {
		children,
		variant = 'filled',
		size = 'md',
		shape = DEFAULT_BUTTON_SHAPE,
		buttonRole,
		loading = false,
		loadingLabel,
		fullWidth = false,
		disabled = false,
		href,
		target,
		rel,
		onclick,
		type,
		class: className = '',
		...rest
	}: Props = $props();

	const styles = $derived(buttonBoxStyle(size, shape));
	const knownRole = $derived(resolveButtonRole(buttonRole));

	// A destructive Button with no fill of its own has the toned glass around
	// it measure danger text for it (see glasslikeui.css). The glass measures
	// on its own triggers, so one added later, such as a Delete button shown
	// in edit mode, asks for a new measure, on the next frame.
	const measuresDanger = $derived(knownRole === 'destructive' && (variant === 'plain' || variant === 'outlined' || variant === 'tinted'));
	$effect(() => {
		if (measuresDanger) refreshAdaptiveTone();
	});
	const blocked = $derived(buttonBlocked(disabled, loading));
	// Only a shape other than the default emits its box, so a default Button's
	// inline style is unchanged.
	const shapeStyle = $derived(
		shape === DEFAULT_BUTTON_SHAPE
			? ''
			: `--btn-radius: ${styles.radius};${styles.aspectRatio ? ` aspect-ratio: ${styles.aspectRatio};` : ''}`
	);

	// A loading button keeps focus but must not act, nor submit its form.
	function handleClick(e: MouseEvent) {
		if (loading) {
			e.preventDefault();
			return;
		}
		onclick?.(e);
	}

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
	     it cannot be focused or followed. The role keeps it announced as a link.
	     A loading link loses its destination too, but tabindex keeps it in the
	     Tab order, so a link that had focus keeps it. -->
	<a
		{...rest}
		href={blocked ? undefined : href}
		target={blocked ? undefined : target}
		rel={blocked ? undefined : (rel ?? (target === '_blank' ? 'noopener noreferrer' : undefined))}
		role={blocked ? 'link' : rest.role}
		aria-disabled={blocked ? 'true' : rest['aria-disabled']}
		tabindex={loading && !disabled ? 0 : rest.tabindex}
		aria-busy={loading ? 'true' : rest['aria-busy']}
		aria-label={loading && loadingLabel ? loadingLabel : rest['aria-label']}
		data-role={knownRole}
		data-shape={shape === DEFAULT_BUTTON_SHAPE ? undefined : shape}
		class="button variant-{variant} size-{size} {className}"
		class:full-width={fullWidth}
		class:disabled
		class:is-glass={!!glass}
		class:is-tinted={glass?.tinted}
		class:is-loading={loading}
		class:role-destructive={knownRole === 'destructive'}
		class:role-confirm={knownRole === 'confirm'}
		onclick={disabled ? undefined : loading ? handleClick : onclick}
		{@attach fitFocusRing}
		style="
			--btn-padding: {styles.padding};
			--btn-font-size: {styles.fontSize};
			{shapeStyle}
			{glassStyle}
		"
	>
		{@render content()}
	</a>
{:else}
	<button
		{...rest}
		class="button variant-{variant} size-{size} {className}"
		class:full-width={fullWidth}
		class:is-glass={!!glass}
		class:is-tinted={glass?.tinted}
		class:is-loading={loading}
		class:role-destructive={knownRole === 'destructive'}
		class:role-confirm={knownRole === 'confirm'}
		data-role={knownRole}
		data-shape={shape === DEFAULT_BUTTON_SHAPE ? undefined : shape}
		aria-busy={loading ? 'true' : rest['aria-busy']}
		aria-disabled={loading && !disabled ? 'true' : rest['aria-disabled']}
		aria-label={loading && loadingLabel ? loadingLabel : rest['aria-label']}
		{disabled}
		onclick={loading ? handleClick : onclick}
		{type}
		{@attach fitFocusRing}
		style="
			--btn-padding: {styles.padding};
			--btn-font-size: {styles.fontSize};
			{shapeStyle}
			{glassStyle}
		"
	>
		{@render content()}
	</button>
{/if}

<!-- Unchanged markup unless loading. While loading the label stays in the DOM,
     transparent, so the button keeps its width and its accessible name. -->
{#snippet content()}
	{#if loading}
		<span class="button-spinner" aria-hidden="true"><ProgressView size="sm" /></span>
		<span class="button-label">{@render children()}</span>
	{:else}
		{@render children()}
	{/if}
{/snippet}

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
		border-radius: var(--btn-radius, var(--glass-radius-full));
		cursor: pointer;
		text-decoration: none;
		transition: all var(--transition-fast);
		position: relative;
		overflow: hidden;
		/* Keeps the loading spinner's z-index inside the button, so a glass
		   card holding it can let a menu float in place (see cardIsolation). */
		isolation: isolate;
		/* The accent as text, from this button's own accent colour. */
		--_accent-text: var(--color-accent-text, color-mix(in srgb, var(--color-accent) var(--glass-accent-text-strength, 33%), var(--glass-text-toward, white)));
		--_accent-text-hover: var(--color-accent-text-hover, var(--color-accent-text, color-mix(in srgb, var(--color-accent) var(--glass-accent-text-strength-hover, 26%), var(--glass-text-toward, white))));
		/* On toned glass the outlined and tinted fills lean away from the
		   label, as --glass-fg-wash does: lighter under the dark label of the
		   light tone, darker under the light label of the dark tone. An accent
		   wash leans toward one of them and cost the label its 4.5:1.
		   Elsewhere --glass-fg-wash is unset, so these are unset too and the
		   accent washes below apply. */
		--_tone-wash-faint: color-mix(in srgb, var(--glass-fg-wash) 50%, transparent);
		--_tone-wash: var(--glass-fg-wash);
	}

	.button.full-width {
		width: 100%;
	}

	/* Loading: the spinner in the label's colour, centred over the label,
	   which turns transparent but keeps its space and its accessible name. */
	.button.is-loading {
		cursor: progress;
	}

	.button.is-loading > .button-label {
		opacity: 0;
	}

	.button.is-loading > .button-spinner {
		position: absolute;
		inset: 0;
		z-index: 3;
		display: flex;
		align-items: center;
		justify-content: center;
		--progress-spinner-color: currentColor;
	}

	/* The ProgressView sets its own text colour; inherit the label's instead,
	   so the spinner (currentColor) matches the label on every variant. */
	.button.is-loading > .button-spinner > :global(.progress-view) {
		color: inherit;
	}

	/* Confirm role: the emphasised, semibold label. */
	.button.role-confirm {
		font-weight: 600;
	}

	/* Destructive role: the variant keeps its shape, with danger in place of
	   the accent. Plain glass keeps its neutral label, which a red one could
	   not hold at 4.5:1 over every backdrop. */
	.button.role-destructive {
		--color-accent: var(--color-danger);
		--color-accent-hover: var(--color-danger-hover);
		--color-accent-active: var(--color-danger-active);
		--color-accent-10: color-mix(in srgb, var(--color-danger) 10%, transparent);
		--color-accent-15: color-mix(in srgb, var(--color-danger) 15%, transparent);
		--color-accent-25: color-mix(in srgb, var(--color-danger) 25%, transparent);
		--color-accent-50: color-mix(in srgb, var(--color-danger) 50%, transparent);
		--color-on-accent: var(--color-on-danger, white);
		/* Mixed with the accent text strengths, not the danger one: the label
		   also sits on a danger wash here, which needs the stronger shade. */
		--_accent-text: var(--color-danger-text, color-mix(in srgb, var(--color-danger) var(--glass-accent-text-strength, 33%), var(--glass-text-toward, white)));
		--_accent-text-hover: var(--color-danger-text, color-mix(in srgb, var(--color-danger) var(--glass-accent-text-strength-hover, 26%), var(--glass-text-toward, white)));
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

	/* A disabled link carries .disabled; a disabled <button> has the
	   attribute. Both dim, as IconButton already does. */
	.button.disabled,
	.button:disabled {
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

	/* Outlined variant. On toned glass the label and the outline are the
	   accent the glass measured (--glass-fg-accent), and the hover and press
	   fills lean away from the label. */
	.button.variant-outlined {
		background: transparent;
		color: var(--glass-fg-accent, var(--_accent-text));
		border: 1.5px solid var(--glass-fg-accent, var(--color-accent));
	}

	.button.variant-outlined:hover {
		background: var(--_tone-wash-faint, var(--color-accent-10));
		border-color: var(--glass-fg-accent, var(--color-accent-hover));
		color: var(--glass-fg-accent, var(--_accent-text-hover));
	}

	.button.variant-outlined:active {
		background: var(--_tone-wash, var(--color-accent-15));
	}

	/* Plain variant. It has no fill, so on toned glass, such as a
	   NavigationBar, its label is the accent the glass measured for its
	   backdrop (--glass-fg-accent), as the Picker value and the TabView tab
	   are. Elsewhere that is unset and the theme accent text stays. */
	.button.variant-plain {
		background: transparent;
		color: var(--glass-fg-accent, var(--_accent-text));
	}

	.button.variant-plain:hover {
		color: var(--glass-fg-accent, var(--_accent-text-hover));
		text-decoration: underline;
	}


	/* Tinted variant. On toned glass the label is the measured accent and
	   the tint leans away from it, deeper on hover, as the accent tint is. */
	.button.variant-tinted {
		background: var(--_tone-wash-faint, var(--color-accent-15));
		color: var(--glass-fg-accent, var(--_accent-text));
	}

	.button.variant-tinted:hover {
		background: var(--_tone-wash, var(--color-accent-25));
		color: var(--glass-fg-accent, var(--_accent-text-hover));
	}

	.button.variant-tinted:active {
		background: var(--_tone-wash-faint, var(--color-accent-10));
	}

	/* Destructive, with no fill of its own: the measured accent is the glass's
	   blue, not this button's red. The glass measures danger text for it
	   instead (--glass-fg-danger, see glasslikeui.css), and a page's own
	   --color-danger-text wins, as on the Alert. Off toned glass this is the
	   theme danger text, as before. */
	.button.role-destructive.variant-plain,
	.button.role-destructive.variant-outlined,
	.button.role-destructive.variant-tinted {
		color: var(--color-danger-text, var(--glass-fg-danger, var(--_accent-text)));
	}

	.button.role-destructive.variant-plain:hover,
	.button.role-destructive.variant-outlined:hover,
	.button.role-destructive.variant-tinted:hover {
		color: var(--color-danger-text, var(--glass-fg-danger, var(--_accent-text-hover)));
	}

	.button.role-destructive.variant-outlined {
		border-color: var(--glass-fg-danger, var(--color-accent));
	}

	.button.role-destructive.variant-outlined:hover {
		border-color: var(--glass-fg-danger, var(--color-accent-hover));
	}

	/* Glass variants (SwiftUI .glass / .glassProminent) */
	.button.is-glass {
		background: transparent;
		transition: all var(--transition-fast), scale 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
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
		/* The rim of Glass: a thin line and a soft glow inside every edge. */
		box-shadow:
			inset 0 0 0 0.5px var(--glass-highlight),
			inset 0 0 10px 0 rgba(255, 255, 255, 0.06);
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

	/* Pressed, glass grows a little and settles back with a small overshoot, as
	   iOS 26 glass scales and bounces (WWDC25 323). Not under reduced motion. */
	.button.is-glass:active {
		scale: 1.04;
	}

	@media (prefers-reduced-motion: reduce) {
		.button.is-glass:active {
			scale: none;
		}
	}
	:global(:where([data-reduced-motion='true'])) .button.is-glass:active {
		scale: none;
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
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
		}
		/* The line alone, as on Glass. */
		.button.is-glass::after {
			box-shadow: inset 0 0 0 0.5px var(--glass-highlight);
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
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
	}
	:global(:where([data-reduced-transparency='true'])) .button.is-glass::after {
		box-shadow: inset 0 0 0 0.5px var(--glass-highlight);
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
