<script lang="ts">
	import { fitFocusRing } from '../../actions/focusRingFit';
	import {
		dragSide,
		isKnobDrag,
		isOnAtRelease,
		isPressPointer,
		knobOffset,
		knobTravel,
		toggleAppearance,
		toggleKnob,
		towardOn
	} from '../../actions/toggleKnobLogic';

	interface Props {
		/** Two-way bound on/off state. */
		checked?: boolean;
		label: string;
		disabled?: boolean;
		/**
		 * The switch's look. `glass` (default) is the iOS 26 switch: a 63 by 28
		 * track with a capsule knob. `classic` is the 51 by 31 switch with a round
		 * knob from before iOS 26.
		 */
		appearance?: 'glass' | 'classic';
		/**
		 * The knob's press. `glass` turns it into a clear glass lens while pressed
		 * and lets it be dragged across, as on iOS 26. `solid` keeps the white knob.
		 * Defaults to `glass`, or `solid` with `appearance="classic"`.
		 */
		knob?: 'solid' | 'glass';
		onchange?: ((checked: boolean) => void) | undefined;
		class?: string;
	}

	let {
		checked = $bindable(false),
		label,
		disabled = false,
		appearance = 'glass',
		knob,
		onchange,
		class: className = ''
	}: Props = $props();

	function handleChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		// A disabled control must never report a value the user could not set.
		// Browsers suppress the event; a programmatic dispatch does not.
		if (disabled) {
			input.checked = checked;
			return;
		}
		checked = input.checked;
		onchange?.(checked);
	}

	const look = $derived(toggleAppearance(appearance));
	const knobLook = $derived(toggleKnob(knob, look));

	// The glass knob's press and drag. Null while no pointer is down. The
	// direction and travel are read once per press.
	let press = $state<{ x: number; startedOn: boolean; pointerId: number; rtl: boolean; travel: number } | null>(
		null
	);
	let dragOffset = $state<number | null>(null);
	// The side the track shows while the knob is dragged, before the value changes.
	const side = $derived(dragSide(dragOffset, press?.travel ?? knobTravel(look)));
	// The click that ends a drag must not flip the switch a second time. That
	// click comes in the same task as the pointerup, so the flag only lasts until
	// the next task: a drag let go off the label sends no click, and a later
	// Space press must still work.
	let swallowClick = false;
	let swallowTimer: ReturnType<typeof setTimeout> | undefined;

	function stopSwallowing() {
		clearTimeout(swallowTimer);
		swallowTimer = undefined;
		swallowClick = false;
	}

	function handlePointerDown(event: PointerEvent) {
		if (disabled || !event.isPrimary || event.button !== 0) return;
		const rtl = getComputedStyle(event.currentTarget as Element).direction === 'rtl';
		press = { x: event.clientX, startedOn: checked, pointerId: event.pointerId, rtl, travel: knobTravel(look) };
		dragOffset = null;
		stopSwallowing();
	}

	/** Drops a press under way, committing nothing. */
	function letGo() {
		press = null;
		dragOffset = null;
	}

	function handlePointerMove(event: PointerEvent) {
		if (!press || !isPressPointer(press.pointerId, event)) return;
		// A switch disabled mid-drag lets go of the knob where it started.
		if (disabled) return letGo();
		const dx = event.clientX - press.x;
		if (dragOffset === null && !isKnobDrag(dx)) return;
		dragOffset = knobOffset(press.startedOn, towardOn(dx, press.rtl), press.travel);
	}

	function handlePointerUp(event: PointerEvent) {
		if (!press || !isPressPointer(press.pointerId, event)) return;
		// A disabled switch must never report a value the user could not set.
		if (disabled) return letGo();
		if (dragOffset !== null) {
			swallowClick = true;
			clearTimeout(swallowTimer);
			swallowTimer = setTimeout(stopSwallowing, 0);
			const next = isOnAtRelease(dragOffset, press.travel);
			if (next !== checked) {
				checked = next;
				onchange?.(checked);
			}
		}
		letGo();
	}

	function handlePointerCancel(event: PointerEvent) {
		if (!press || !isPressPointer(press.pointerId, event)) return;
		letGo();
	}

	function handleClick(event: MouseEvent) {
		if (!swallowClick) return;
		stopSwallowing();
		event.preventDefault();
	}

	/** Wires the press and drag of the glass knob. A solid knob gets no listeners. */
	function glassKnob(label: HTMLLabelElement) {
		label.addEventListener('pointerdown', handlePointerDown);
		label.addEventListener('click', handleClick);
		// The pointer can move and come up anywhere on the page once a drag is under way.
		window.addEventListener('pointermove', handlePointerMove);
		window.addEventListener('pointerup', handlePointerUp);
		window.addEventListener('pointercancel', handlePointerCancel);
		return () => {
			label.removeEventListener('pointerdown', handlePointerDown);
			label.removeEventListener('click', handleClick);
			window.removeEventListener('pointermove', handlePointerMove);
			window.removeEventListener('pointerup', handlePointerUp);
			window.removeEventListener('pointercancel', handlePointerCancel);
			press = null;
			dragOffset = null;
			stopSwallowing();
		};
	}
