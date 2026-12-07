<script lang="ts">
	import { Glass } from '../glass';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import { fieldKeyAction, fieldLabelProblems, showsClearButton, warnFormField } from '../../actions/formFieldLogic';

	interface Props {
		/** Two-way bound search text. */
		value?: string;
		/** The accessible name of the field and of its search landmark. */
		label?: string;
		/** Hint text shown while the field is empty. Defaults to the label. */
		placeholder?: string | undefined;
		/** `fill` is the grey capsule of a search bar on a page. `glass` floats it on Liquid Glass, as in an iOS 26 toolbar. */
		variant?: 'fill' | 'glass';
		/** Whether the field is wrapped in a search landmark. Turn it off for a filter inside a list. */
		landmark?: boolean;
		disabled?: boolean;
		/** The accessible name of the clear button. */
		clearLabel?: string;
		/** The name the text is sent under when its form submits. */
		name?: string | undefined;
		/** Called with the text after each edit. */
		oninput?: ((value: string) => void) | undefined;
		/** Called with the text when the user presses Return or the search key. */
		onsubmit?: ((value: string) => void) | undefined;
		/** Called after the clear button or Escape empties the field. */
		onclear?: (() => void) | undefined;
		class?: string;
	}

	let {
		value = $bindable(''),
		label = 'Search',
		placeholder,
		variant = 'fill',
		landmark = true,
		disabled = false,
		clearLabel = 'Clear',
		name,
		oninput,
		onsubmit,
		onclear,
		class: className = ''
	}: Props = $props();

	const look = $derived(variant === 'glass' ? 'glass' : 'fill');
	const showsClear = $derived(showsClearButton(value, { clearable: true, disabled, readonly: false }));

	let inputEl = $state<HTMLInputElement | undefined>();

	$effect(() => {
		warnFormField('SearchField', fieldLabelProblems(label));
	});

	function handleInput(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		// A disabled control must never report a value the user could not set.
		// Browsers suppress the event; a programmatic dispatch does not.
		if (disabled) {
			input.value = value;
			return;
		}
		value = input.value;
		oninput?.(value);
	}

	function clear() {
		value = '';
		oninput?.('');
		onclear?.();
	}

	function handleClearClick() {
		clear();
		inputEl?.focus();
	}

	function handleKeydown(event: KeyboardEvent) {
		if (disabled) return;
		const action = fieldKeyAction(event.key, value, event.isComposing, true);
		if (action === 'submit') onsubmit?.(value);
		if (action === 'clear') {
			// Escape that empties the field must not also close a sheet around it.
			// An empty field leaves Escape to the page.
			event.preventDefault();
			event.stopPropagation();
			clear();
		}
	}
</script>

