<script lang="ts">
	import { untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { adaptiveTone } from '../../actions/adaptiveTone';
	import type { AlertAction } from '../../constants/alertAction';
	import {
		DEFAULT_ALERT_ACTIONS,
		alertLayout,
		escapeActionIndex,
		initialFocusIndex,
		submitActionIndex,
		warnAlertActions
	} from '../../actions/alertLogic';
	import { openModalDialog } from '../../actions/modalDialog';

	/** The optional text field of an alert, as in SwiftUI's alert with a TextField action. */
	interface AlertTextField {
		/** The field's accessible name. */
		label: string;
		placeholder?: string | undefined;
		type?: 'text' | 'password' | 'email' | 'url' | 'tel' | 'search' | undefined;
	}

	interface Props {
		/** Whether the alert is on screen. Choosing any action sets it back to false. */
		isOpen?: boolean;
		/** The alert's title, which also names the dialog. */
		title: string;
		/** Text under the title, which also describes the dialog. */
		message?: string | undefined;
		/** The buttons. With none, the alert shows a single OK button. */
		actions?: readonly AlertAction[] | undefined;
		/** Adds a text field above the buttons. Its text is bound through `value`. */
		textField?: AlertTextField | undefined;
		/** The text in the text field. */
		value?: string;
		/** Runs after an action closes the alert. */
		onClose?: (() => void) | undefined;
		class?: string | undefined;
	}

	let {
		isOpen = $bindable(false),
		title,
		message,
		actions = DEFAULT_ALERT_ACTIONS,
		textField,
		value = $bindable(''),
		onClose,
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const titleId = `${uid}-title`;
	const messageId = `${uid}-message`;

	const shown = $derived(actions.length > 0 ? actions : DEFAULT_ALERT_ACTIONS);
	const layout = $derived(alertLayout(shown));

	let dialogEl = $state<HTMLElement | undefined>();
	let fieldEl = $state<HTMLInputElement | undefined>();
	const buttonEls: (HTMLButtonElement | undefined)[] = $state([]);

	$effect(() => warnAlertActions('Alert', actions));

	function choose(index: number) {
		const action = shown[index];
		if (!action || action.disabled || !isOpen) return;
		isOpen = false;
		action.onclick?.();
		onClose?.();
	}

	function handleFieldKeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter' || event.isComposing) return;
		const index = submitActionIndex(shown);
		if (index === null) return;
		event.preventDefault();
		choose(index);
	}

	$effect(() => {
		const dialog = dialogEl;
		if (!dialog) return;
		return untrack(() =>
			openModalDialog(dialog, {
				layer: dialog,
				initialFocus: () => {
					if (fieldEl) return fieldEl;
					const index = initialFocusIndex(shown);
					return index === null ? null : (buttonEls[index] ?? null);
				},
				onEscape: () => {
					const index = escapeActionIndex(shown);
					if (index !== null) choose(index);
				},
				// The browser closed the dialog itself. It is gone from the screen,
				// so the alert closes too, with its Escape action if it has one.
				onClosed: () => {
					const index = escapeActionIndex(shown);
					if (index !== null) choose(index);
					else if (isOpen) {
						isOpen = false;
						onClose?.();
					}
				}
			})
		);
	});
</script>

{#if isOpen}
	<!-- The alert dialog, shown as a modal dialog so the dim is its ::backdrop
	     (see showModalInTopLayer). It covers the viewport and centres the
	     glass, which is drawn by the box inside. -->
	<dialog
		bind:this={dialogEl}
		class="glass-alert-backdrop"
		role="alertdialog"
		aria-modal="true"
		aria-labelledby={titleId}
		aria-describedby={message ? messageId : undefined}
		tabindex="-1"
	>
		<div class="glass-alert {className}" {@attach fromAction(adaptiveTone, () => ({}))}>
			<div class="glass-alert-text">
				<h2 class="glass-alert-title" id={titleId}>{title}</h2>
				{#if message}
					<p class="glass-alert-message" id={messageId}>{message}</p>
				{/if}
			</div>
			{#if textField}
				<input
					bind:this={fieldEl}
					bind:value
					class="glass-alert-field"
					type={textField.type ?? 'text'}
					aria-label={textField.label}
					placeholder={textField.placeholder}
					onkeydown={handleFieldKeydown}
				/>
			{/if}
			<div class="glass-alert-actions" data-axis={layout.axis}>
				{#each layout.order as index (index)}
					{@const action = shown[index]!}
					<button
						bind:this={buttonEls[index]}
						type="button"
						class="glass-alert-button"
						class:destructive={action.role === 'destructive'}
						class:cancel={action.role === 'cancel'}
						class:preferred={action.preferred}
						disabled={action.disabled}
						onclick={() => choose(index)}
					>
						{action.label}
					</button>
				{/each}
			</div>
		</div>
	</dialog>
{/if}

<style>
	.glass-alert-backdrop {
		position: fixed;
		inset: 0;
		z-index: 1100;
		/* Reset the browser's popover box, for when the backdrop is shown in the
		   top layer (see topLayer.ts). z-index is the fallback elsewhere. */
		margin: 0;
		border: none;
		width: auto;
		height: auto;
		max-width: none;
		max-height: none;
		overflow: visible;
		color: inherit;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: var(--spacing-md, 16px);
		/* The dim, where the dialog cannot be shown as a modal. */
		background: rgba(0, 0, 0, 0.4);
		animation: glass-alert-fade var(--glass-alert-duration, 0.25s) ease-out;
	}

	/* Shown as a modal, the dim is the ::backdrop, which Safari also lays under
	   its toolbar. A dim on the dialog box left a solid bar there instead. */
	.glass-alert-backdrop:modal {
		background: transparent;
	}

	/* It takes focus only when no button can, as the alert dialog itself. */
	.glass-alert-backdrop:focus {
		outline: none;
	}

	.glass-alert-backdrop::backdrop {
		background: rgba(0, 0, 0, 0.4);
		animation: glass-alert-fade var(--glass-alert-duration, 0.25s) ease-out;
	}

	.glass-alert {
		box-sizing: border-box;
		width: min(300px, 100%);
		max-height: calc(100vh - 32px);
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding: 22px 18px 18px;
		/* The veil the adaptive tone lays over the glass where its labels would
		   not hold 4.5:1 on the glass and on their lighter capsules: black
		   under white labels, white under black ones (see adaptiveTone). */
		background: linear-gradient(var(--_glass-tone-veil, transparent), var(--_glass-tone-veil, transparent)), var(--glass-sheet-bg);
		backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		-webkit-backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		border: var(--glass-border-width) solid var(--glass-border);
		border-radius: var(--glass-alert-radius, 34px);
		/* A drop shadow, and the rim of Glass inside every edge. */
		box-shadow:
			0 24px 60px -12px var(--glass-shadow),
			inset 0 0 0 0.5px var(--glass-highlight),
			inset 0 0 10px 0 rgba(255, 255, 255, 0.06);
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)));
		font-family: var(--font-system);
		text-align: center;
		outline: none;
		animation: glass-alert-pop var(--glass-alert-duration, 0.25s) cubic-bezier(0.32, 0.72, 0, 1);
	}

	/* Under reduced transparency the rim keeps its line and drops the glow, as on Glass. */
	@media (prefers-reduced-transparency: reduce) {
		.glass-alert {
			box-shadow:
				0 24px 60px -12px var(--glass-shadow),
				inset 0 0 0 0.5px var(--glass-highlight);
		}
	}
	:global(:where([data-reduced-transparency='true'])) .glass-alert {
		box-shadow:
			0 24px 60px -12px var(--glass-shadow),
			inset 0 0 0 0.5px var(--glass-highlight);
	}

	/* The text follows the tone of the backdrop (see adaptiveTone). The button
	   capsules and the destructive label follow it too, through private
	   variables, so a page's own --glass-highlight, --glass-danger-text-strength
	   and --glass-text-toward, on :root or any ancestor, keep applying.
	   Where the tone is the theme's, each tone value is the live one. Where it
	   is the other theme's, it is that theme's --glass-theme-* token.
	   adaptiveTone reads the capsule and the strength for each tone from here:
	   it measures the danger text on that capsule, starting from that
	   strength. Each capsule is the theme's highlight, lighter than the glass.
	   Where the labels would not hold on both, adaptiveTone veils the glass
	   instead (--_glass-tone-veil). */
	.glass-alert {
		--_glass-tone-label-fill-light: var(--glass-highlight);
		--_glass-tone-label-fill-dark: var(--glass-highlight);
		--_glass-tone-danger-strength-light: var(--glass-danger-text-strength, 25%);
		--_glass-tone-danger-strength-dark: var(--glass-danger-text-strength, 25%);
	}

	/* The dark theme: a light tone takes the light theme's values. */
	:global(:root:not([data-theme='light'])) .glass-alert {
		--_glass-tone-label-fill-light: var(--glass-theme-light-highlight);
		--_glass-tone-danger-strength-light: var(--glass-theme-light-danger-text-strength);
	}

	/* The light theme: a dark tone takes the dark theme's values. */
	:global(:root[data-theme='light']) .glass-alert {
		--_glass-tone-label-fill-dark: var(--glass-theme-dark-highlight);
		--_glass-tone-danger-strength-dark: var(--glass-theme-dark-danger-text-strength);
	}

	.glass-alert:global([data-glass-tone='light']) {
		--_alert-capsule: var(--_glass-tone-label-fill-light);
		--_alert-danger-strength: var(--_glass-tone-danger-strength-light);
		--_alert-toward: black;
	}

	.glass-alert:global([data-glass-tone='dark']) {
		--_alert-capsule: var(--_glass-tone-label-fill-dark);
		--_alert-danger-strength: var(--_glass-tone-danger-strength-dark);
		--_alert-toward: white;
	}

	/* iOS 26 leads the title and message from the inline start, with a bold
	   title (WWDC25 356). start, not left, so RTL mirrors it. */
	.glass-alert-text {
		display: flex;
		flex-direction: column;
		gap: 6px;
		text-align: start;
	}

	.glass-alert-title {
		margin: 0;
		font-size: 17px;
		font-weight: 700;
		line-height: 1.3;
	}

	.glass-alert-message {
		margin: 0;
		font-size: 14px;
		line-height: 1.4;
	}

	.glass-alert-field {
		box-sizing: border-box;
		width: 100%;
		padding: 10px 16px;
		font: inherit;
		font-size: 15px;
		color: inherit;
		background: color-mix(in srgb, currentColor 10%, transparent);
		border: var(--glass-border-width) solid var(--glass-border);
		/* A capsule, like the buttons under it, as in iOS 26. */
		border-radius: var(--glass-radius-full);
	}

	.glass-alert-field::placeholder {
		color: inherit;
		opacity: 0.7;
	}

	.glass-alert-actions {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.glass-alert-actions[data-axis='horizontal'] {
		flex-direction: row;
	}

	.glass-alert-button {
		flex: 1 1 0;
		min-width: 0;
		min-height: 44px;
		padding: 10px 16px;
		font: inherit;
		font-size: 17px;
		font-weight: 500;
		text-align: center;
		color: inherit;
		/* The glass highlight: a faint white lift on a dark alert and a near white
		   capsule on a light one, so every label, red included, keeps its contrast. */
		background-color: var(--_alert-capsule, var(--glass-highlight));
		border: none;
		border-radius: var(--glass-radius-full);
		cursor: pointer;
		transition: background var(--transition-fast), scale var(--transition-fast);
		--_danger-text: var(--color-danger-text, color-mix(in srgb, var(--color-danger) var(--_alert-danger-strength, var(--glass-danger-text-strength, 25%)), var(--_alert-toward, var(--glass-text-toward, white))));
	}

	.glass-alert-button:hover:not(:disabled) {
		background-image: linear-gradient(var(--glass-tone-hover-bg, var(--glass-hover-bg)), var(--glass-tone-hover-bg, var(--glass-hover-bg)));
	}

	/* Pressed, it shrinks a little, as on iOS, and not at all under reduced
	   motion, where --glass-motion-enabled is 0. scale changes no layout. The
	   ::after keeps the hit area where it was, so a press near the edge
	   still lands on the control when it lets go. */
	.glass-alert-button:active:not(:disabled) {
		scale: calc(1 - 0.03 * var(--glass-motion-enabled));
		background-image: linear-gradient(var(--glass-tone-press-bg, var(--glass-active-bg)), var(--glass-tone-press-bg, var(--glass-active-bg)));
	}

	/* An empty layer over the control, the same size at rest. While held it
	   reaches 2% past each edge, more than the 1.5% the shrink takes in, so
	   the hit area stays where it was. It is always there, so a press does
	   not add or move a layer under the pointer. */
	.glass-alert-button {
		position: relative;
	}

	.glass-alert-button::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.glass-alert-button:active:not(:disabled)::after {
		inset: -2%;
	}

	/* A page's own --color-danger-text first. Then, on a measured tone, the
	   theme's danger strength, or as much below it as holds 4.5:1 on the
	   capsule and the glass (see adaptiveTone). Else the theme's danger text. */
	.glass-alert-button.destructive {
		color: var(--color-danger-text, var(--glass-fg-danger, var(--_danger-text)));
	}

	/* The default action is filled with the accent, white text on it. */
	.glass-alert-button.preferred {
		font-weight: 600;
		color: #ffffff;
		background: var(--color-accent);
	}

	.glass-alert-button.preferred:hover:not(:disabled) {
		background: var(--color-accent-hover);
	}

	.glass-alert-button.preferred.destructive {
		background: var(--color-danger-active);
	}

	.glass-alert-button:disabled {
		cursor: default;
		opacity: 0.45;
	}

	/* Shared focus ring. :where keeps it at zero specificity, so a page's own
	   focus rules win. */
	:where(.glass-alert-button:focus-visible),
	:where(.glass-alert-field:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	@keyframes glass-alert-pop {
		from {
			opacity: 0;
			transform: scale(1.12);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	@keyframes glass-alert-fade {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	/* Reduced motion: the alert fades in, with no change of size. */
	@media (prefers-reduced-motion: reduce) {
		.glass-alert {
			animation-name: glass-alert-fade;
		}
	}

	:global([data-reduced-motion='true']) .glass-alert {
		animation-name: glass-alert-fade;
	}
</style>
