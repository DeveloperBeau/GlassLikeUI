<script lang="ts">
	import { untrack } from 'svelte';
	import { onFormReset } from '../../actions/formReset';
	import type { FullAutoFill } from 'svelte/elements';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import {
		describedBy,
		fieldHint,
		fieldKeyAction,
		fieldLabelProblems,
		showsClearButton,
		showsHintOverlay,
		warnFormField
	} from '../../actions/formFieldLogic';

	interface Props {
		/** Two-way bound text. A number field keeps its value as text too. */
		value?: string;
		/** The text above the field, and its accessible name. */
		label: string;
		/** Whether the label is read by assistive technology only. */
		hidesLabel?: boolean;
		/** Hint text shown while the field is empty. It does not replace the label, and one that repeats it is drawn but not read. */
		placeholder?: string | undefined;
		/** The kind of text, which picks the keyboard on touch devices. */
		type?: 'text' | 'email' | 'password' | 'url' | 'tel' | 'number';
		/** A short hint under the field, read as its description. */
		help?: string | undefined;
		/** A message under the field that marks it invalid. Blank means valid. */
		error?: string | undefined;
		disabled?: boolean;
		/** Whether the text can be read and selected but not changed. */
		readonly?: boolean;
		/** Whether the field must be filled in before its form submits. */
		required?: boolean;
		/** Shows a button that empties the field while it has text, and lets Escape empty it. */
		clearable?: boolean;
		/** The accessible name of the clear button. */
		clearLabel?: string;
		/** The name the value is sent under when its form submits. */
		name?: string | undefined;
		/** The autofill hint, such as `email` or `new-password`. */
		autocomplete?: FullAutoFill | undefined;
		/** Called with the text after each edit. */
		oninput?: ((value: string) => void) | undefined;
		/** Called with the text when the user commits it, such as by leaving the field. */
		onchange?: ((value: string) => void) | undefined;
		/** Called with the text when the user presses Return, as SwiftUI's onSubmit. */
		onsubmit?: ((value: string) => void) | undefined;
		/** Called after the clear button or Escape empties the field. */
		onclear?: (() => void) | undefined;
		class?: string;
	}

	let {
		value = $bindable(''),
		label,
		hidesLabel = false,
		placeholder,
		type = 'text',
		help,
		error,
		disabled = false,
		readonly = false,
		required = false,
		clearable = false,
		clearLabel = 'Clear',
		name,
		autocomplete,
		oninput,
		onchange,
		onsubmit,
		onclear,
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const inputId = `${uid}-input`;
	const helpId = `${uid}-help`;
	const errorId = `${uid}-error`;

	const errorText = $derived(error?.trim() ? error : undefined);
	const description = $derived(describedBy([errorText && errorId, help && helpId]));
	const showsClear = $derived(showsClearButton(value, { clearable, disabled, readonly }));
	// A placeholder that repeats the label is drawn, not read a second time.
	const hint = $derived(fieldHint(label, placeholder));
	// The first value, which a form reset goes back to, as with bind:value.
	const initialValue = untrack(() => value);

	// True from a form reset until the binding has the value it puts back.
	let resetting = $state(false);
	// Text a number field holds but cannot read, such as a lone "-".
	let badInput = $state(false);
	const showsOverlay = $derived(
		showsHintOverlay(hint, { value, badInput, resetTo: resetting ? initialValue : undefined })
	);

	let inputEl = $state<HTMLInputElement | undefined>();

	// A value set from outside replaces whatever the input held, so read again
	// whether it holds text it cannot turn into a value.
	$effect(() => {
		void value;
		if (inputEl) badInput = inputEl.validity?.badInput ?? false;
	});

	$effect(() => {
		warnFormField('TextField', fieldLabelProblems(label));
	});

	function read(event: Event): string | null {
		const input = event.currentTarget as HTMLInputElement;
		// A disabled control must never report a value the user could not set.
		// Browsers suppress the event; a programmatic dispatch does not.
		if (disabled) {
			input.value = value;
			return null;
		}
		// A number field reports '' for text it cannot read, which still shows.
		badInput = input.validity?.badInput ?? false;
		return input.value;
	}

	function handleInput(event: Event) {
		const next = read(event);
		if (next === null) return;
		value = next;
		oninput?.(next);
	}

	function handleChange(event: Event) {
		const next = read(event);
		if (next === null) return;
		value = next;
		onchange?.(next);
	}

	/** Keeps the field in step with a reset of its form. */
	function resettable(input: HTMLInputElement) {
		input.defaultValue = initialValue;
		return onFormReset(
			input,
			() => {
				input.value = initialValue;
				value = initialValue;
				badInput = false;
			},
			(isPending) => (resetting = isPending)
		);
	}

	function clear() {
		if (!inputEl) return;
		// Cleared through a native input event, as typing would, so listeners on
		// the form see it. handleInput then writes the binding and calls oninput.
		inputEl.value = '';
		inputEl.dispatchEvent(new Event('input', { bubbles: true }));
		onclear?.();
	}

	function handleClearClick() {
		clear();
		inputEl?.focus();
	}

	/**
	 * A listener on the element itself. Svelte delegates on* handlers to the
	 * root, where stopping the event is too late for a listener in between,
	 * such as a sheet or a form around the field.
	 */
	function listen(type: 'keydown', handler: (event: KeyboardEvent) => void) {
		return (element: HTMLElement) => {
			element.addEventListener(type, handler);
			return () => element.removeEventListener(type, handler);
		};
	}

	function handleClearKeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		// Escape on the button clears too, and must not close a sheet around it.
		event.preventDefault();
		event.stopPropagation();
		handleClearClick();
	}

	function handleKeydown(event: KeyboardEvent) {
		if (disabled) return;
		const action = fieldKeyAction(event.key, value, event.isComposing, showsClear);
		if (action === 'submit') onsubmit?.(value);
		if (action === 'clear') {
			// Escape that empties the field must not also close a sheet around it.
			event.preventDefault();
			event.stopPropagation();
			clear();
		}
	}
