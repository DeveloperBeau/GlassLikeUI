<script lang="ts">
	import { fitFocusRing } from '../../actions/focusRingFit';
	import { isKnobDrag, isOnAtRelease, isPressPointer, knobOffset } from '../../actions/toggleKnobLogic';

	interface Props {
		/** Two-way bound on/off state. */
		checked?: boolean;
		label: string;
		disabled?: boolean;
		/**
		 * The knob's look. `solid` (default) keeps the white knob. `glass` turns it
		 * into a clear glass lens while pressed and lets it be dragged across, as
		 * on iOS 26.
		 */
		knob?: 'solid' | 'glass';
		onchange?: ((checked: boolean) => void) | undefined;
		class?: string;
	}

	let {
		checked = $bindable(false),
		label,
		disabled = false,
		knob = 'solid',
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

	// The glass knob's press and drag. Null while no pointer is down.
	let press = $state<{ x: number; startedOn: boolean; pointerId: number } | null>(null);
	let dragOffset = $state<number | null>(null);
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
		press = { x: event.clientX, startedOn: checked, pointerId: event.pointerId };
		dragOffset = null;
		stopSwallowing();
	}

	function handlePointerMove(event: PointerEvent) {
		if (!press || !isPressPointer(press.pointerId, event)) return;
		const dx = event.clientX - press.x;
		if (dragOffset === null && !isKnobDrag(dx)) return;
		dragOffset = knobOffset(press.startedOn, dx);
	}

	function handlePointerUp(event: PointerEvent) {
		if (!press || !isPressPointer(press.pointerId, event)) return;
		if (dragOffset !== null) {
			swallowClick = true;
			clearTimeout(swallowTimer);
			swallowTimer = setTimeout(stopSwallowing, 0);
			const next = isOnAtRelease(dragOffset);
			if (next !== checked) {
				checked = next;
				onchange?.(checked);
			}
		}
		press = null;
		dragOffset = null;
	}

	function handlePointerCancel(event: PointerEvent) {
		if (!press || !isPressPointer(press.pointerId, event)) return;
		press = null;
		dragOffset = null;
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
	class:is-disabled={disabled}
	class:is-glass-knob={knob === 'glass'}
	class:is-pressed={press !== null}
	class:is-dragging={dragOffset !== null}
	{@attach knob === 'glass' ? glassKnob : undefined}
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
			style={dragOffset === null ? undefined : `transform: translateX(${dragOffset}px);`}
		></span>
	</span>
</label>

<style>
	.toggle {
		display: inline-flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
		font-family: var(--font-system);
		font-size: 1rem;
		color: var(--color-text);
		cursor: pointer;
	}

	.toggle.is-disabled {
		opacity: 0.5;
		cursor: default;
	}

	/* The native input stays in the layout for focus and hit-testing; the track
	   below is the visible control. */
	.toggle-input {
		position: absolute;
		width: 51px;
		height: 31px;
		margin: 0;
		opacity: 0;
		cursor: inherit;
	}

	.toggle-track {
		position: relative;
		flex-shrink: 0;
		width: 51px;
		height: 31px;
		border-radius: var(--glass-radius-full);
		background: var(--glass-track, rgba(120, 120, 128, 0.32));
		transition: background var(--transition-fast);
	}

	.toggle-thumb {
		position: absolute;
		top: 2px;
		left: 2px;
		width: 27px;
		height: 27px;
		border-radius: 50%;
		background: #ffffff;
		box-shadow: 0 3px 8px rgba(0, 0, 0, 0.15);
		transition: transform var(--transition-fast);
	}

	.toggle-input:checked ~ .toggle-track {
		background: var(--glass-track-checked, var(--color-accent));
	}

	.toggle-input:checked ~ .toggle-track .toggle-thumb {
		transform: translateX(20px);
	}

	/* The glass knob, opt in with knob="glass". While pressed it widens into a
	   clear glass lens, as on iOS 26. scale is its own property, so it adds to
	   the translate that moves the knob. */
	/* A sideways drag on the glass knob belongs to the switch. Without this the
	   browser takes the touch for a pan and cancels the pointer. Vertical
	   scrolling still works. */
	.toggle.is-glass-knob {
		touch-action: pan-y;
	}

	.toggle.is-glass-knob .toggle-thumb {
		transition:
			transform var(--transition-fast),
			scale var(--transition-fast),
			background-color var(--transition-fast),
			box-shadow var(--transition-fast);
	}

	.toggle.is-glass-knob.is-pressed .toggle-thumb {
		scale: 1.4 1.2;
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
</style>