{#snippet box()}
	<div class="search-field-box">
		<svg class="search-field-glyph" viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
			<circle cx="8.5" cy="8.5" r="5.75" fill="none" stroke="currentColor" stroke-width="2" />
			<path d="M12.75 12.75l4.25 4.25" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
		</svg>
		<input
			bind:this={inputEl}
			class="search-field-input"
			type="search"
			{value}
			{name}
			placeholder={placeholder ?? label}
			aria-label={label}
			enterkeyhint="search"
			autocomplete="off"
			spellcheck="false"
			{disabled}
			oninput={handleInput}
			onkeydown={handleKeydown}
			{@attach (input: HTMLInputElement) => fitFocusRing(input, (node) => node.parentElement)}
		/>
		{#if showsClear}
			<!-- tabindex="0" because Safari's default Tab passes over buttons. The
			     button is removed while it has nothing to clear, so it is never an
			     empty stop. -->
			<button
				type="button"
				class="search-field-clear"
				aria-label={clearLabel}
				tabindex="0"
				onmousedown={(event) => event.preventDefault()}
				onclick={handleClearClick}
			>
				<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
					<path
						d="M10 1.5a8.5 8.5 0 1 1 0 17a8.5 8.5 0 0 1 0-17zM7.4 6.1a.9.9 0 0 0-1.3 1.3L8.7 10l-2.6 2.6a.9.9 0 1 0 1.3 1.3L10 11.3l2.6 2.6a.9.9 0 0 0 1.3-1.3L11.3 10l2.6-2.6a.9.9 0 0 0-1.3-1.3L10 8.7z"
						fill="currentColor"
						fill-rule="evenodd"
					/>
				</svg>
			</button>
		{/if}
	</div>
{/snippet}

<div
	class="search-field {className}"
	class:is-disabled={disabled}
	data-variant={look}
	role={landmark ? 'search' : undefined}
	aria-label={landmark ? label : undefined}
>
	{#if look === 'glass'}
		<Glass shape="capsule" padding="none" shadow>
			{@render box()}
		</Glass>
	{:else}
		{@render box()}
	{/if}
</div>

<style>
	.search-field {
		--_fill: rgba(118, 118, 128, 0.24);
		--_edge: transparent;
		display: block;
		min-width: 0;
		font-family: var(--font-system);
		/* On glass the text follows the glass tone. Elsewhere --glass-fg is
		   unset, so the page text colour stays. */
		color: var(--glass-fg, var(--color-text));
	}

	:global(:where(:root[data-theme='light'])) .search-field {
		--_fill: rgba(118, 118, 128, 0.12);
	}

	.search-field-box {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		padding-inline-start: 12px;
		border: var(--glass-border-width, 0.5px) solid var(--_edge);
		border-radius: var(--glass-radius-full);
		background: var(--glass-field-fill, var(--glass-fg-wash, var(--_fill)));
	}

	/* The glass is the fill and the edge. */
	.search-field[data-variant='glass'] .search-field-box {
		background: transparent;
		border-color: transparent;
	}

	/* Dimmed inside the box. Opacity on the root would make it the backdrop
	   root of the glass, which then blurs nothing behind it. */
	.search-field.is-disabled .search-field-box {
		opacity: 0.5;
	}

	.search-field-glyph {
		flex: none;
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)));
	}

	.search-field-input {
		flex: 1 1 auto;
		min-width: 0;
		align-self: stretch;
		box-sizing: border-box;
		margin: 0;
		padding: 10px 12px 10px 0;
		font: inherit;
		font-size: 17px;
		color: inherit;
		background: transparent;
		border: none;
		/* The box draws the ring. */
		outline: none;
		appearance: none;
		-webkit-appearance: none;
	}

	.search-field-input::placeholder {
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text)));
		opacity: 1;
	}

	/* The library draws its own clear button, which can be named and styled. */
	.search-field-input::-webkit-search-cancel-button {
		display: none;
		-webkit-appearance: none;
	}

	.search-field-input::-webkit-search-decoration {
		display: none;
		-webkit-appearance: none;
	}

	.search-field-input:disabled {
		cursor: default;
	}

	.search-field-clear {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		margin: 0;
		margin-inline-start: -12px;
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
	:where(.search-field-clear:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: calc(-1 * var(--glass-focus-ring-width, 2px));
		box-shadow: inset 0 0 0 calc(2 * var(--glass-focus-ring-width, 2px)) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	@media (prefers-contrast: more) {
		.search-field {
			--_edge: color-mix(in srgb, currentColor 60%, transparent);
		}
	}
	:global(:where(:root[data-contrast='more'])) .search-field {
		--_edge: color-mix(in srgb, currentColor 60%, transparent);
	}

	/* Shared focus ring, on the capsule while the input has focus. :where keeps
	   it at zero specificity, so a page's own focus rules win. */
	:where(.search-field-box:has(.search-field-input:focus-visible)) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* Inside the glass, which clips, the ring is drawn within the capsule
	   (see focusRingFit). */
	:where(.search-field-box:global([data-focus-ring='inset']):has(.search-field-input:focus-visible)) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	.search-field-box:global([data-focus-ring='inset']):where(:has(.search-field-input:focus-visible)) {
		outline-offset: calc(-2 * var(--glass-focus-ring-width, 2px));
	}

	@media (forced-colors: active) {
		.search-field-box {
			border: 1px solid CanvasText;
		}
		.search-field.is-disabled .search-field-box {
			opacity: 1;
			border-color: GrayText;
		}
	}
</style>