</script>

<div class="text-field {className}" class:is-disabled={disabled} class:is-invalid={!!errorText}>
	<label class="text-field-label" class:is-hidden={hidesLabel} for={inputId}>{label}</label>
	<div class="text-field-box">
		<span class="text-field-entry">
			<input
				bind:this={inputEl}
				id={inputId}
				class="text-field-input"
				{type}
				{value}
				placeholder={hint.placeholder}
				{disabled}
				{readonly}
				{required}
				{name}
				{autocomplete}
				aria-invalid={errorText ? 'true' : undefined}
				aria-describedby={description}
				oninput={handleInput}
				onchange={handleChange}
				{@attach listen('keydown', handleKeydown)}
				{@attach (input: HTMLInputElement) => fitFocusRing(input, (node) => node.closest('.text-field-box'))}
				{@attach resettable}
			/>
			{#if showsOverlay}
				<!-- Drawn as a placeholder would be, and hidden, because it
				     repeats the label that names the field. -->
				<span class="text-field-hint" aria-hidden="true"><span class="text-field-hint-text">{hint.overlay}</span></span>
			{/if}
		</span>
		{#if showsClear}
			<!-- tabindex="0" because Safari's default Tab passes over buttons. The
			     button is removed while it has nothing to clear, so it is never an
			     empty stop. -->
			<button
				type="button"
				class="text-field-clear"
				aria-label={clearLabel}
				tabindex="0"
				onmousedown={(event) => event.preventDefault()}
				onclick={handleClearClick}
				{@attach listen('keydown', handleClearKeydown)}
			>
				<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
					<mask id="{uid}-clear-mask">
						<rect width="20" height="20" fill="white" />
						<path d="M7 7l6 6M13 7l-6 6" stroke="black" stroke-width="1.8" stroke-linecap="round" />
					</mask>
					<circle cx="10" cy="10" r="8.5" fill="currentColor" mask="url(#{uid}-clear-mask)" />
				</svg>
			</button>
		{/if}
	</div>
	<div class="text-field-message" aria-live="polite">
		{#if errorText}
			<p class="text-field-error" id={errorId}>
				<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
					<circle cx="8" cy="8" r="6.75" fill="none" stroke="currentColor" stroke-width="1.5" />
					<path d="M8 4.5v4.25" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
					<circle cx="8" cy="11.25" r="0.95" fill="currentColor" />
				</svg>
				<span>{errorText}</span>
			</p>
		{/if}
	</div>
	{#if help}
		<p class="text-field-help" id={helpId}>{help}</p>
	{/if}
</div>

<style>
	/* A grouped field in the iOS 26 style: a filled rounded box with no line
	   under it, the label above and the notes below. */
	.text-field {
		--_fill: rgba(118, 118, 128, 0.24);
		--_edge: var(--glass-border);
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
		font-family: var(--font-system);
		/* On glass the text follows the glass tone. Elsewhere --glass-fg is
		   unset, so the page text colour stays. */
		color: var(--glass-fg, var(--color-text));
	}

	:global(:where(:root[data-theme='light'])) .text-field {
		--_fill: rgba(118, 118, 128, 0.12);
	}

	.text-field.is-disabled {
		opacity: 0.5;
	}

	.text-field-label {
		font-size: 15px;
		font-weight: 500;
		line-height: 1.3;
	}

	/* Read by assistive technology, not drawn. */
	.text-field-label.is-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.text-field-box {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		min-height: 44px;
		border: var(--glass-border-width, 0.5px) solid var(--_edge);
		border-radius: var(--glass-radius-sm);
		background: var(--glass-field-fill, var(--glass-fg-wash, var(--_fill)));
		transition: border-color var(--transition-fast);
	}

	.text-field.is-invalid .text-field-box {
		border-color: var(--color-danger);
	}

	/* The input and the hint drawn over it. */
	.text-field-entry {
		position: relative;
		display: flex;
		flex: 1 1 auto;
		min-width: 0;
		align-self: stretch;
	}

	.text-field-input {
		flex: 1 1 auto;
		min-width: 0;
		align-self: stretch;
		box-sizing: border-box;
		margin: 0;
		padding: 10px 14px;
		font: inherit;
		font-size: 17px;
		color: inherit;
		background: transparent;
		border: none;
		/* The box draws the ring, around the clear button too. */
		outline: none;
	}

	.text-field-input::placeholder {
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)));
		opacity: 1;
	}

	/* Drawn as the placeholder is: the input's padding, size and colour, on
	   one line. Clicks go through to the input. */
	.text-field-hint {
		position: absolute;
		inset: 0;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		padding: 10px 14px;
		font: inherit;
		font-size: 17px;
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)));
		pointer-events: none;
		user-select: none;
	}

	/* Cut at the edge, as a native placeholder is, with no ellipsis. */
	.text-field-hint-text {
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: clip;
	}

	/* Text the browser fills in without an input event hides the hint too. */
	.text-field-input:autofill + .text-field-hint {
		display: none;
	}
	.text-field-input:-webkit-autofill + .text-field-hint {
		display: none;
	}

	.text-field-input:disabled {
		cursor: default;
	}

	.text-field-clear {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		margin: 0;
		padding: 0;
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)));
		background: none;
		border: none;
		border-radius: var(--glass-radius-full);
		cursor: pointer;
	}

	/* The clear button is its own Tab stop after the input. Its ring is drawn
	   inside its 44px target, so the box and the glass around it never cut it
	   off, with the halo inside the outline. */
	:where(.text-field-clear:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: calc(-1 * var(--glass-focus-ring-width, 2px));
		box-shadow: inset 0 0 0 calc(2 * var(--glass-focus-ring-width, 2px)) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* An empty live region stays in the accessibility tree, so the first error
	   is announced. It takes back the gap above it instead of being hidden. */
	.text-field-message:empty {
		margin-top: -6px;
	}

	.text-field-error,
	.text-field-help {
		margin: 0;
		font-size: 13px;
		line-height: 1.35;
	}

	.text-field-error {
		display: flex;
		align-items: flex-start;
		gap: 4px;
		color: var(--glass-fg, var(--color-danger-text, color-mix(in srgb, var(--color-danger) var(--glass-danger-text-strength, 30%), var(--glass-text-toward, white))));
	}

	.text-field-error svg {
		flex: none;
		margin-top: 1px;
	}

	.text-field-help {
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)));
	}

	/* More contrast: an edge that holds 3:1, so the field is found without its fill. */
	@media (prefers-contrast: more) {
		.text-field {
			--_edge: color-mix(in srgb, currentColor 60%, transparent);
		}
	}
	:global(:where(:root[data-contrast='more'])) .text-field {
		--_edge: color-mix(in srgb, currentColor 60%, transparent);
	}

	/* Shared focus ring, drawn on the box while the input inside has focus.
	   :where keeps it at zero specificity, so a page's own focus rules win. */
	:where(.text-field-box:has(.text-field-input:focus-visible)) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* The same ring moved inside, for a field flush in a container that would
	   clip it (see focusRingFit). */
	:where(.text-field-box:global([data-focus-ring='inset']):has(.text-field-input:focus-visible)) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	/* A page's own focus rule must not push the ring back out, where the
	   container cuts it off. Only the offset outranks it. */
	.text-field-box:global([data-focus-ring='inset']):where(:has(.text-field-input:focus-visible)) {
		outline-offset: calc(-2 * var(--glass-focus-ring-width, 2px));
	}

	/* Forced colours drop the fill, so the box needs a real edge. */
	@media (forced-colors: active) {
		.text-field-box {
			border: 1px solid CanvasText;
		}
		.text-field.is-invalid .text-field-box {
			border-width: 2px;
		}
		.text-field.is-disabled {
			opacity: 1;
		}
		.text-field.is-disabled .text-field-box {
			border-color: GrayText;
		}
		/* As the browser draws a placeholder in forced colours. */
		.text-field-hint {
			color: GrayText;
		}
	}
</style>