</script>

<label
	class="toggle {className}"
	data-appearance={look}
	class:is-disabled={disabled}
	class:is-glass-knob={knobLook === 'glass'}
	class:is-pressed={press !== null}
	class:is-dragging={dragOffset !== null}
	data-drag-side={side}
	{@attach knobLook === 'glass' ? glassKnob : undefined}
>
	<span class="toggle-label">{label}</span>
	<input
		type="checkbox"
		role="switch"
		class="toggle-input"
		checked={checked}
		aria-checked={checked}
		{disabled}
		onchange={handleChange}
		{@attach (input: HTMLInputElement) => fitFocusRing(input, (node) => node.nextElementSibling)}
	/>
	<span class="toggle-track" aria-hidden="true">
		<span
			class="toggle-thumb"
			style={dragOffset === null ? undefined : `--_offset: ${dragOffset}px;`}
		></span>
	</span>
</label>

<style>
	/* The glass switch is the iOS 26 UISwitch: a 63 by 28 track and a 37 by 24
	   capsule knob, 2px in. actions/toggleKnobLogic.ts holds the same numbers
	   for the drag. */
	.toggle {
		--_track-width: 63px;
		--_track-height: 28px;
		--_knob-width: 37px;
		--_knob-height: 24px;
		--_inset: 2px;
		/* UIKit's pressed knob is 58 by 38.33, about 5px past each track edge. */
		--_lens-scale: 1.57 1.6;
		--_slide: var(--transition-spring);
		--_knob-shadow: 0 3px 8px rgba(0, 0, 0, 0.15), 0 0.5px 1px rgba(0, 0, 0, 0.1);
		--_track-off: var(--glass-track, rgba(235, 235, 245, 0.3));
		/* The on fill, shared by the checked track and a knob dragged to on. */
		--_track-on: var(--glass-track-checked, var(--color-accent));
		display: inline-flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
		font-family: var(--font-system);
		font-size: 1rem;
		/* A toggle row can sit on glass. --glass-fg flips the label with the
		   backdrop there, and is unset elsewhere, so the theme text stays. */
		color: var(--glass-fg, var(--color-text));
		cursor: pointer;
	}

	/* The off track is the iOS tertiary label grey of each theme. */
	:global(:where(:root[data-theme='light'])) .toggle {
		--_track-off: var(--glass-track, rgba(60, 60, 67, 0.3));
	}

	/* The switch before iOS 26, with appearance="classic". */
	.toggle[data-appearance='classic'] {
		--_track-width: 51px;
		--_track-height: 31px;
		--_knob-width: 27px;
		--_knob-height: 27px;
		--_lens-scale: 1.4 1.2;
		--_slide: var(--transition-fast);
		--_knob-shadow: 0 3px 8px rgba(0, 0, 0, 0.15);
		--_track-off: var(--glass-track, rgba(120, 120, 128, 0.32));
	}

	.toggle.is-disabled {
		opacity: 0.5;
		cursor: default;
	}

	/* The native input stays in the layout for focus and hit-testing; the track
	   below is the visible control. */
	.toggle-input {
		position: absolute;
		width: var(--_track-width);
		height: var(--_track-height);
		margin: 0;
		opacity: 0;
		cursor: inherit;
	}

	.toggle-track {
		position: relative;
		flex-shrink: 0;
		width: var(--_track-width);
		height: var(--_track-height);
		border-radius: var(--glass-radius-full);
		background: var(--_track-off);
		transition: background var(--transition-fast);
	}

	/* The knob is placed from the leading edge, so under dir="rtl" it starts at
	   the right and slides left to turn on, as on iOS. */
	.toggle-thumb {
		position: absolute;
		top: var(--_inset);
		inset-inline-start: var(--_inset);
		width: var(--_knob-width);
		height: var(--_knob-height);
		border-radius: var(--glass-radius-full);
		background: #ffffff;
		box-shadow: var(--_knob-shadow);
		transition: inset-inline-start var(--_slide);
	}

	.toggle-input:checked ~ .toggle-track {
		background: var(--_track-on);
	}

	.toggle-input:checked ~ .toggle-track .toggle-thumb {
		inset-inline-start: calc(var(--_inset) + var(--_track-width) - var(--_knob-width) - 2 * var(--_inset));
	}

	/* While the knob is held, the track shows the side the knob is on, as on
	   iOS, and turns over as it crosses the middle, with the same transition
	   as a tap. The value, and aria-checked with it, change only on release.
	   These outrank the :checked rule above. */
	.toggle[data-drag-side='off'] .toggle-input ~ .toggle-track {
		background: var(--_track-off);
	}

	.toggle[data-drag-side='on'] .toggle-input ~ .toggle-track {
		background: var(--_track-on);
	}

	/* A dragged knob sits where the pointer put it, on or off. */
	.toggle.is-dragging .toggle-input ~ .toggle-track .toggle-thumb {
		inset-inline-start: calc(var(--_inset) + var(--_offset));
	}

	/* The glass knob. While pressed it widens into a clear glass lens, taller
	   than the track, as on iOS 26. scale is its own property, so it does not
	   fight the slide. */
	/* A sideways drag on the glass knob belongs to the switch. Without this the
	   browser takes the touch for a pan and cancels the pointer. Vertical
	   scrolling still works. */
	.toggle.is-glass-knob {
		touch-action: pan-y;
	}

	.toggle.is-glass-knob .toggle-thumb {
		transition:
			inset-inline-start var(--_slide),
			scale var(--transition-fast),
			background-color var(--transition-fast),
			box-shadow var(--transition-fast);
	}

	.toggle.is-glass-knob.is-pressed .toggle-thumb {
		scale: var(--_lens-scale);
		background: rgba(255, 255, 255, 0.16);
		backdrop-filter: blur(1px) saturate(var(--glass-saturation, 1.8));
		-webkit-backdrop-filter: blur(1px) saturate(var(--glass-saturation, 1.8));
		box-shadow:
			inset 0 0 0 0.5px rgba(255, 255, 255, 0.7),
			inset 0 1px 3px rgba(255, 255, 255, 0.6),
			inset 0 -1px 3px rgba(0, 0, 0, 0.12),
			0 4px 12px rgba(0, 0, 0, 0.18);
	}

	/* A dragged knob follows the pointer with no lag. */
	.toggle.is-glass-knob.is-dragging .toggle-thumb {
		transition:
			scale var(--transition-fast),
			background-color var(--transition-fast),
			box-shadow var(--transition-fast);
	}

	/* More contrast: a darker off track, at least 3:1 against the page and the
	   knob in both themes. [data-appearance] lifts it over the classic grey. */
	@media (prefers-contrast: more) {
		.toggle[data-appearance] {
			--_track-off: var(--glass-track, rgba(235, 235, 245, 0.5));
		}
		:global(:where(:root[data-theme='light'])) .toggle[data-appearance] {
			--_track-off: var(--glass-track, rgba(60, 60, 67, 0.62));
		}
	}
	:global(:where(:root[data-contrast='more'])) .toggle[data-appearance] {
		--_track-off: var(--glass-track, rgba(235, 235, 245, 0.5));
	}
	:global(:where(:root[data-theme='light'][data-contrast='more'])) .toggle[data-appearance] {
		--_track-off: var(--glass-track, rgba(60, 60, 67, 0.62));
	}

	/* Reduced transparency: the pressed knob widens but stays solid. */
	@media (prefers-reduced-transparency: reduce) {
		.toggle.is-glass-knob.is-pressed .toggle-thumb {
			background: #ffffff;
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
		}
	}
	:global(:where([data-reduced-transparency='true'])) .toggle.is-glass-knob.is-pressed .toggle-thumb {
		background: #ffffff;
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
	}

	/* Shared focus ring. :where keeps it at zero specificity, so a page's own
	   focus rules win. */
	:where(.toggle-input:focus-visible ~ .toggle-track) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* The same ring moved inside, for a part flush in a container that would clip
	   it (see focusRingFit). The label colour stands out on the part's own fill. */
	:where(.toggle-input:focus-visible ~ .toggle-track:global([data-focus-ring='inset'])) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the container cuts it off. Only the offset outranks it. */
	.toggle-input:where(:focus-visible) ~ .toggle-track:global([data-focus-ring='inset']) {
		outline-offset: calc(-2 * var(--glass-focus-ring-width, 2px));
	}

	/* Forced colours (Windows High Contrast) drop backgrounds and shadows, and the
	   native input is invisible, so draw the parts with system colours. The
	   border sits outside the track, so the knob keeps its place. */
	@media (forced-colors: active) {
		.toggle-track {
			background: Canvas;
			border: 1px solid CanvasText;
			forced-color-adjust: none;
		}
		.toggle-input:checked ~ .toggle-track {
			background: Highlight;
			border-color: Highlight;
		}
		.toggle-thumb,
		.toggle.is-glass-knob.is-pressed .toggle-thumb {
			background: CanvasText;
			box-shadow: none;
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
			forced-color-adjust: none;
		}
		.toggle-input:checked ~ .toggle-track .toggle-thumb {
			background: HighlightText;
		}
		/* A dragged knob draws the side it is on, as the track does above. */
		.toggle[data-drag-side='off'] .toggle-input ~ .toggle-track {
			background: Canvas;
			border-color: CanvasText;
		}
		.toggle[data-drag-side='off'] .toggle-input ~ .toggle-track .toggle-thumb {
			background: CanvasText;
		}
		.toggle[data-drag-side='on'] .toggle-input ~ .toggle-track {
			background: Highlight;
			border-color: Highlight;
		}
		.toggle[data-drag-side='on'] .toggle-input ~ .toggle-track .toggle-thumb {
			background: HighlightText;
		}
		.toggle.is-disabled {
			opacity: 1;
		}
		/* Heavier than the checked rules, so a disabled switch is grey on or off.
		   The knob's place still tells the two apart. */
		.toggle.is-disabled .toggle-input ~ .toggle-track {
			background: Canvas;
			border-color: GrayText;
		}
		.toggle.is-disabled .toggle-input ~ .toggle-track .toggle-thumb {
			background: GrayText;
		}
		/* The track opts out of forced colours, so its ring must use a system
		   colour itself. */
		:where(.toggle-input:focus-visible ~ .toggle-track) {
			outline-color: Highlight;
		}
	}
</style>
