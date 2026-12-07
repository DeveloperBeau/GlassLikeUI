<script lang="ts">
	import type { PickerOption } from '../../constants/pickerOption';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import { fieldLabelProblems, pickerOptionProblems, warnFormField } from '../../actions/formFieldLogic';

	interface Props {
		/** Two-way bound value of the chosen option. A value no option has chooses nothing. */
		value?: string;
		/** The text beside the picker, and its accessible name. */
		label: string;
		/** Whether the label is read by assistive technology only. */
		hidesLabel?: boolean;
		/** The choices, in order. */
		options: readonly PickerOption[];
		/** Text shown while the value matches no option, such as "Choose a size". */
		placeholder?: string | undefined;
		disabled?: boolean;
		/** Whether an option must be chosen before its form submits. */
		required?: boolean;
		/** The name the value is sent under when its form submits. */
		name?: string | undefined;
		/** Called with the new value when the user chooses an option. */
		onchange?: ((value: string) => void) | undefined;
		class?: string;
	}

	let {
		value = $bindable(''),
		label,
		hidesLabel = false,
		options,
		placeholder,
		disabled = false,
		required = false,
		name,
		onchange,
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const selectId = `${uid}-select`;

	// The first option with the value. A later one with the same value is never chosen.
	const chosen = $derived(options.findIndex((option) => option.value === value));

	$effect(() => {
		warnFormField('Picker', [...fieldLabelProblems(label), ...pickerOptionProblems(options)]);
	});

	function handleChange(event: Event) {
		const select = event.currentTarget as HTMLSelectElement;
		const next = select.value;
		const option = options.find((candidate) => candidate.value === next);
		// A disabled picker or option must never report a value the user could
		// not choose. Browsers prevent it; a programmatic change does not.
		if (disabled || !option || option.disabled) {
			select.value = chosen < 0 ? '' : value;
			return;
		}
		value = next;
		onchange?.(next);
	}
</script>

<div class="picker {className}" class:is-disabled={disabled}>
	<label class="picker-label" class:is-hidden={hidesLabel} for={selectId}>{label}</label>
	<span class="picker-control">
		<select
			id={selectId}
			class="picker-select"
			{disabled}
			{required}
			{name}
			onchange={handleChange}
			{@attach (select: HTMLSelectElement) => fitFocusRing(select, (node) => node)}
		>
			{#if chosen < 0}
				<option value="" disabled selected hidden>{placeholder ?? ''}</option>
			{/if}
			{#each options as option, index}
				<option value={option.value} disabled={option.disabled} selected={index === chosen}>{option.label}</option>
			{/each}
		</select>
		<svg class="picker-glyph" viewBox="0 0 12 20" width="10" height="17" aria-hidden="true">
			<path d="M2.5 7.5L6 4l3.5 3.5M2.5 12.5L6 16l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
		</svg>
	</span>
</div>

<style>
	/* A menu picker in the iOS 26 style: the label, then the chosen value with
	   up and down chevrons. The native select underneath gives the role, the
	   keys and the platform's own list. */
	.picker {
		--_fill: rgba(118, 118, 128, 0.24);
		--_edge: transparent;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
		min-width: 0;
		font-family: var(--font-system);
		font-size: 1rem;
		/* On glass the text follows the glass tone. Elsewhere --glass-fg is
		   unset, so the page text colour stays. */
		color: var(--glass-fg, var(--color-text));
	}

	:global(:where(:root[data-theme='light'])) .picker {
		--_fill: rgba(118, 118, 128, 0.12);
	}

	.picker.is-disabled {
		opacity: 0.5;
	}

	/* Read by assistive technology, not drawn. */
	.picker-label.is-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.picker-control {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-width: 0;
		max-width: 100%;
	}

	.picker-select {
		box-sizing: border-box;
		min-width: 0;
		max-width: 100%;
		min-height: 44px;
		margin: 0;
		padding-block: 0;
		padding-inline: 12px 30px;
		font: inherit;
		font-size: 17px;
		text-overflow: ellipsis;
		color: inherit;
		background: var(--glass-field-fill, var(--glass-fg-wash, var(--_fill)));
		border: var(--glass-border-width, 0.5px) solid var(--_edge);
		border-radius: var(--glass-radius-sm);
		appearance: none;
		-webkit-appearance: none;
		cursor: pointer;
		/* The native list opens in the theme's colours. */
		color-scheme: dark;
		transition: background-color var(--transition-fast);
	}

	:global(:where(:root[data-theme='light'])) .picker-select {
		color-scheme: light;
	}

	/* The page text colour is light in the dark theme, so the options read the
	   system colours of the list they open in. */
	.picker-select option {
		color: CanvasText;
		background-color: Canvas;
	}

	.picker-select:disabled {
		cursor: default;
	}

	.picker-glyph {
		position: absolute;
		inset-inline-end: 12px;
		pointer-events: none;
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)));
	}

	@media (prefers-contrast: more) {
		.picker {
			--_edge: color-mix(in srgb, currentColor 60%, transparent);
		}
	}
	:global(:where(:root[data-contrast='more'])) .picker {
		--_edge: color-mix(in srgb, currentColor 60%, transparent);
	}

	/* Shared focus ring. :where keeps it at zero specificity, so a page's own
	   focus rules win. */
	:where(.picker-select:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* The same ring moved inside, for a picker flush in a container that would
	   clip it (see focusRingFit). */
	:where(.picker-select:global([data-focus-ring='inset']):focus-visible) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the container cuts it off. Only the offset outranks it. */
	.picker-select:global([data-focus-ring='inset']):where(:focus-visible) {
		outline-offset: calc(-2 * var(--glass-focus-ring-width, 2px));
	}

	/* Forced colours drop the fill, so the select needs a real edge. */
	@media (forced-colors: active) {
		.picker-select {
			border: 1px solid CanvasText;
		}
		.picker-glyph {
			color: CanvasText;
		}
		.picker.is-disabled {
			opacity: 1;
		}
		.picker-select:disabled {
			border-color: GrayText;
			color: GrayText;
		}
	}
</style>
