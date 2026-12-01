<script lang="ts">
	import { fitFocusRing } from '../../actions/focusRingFit';

	interface Props {
		/** Two-way bound on/off state. */
		checked?: boolean;
		label: string;
		disabled?: boolean;
		onchange?: ((checked: boolean) => void) | undefined;
		class?: string;
	}

	let {
		checked = $bindable(false),
		label,
		disabled = false,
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
</script>

<label class="toggle {className}" class:is-disabled={disabled}>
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
		<span class="toggle-thumb"></span>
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
