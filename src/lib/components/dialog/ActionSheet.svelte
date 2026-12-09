<script lang="ts">
	import { untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { adaptiveTone } from '../../actions/adaptiveTone';
	import type { AlertAction } from '../../constants/alertAction';
	import {
		actionSheetDismissal,
		actionSheetFocusIndex,
		actionSheetGroups,
		warnAlertActions
	} from '../../actions/alertLogic';
	import { openModalDialog } from '../../actions/modalDialog';
	import {
		isCompactWidth,
		isUsableAnchor,
		placeAnchored,
		playGrow,
		revealOffset,
		revealSide,
		type AnchorSide
	} from '../../actions/anchorPlacement';
	import { prefersReducedMotion } from '../../actions/reducedMotion';

	interface Props {
		/** Whether the action sheet is on screen. Choosing an action, Escape or a tap outside sets it back to false. */
		isOpen?: boolean;
		/** Optional heading. It names the dialog when given. */
		title?: string | undefined;
		/** Optional text under the title, which also describes the dialog. */
		message?: string | undefined;
		/** The choices. A `cancel` action is drawn apart, and runs on Escape or a tap outside. */
		actions: readonly AlertAction[];
		/**
		 * The control that opened the sheet. The sheet grows out of it, as iOS 26
		 * does. On a regular width it then sits beside it. Without one, or on a
		 * compact width, the sheet is centred on the page, with Cancel as its last
		 * button. An anchor that is detached or hidden counts as none.
		 */
		anchor?: HTMLElement | null | undefined;
		/** The dialog's accessible name when there is no title. */
		label?: string | undefined;
		/** Runs after the sheet closes, whatever closed it. */
		onClose?: (() => void) | undefined;
		class?: string | undefined;
	}

	let {
		isOpen = $bindable(false),
		title,
		message,
		actions,
		anchor = null,
		label = 'Actions',
		onClose,
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const titleId = `${uid}-title`;
	const messageId = `${uid}-message`;

	const groups = $derived(actionSheetGroups(actions));

	let viewportWidth = $state(typeof window === 'undefined' ? 0 : window.innerWidth);
	// An anchor that is detached or hidden has no box to grow from or sit by,
	// so the sheet treats it as none. Read when the sheet opens.
	const hasAnchor = $derived(isOpen && isUsableAnchor(anchor));
	const anchored = $derived(hasAnchor && !isCompactWidth(viewportWidth));

	/**
	 * The adaptive tone, run where the glass is: on the sheet when it is one
	 * centred panel, and on each group when it sits by its anchor, where the
	 * sheet itself draws nothing.
	 */
	const tone = fromAction(adaptiveTone, () => ({}));

	let dialogEl = $state<HTMLElement | undefined>();
	const buttonEls: (HTMLButtonElement | undefined)[] = $state([]);

	$effect(() => warnAlertActions('ActionSheet', actions));

	function close() {
		if (!isOpen) return;
		isOpen = false;
		onClose?.();
	}

	function choose(index: number) {
		const action = actions[index];
		if (!action || action.disabled || !isOpen) return;
		isOpen = false;
		action.onclick?.();
		onClose?.();
	}

	/** Escape and a tap outside: see actionSheetDismissal. */
	function cancel() {
		const outcome = actionSheetDismissal(actions);
		if (outcome === 'close') close();
		else if (outcome !== null) choose(outcome);
	}

	function handleBackdropClick(event: MouseEvent) {
		if (event.target === event.currentTarget) cancel();
	}

	/** The side of the anchor the open sheet took. It is kept until the sheet closes. */
	let lockedSide: AnchorSide | undefined;

	/**
	 * Room kept for the revealed Cancel's group borders, which the concealed
	 * group does not draw: 1.5px each at most, under increased contrast.
	 */
	const REVEAL_BORDER_ALLOWANCE = 4;

	/**
	 * Places an anchored sheet next to its anchor. The style is written straight
	 * to the element, not through state, so the grow that follows reads the
	 * final box. The side is chosen once, when the sheet opens. Where the hidden
	 * Cancel shows on focus is worked out here too, so focus never moves the
	 * sheet or its rows.
	 */
	function measure() {
		if (!dialogEl) return;
		if (!anchor || !anchored) {
			lockedSide = undefined;
			dialogEl.style.removeProperty('top');
			dialogEl.style.removeProperty('left');
			dialogEl.style.removeProperty('--_reveal-top');
			return;
		}
		const rtl = getComputedStyle(anchor).direction === 'rtl';
		const viewport = { width: window.innerWidth, height: window.innerHeight };
		const anchorRect = anchor.getBoundingClientRect();
		const panel = { width: dialogEl.offsetWidth, height: dialogEl.offsetHeight };
		const cancelButton = groups.cancel === null ? undefined : buttonEls[groups.cancel];
		const revealHeight = cancelButton ? cancelButton.offsetHeight + REVEAL_BORDER_ALLOWANCE : 0;
		// The side is chosen with room for Cancel on the far side, so the
		// revealed Cancel does not cover the anchor when the viewport allows.
		lockedSide ??= cancelButton ? revealSide(anchorRect, panel, revealHeight, viewport) : undefined;
		const p = placeAnchored(anchorRect, panel, viewport, 'center', rtl, lockedSide);
		lockedSide = p.side;
		dialogEl.style.top = `${p.top}px`;
		dialogEl.style.left = `${p.left}px`;
		if (cancelButton) {
			const offset = revealOffset(p.side, p.top, panel.height, revealHeight, viewport.height);
			dialogEl.style.setProperty('--_reveal-top', `${offset}px`);
		}
	}

	$effect(() => {
		const dialog = dialogEl;
		if (!dialog) return;
		return untrack(() => {
			lockedSide = undefined;
			measure();
			// Centred on a compact width, it still grows out of its anchor, as an
			// iPhone draws it. Only a sheet with no anchor scales in from the CSS.
			if (hasAnchor && anchor) playGrow(dialog, anchor, prefersReducedMotion());
			// The <dialog> around the sheet is the alert dialog. The sheet inside
			// is the glass, placed and grown here.
			const layer = dialog.parentElement ?? dialog;
			return openModalDialog(layer, {
				layer,
				initialFocus: () => {
					const index = actionSheetFocusIndex(actions, anchored);
					return index === null ? null : (buttonEls[index] ?? null);
				},
				onEscape: cancel,
				// The browser closed the dialog itself. It is gone from the screen,
				// so the sheet closes too, as a tap outside would close it.
				onClosed: () => {
					cancel();
					close();
				}
			});
		});
	});
</script>

<svelte:window onresize={() => ((viewportWidth = window.innerWidth), measure())} />

{#snippet actionButton(index: number)}
	{@const action = actions[index]!}
	<button
		bind:this={buttonEls[index]}
		type="button"
		class="glass-action-sheet-button"
		class:destructive={action.role === 'destructive'}
		class:cancel={action.role === 'cancel'}
		class:preferred={action.preferred}
		disabled={action.disabled}
		onclick={() => choose(index)}
	>
		{action.label}
	</button>
{/snippet}

{#if isOpen}
	<!-- The alert dialog, shown as a modal dialog so the dim is its ::backdrop
	     (see showModalInTopLayer). It covers the viewport, takes a tap outside
	     the sheet and lays the sheet out. The sheet inside draws the glass. -->
	<dialog
		class="glass-action-sheet-backdrop"
		class:anchored
		role="alertdialog"
		aria-modal="true"
		aria-labelledby={title ? titleId : undefined}
		aria-label={title ? undefined : label}
		aria-describedby={message ? messageId : undefined}
		tabindex="-1"
		onclick={handleBackdropClick}
	>
		<div
			bind:this={dialogEl}
			class="glass-action-sheet {className}"
			class:anchored
			class:grows={hasAnchor}
			data-placement={anchored ? 'anchored' : 'centered'}
			{@attach anchored ? undefined : tone}
		>
			<div class="glass-action-sheet-group" {@attach anchored ? tone : undefined}>
				{#if title || message}
					<div class="glass-action-sheet-header">
						{#if title}
							<h2 class="glass-action-sheet-title" id={titleId}>{title}</h2>
						{/if}
						{#if message}
							<p class="glass-action-sheet-message" id={messageId}>{message}</p>
						{/if}
					</div>
				{/if}
				{#each groups.main as index (index)}
					{@render actionButton(index)}
				{/each}
			</div>
			<!-- Centred, the group is laid out as part of the sheet's own panel, so
			     Cancel is its last capsule, as on iOS 26.
			     Anchored, iOS draws no Cancel button: a tap outside or Escape
			     cancels. The button is kept, hidden from sight, so screen reader
			     users (touch VoiceOver has no Escape) can still cancel, and it
			     shows while it has keyboard focus. It shows over the page beside
			     the sheet, out of the sheet's flow, so the sheet and its rows never
			     move under the pointer. -->
			{#if groups.cancel !== null}
				<div class="glass-action-sheet-group cancel-group" class:concealed={anchored} {@attach anchored ? tone : undefined}>
					{@render actionButton(groups.cancel)}
				</div>
			{/if}
		</div>
	</dialog>
{/if}

<style>
	.glass-action-sheet-backdrop {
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
		/* With no source, iOS 26 centres the action sheet (WWDC25 284). */
		align-items: center;
		justify-content: center;
		padding: 16px;
		box-sizing: border-box;
		/* The dim, where the dialog cannot be shown as a modal. */
		background: rgba(0, 0, 0, 0.4);
		animation: glass-action-sheet-fade var(--glass-action-sheet-duration, 0.3s) ease-out;
	}

	/* Shown as a modal, the dim is the ::backdrop, which Safari also lays under
	   its toolbar. A dim on the dialog box left a solid bar there instead. */
	.glass-action-sheet-backdrop:modal {
		background: transparent;
	}

	/* It takes focus only when no action can, as the alert dialog itself. */
	.glass-action-sheet-backdrop:focus {
		outline: none;
	}

	.glass-action-sheet-backdrop::backdrop {
		background: rgba(0, 0, 0, 0.4);
		animation: glass-action-sheet-fade var(--glass-action-sheet-duration, 0.3s) ease-out;
	}

	/* Anchored, the page stays visible: iOS does not dim behind a popover.
	   Separate rules, so an engine without ::backdrop keeps the first. */
	.glass-action-sheet-backdrop.anchored {
		background: transparent;
	}

	.glass-action-sheet-backdrop.anchored::backdrop {
		background: transparent;
	}

	.glass-action-sheet {
		box-sizing: border-box;
		width: min(320px, 100%);
		max-height: calc(100vh - 32px);
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 8px;
		/* --glass-fg follows the tone of the backdrop behind the glass. */
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)));
		font-family: var(--font-system);
		outline: none;
		animation: glass-action-sheet-pop var(--glass-action-sheet-duration, 0.3s) cubic-bezier(0.32, 0.72, 0, 1);
	}

	/* Centred, the sheet is one glass panel holding the header and every
	   capsule, Cancel last. A 48px capsule inset 16px makes the corners
	   concentric. */
	.glass-action-sheet:not(.anchored) {
		padding: 16px;
		/* The veil the adaptive tone lays over the glass where the labels would
		   not hold 4.5:1 on the glass and on their capsules (see adaptiveTone). */
		background: linear-gradient(var(--_glass-tone-veil, transparent), var(--_glass-tone-veil, transparent)), var(--glass-sheet-bg);
		backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		-webkit-backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		border: var(--glass-border-width) solid var(--glass-border);
		border-radius: var(--glass-action-sheet-radius, 40px);
		/* A drop shadow, and the rim of Glass inside every edge. */
		box-shadow:
			0 24px 60px -12px var(--glass-shadow),
			inset 0 0 0 0.5px var(--glass-highlight),
			inset 0 0 10px 0 rgba(255, 255, 255, 0.06);
	}

	.glass-action-sheet:not(.anchored) > .glass-action-sheet-group {
		display: contents;
	}

	.glass-action-sheet.anchored {
		position: fixed;
		width: 280px;
		/* The revealed Cancel is drawn outside the sheet's box, so the sheet
		   must not clip. Its action group scrolls instead. */
		max-height: none;
		overflow: visible;
		/* playGrow animates the grow from the anchor. */
		animation: none;
	}

	/* With an anchor, centred or not, playGrow animates the grow from it. */
	.glass-action-sheet.grows {
		animation: none;
	}

	.glass-action-sheet-group {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 16px;
		overflow: hidden;
		background: linear-gradient(var(--_glass-tone-veil, transparent), var(--_glass-tone-veil, transparent)), var(--glass-sheet-bg);
		/* By its anchor each group is toned on its own, so its text reads its
		   own tone. Centred, it is the sheet's. */
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)));
		backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		-webkit-backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		border: var(--glass-border-width) solid var(--glass-border);
		border-radius: var(--glass-action-sheet-radius, 40px);
		box-shadow:
			0 16px 48px -12px var(--glass-shadow),
			inset 0 0 0 0.5px var(--glass-highlight),
			inset 0 0 10px 0 rgba(255, 255, 255, 0.06);
	}

	/* Under reduced transparency the rim keeps its line and drops the glow, as
	   on Glass. */
	@media (prefers-reduced-transparency: reduce) {
		.glass-action-sheet:not(.anchored) {
			box-shadow:
				0 24px 60px -12px var(--glass-shadow),
				inset 0 0 0 0.5px var(--glass-highlight);
		}
		.glass-action-sheet-group {
			box-shadow:
				0 16px 48px -12px var(--glass-shadow),
				inset 0 0 0 0.5px var(--glass-highlight);
		}
	}
	:global(:where([data-reduced-transparency='true'])) .glass-action-sheet:not(.anchored) {
		box-shadow:
			0 24px 60px -12px var(--glass-shadow),
			inset 0 0 0 0.5px var(--glass-highlight);
	}
	:global(:where([data-reduced-transparency='true'])) .glass-action-sheet-group {
		box-shadow:
			0 16px 48px -12px var(--glass-shadow),
			inset 0 0 0 0.5px var(--glass-highlight);
	}

	.glass-action-sheet.anchored > .glass-action-sheet-group:first-child {
		max-height: calc(100vh - 16px);
		overflow-y: auto;
	}

	/* With focus, drawn beside the sheet at the offset measure() worked out,
	   over the page and out of the sheet's flow. */
	.cancel-group.concealed:focus-within {
		position: absolute;
		top: var(--_reveal-top, calc(100% + 8px));
		left: 0;
		right: 0;
		/* Revealed, Cancel is a glass capsule of its own. */
		padding: 0;
		border-radius: var(--glass-radius-full);
	}

	/* Hidden from sight until it has focus, but still in the accessibility tree
	   and the Tab order. */
	.cancel-group.concealed:not(:focus-within) {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
		border: 0;
	}

	/* The text follows the tone of the backdrop (see adaptiveTone), on the sheet
	   when centred and on each group by its anchor. The button capsules and the
	   destructive label follow it too, through private variables, as on the
	   Alert, so a page's own --glass-highlight, --glass-danger-text-strength and
	   --glass-text-toward keep applying. Where the tone is the theme's, each
	   tone value is the live one. Where it is the other theme's, it is that
	   theme's --glass-theme-* token. adaptiveTone reads the capsule and the
	   strength for each tone from here, measures the danger text on that
	   capsule, and veils the glass where the labels would not hold on both. */
	.glass-action-sheet,
	.glass-action-sheet-group {
		--_glass-tone-label-fill-light: var(--glass-highlight);
		--_glass-tone-label-fill-dark: var(--glass-highlight);
		--_glass-tone-danger-strength-light: var(--glass-danger-text-strength, 25%);
		--_glass-tone-danger-strength-dark: var(--glass-danger-text-strength, 25%);
	}

	/* The dark theme: a light tone takes the light theme's values. */
	:global(:root:not([data-theme='light'])) .glass-action-sheet,
	:global(:root:not([data-theme='light'])) .glass-action-sheet-group {
		--_glass-tone-label-fill-light: var(--glass-theme-light-highlight);
		--_glass-tone-danger-strength-light: var(--glass-theme-light-danger-text-strength);
	}

	/* The light theme: a dark tone takes the dark theme's values. */
	:global(:root[data-theme='light']) .glass-action-sheet,
	:global(:root[data-theme='light']) .glass-action-sheet-group {
		--_glass-tone-label-fill-dark: var(--glass-theme-dark-highlight);
		--_glass-tone-danger-strength-dark: var(--glass-theme-dark-danger-text-strength);
	}

	.glass-action-sheet:global([data-glass-tone='light']),
	.glass-action-sheet-group:global([data-glass-tone='light']) {
		--_sheet-capsule: var(--_glass-tone-label-fill-light);
		--_sheet-danger-strength: var(--_glass-tone-danger-strength-light);
		--_sheet-toward: black;
	}

	.glass-action-sheet:global([data-glass-tone='dark']),
	.glass-action-sheet-group:global([data-glass-tone='dark']) {
		--_sheet-capsule: var(--_glass-tone-label-fill-dark);
		--_sheet-danger-strength: var(--_glass-tone-danger-strength-dark);
		--_sheet-toward: white;
	}

	.glass-action-sheet-header {
		display: flex;
		flex-direction: column;
		gap: 4px;
		/* With the panel's 16px, the text sits 30px in, as on iOS 26. */
		padding: 8px 14px;
		text-align: start;
	}

	.glass-action-sheet-title {
		margin: 0;
		font-size: 17px;
		font-weight: 600;
		line-height: 1.3;
	}

	.glass-action-sheet-message {
		margin: 0;
		font-size: 15px;
		line-height: 1.35;
		/* Secondary, grey as on iOS, where the page or the glass tone sets it. */
		color: var(--glass-fg-secondary, var(--color-text-secondary, var(--color-text, var(--glass-text-color-default, #f5f5f7))));
	}

	/* Each action is a full width capsule on the glass highlight, as in Alert.
	   The destructive label is dark enough (light) or light enough (dark) to
	   hold 4.5:1 on the grey fill iOS 26 tints the capsule with as well, so a
	   page that sets that fill keeps it readable. */
	.glass-action-sheet-button {
		min-height: 48px;
		padding: 12px 20px;
		font: inherit;
		font-size: 17px;
		color: inherit;
		background-color: var(--_sheet-capsule, var(--glass-highlight));
		border: none;
		border-radius: var(--glass-radius-full);
		cursor: pointer;
		transition: background var(--transition-fast), scale var(--transition-fast);
		--_danger-text: var(--color-danger-text, color-mix(in srgb, var(--color-danger) var(--_sheet-danger-strength, var(--glass-danger-text-strength, 25%)), var(--_sheet-toward, var(--glass-text-toward, white))));
	}

	.glass-action-sheet-button:hover:not(:disabled) {
		background-image: linear-gradient(var(--glass-tone-hover-bg, var(--glass-hover-bg)), var(--glass-tone-hover-bg, var(--glass-hover-bg)));
	}

	/* Pressed, it shrinks a little, as on iOS, and not at all under reduced
	   motion, where --glass-motion-enabled is 0. scale changes no layout. The
	   ::after keeps the hit area where it was, so a press near the edge
	   still lands on the control when it lets go. */
	.glass-action-sheet-button:active:not(:disabled) {
		scale: calc(1 - 0.03 * var(--glass-motion-enabled));
		background-image: linear-gradient(var(--glass-tone-press-bg, var(--glass-active-bg)), var(--glass-tone-press-bg, var(--glass-active-bg)));
	}

	/* An empty layer over the control, the same size at rest. While held it
	   reaches 2% past each edge, more than the 1.5% the shrink takes in, so
	   the hit area stays where it was. It is always there, so a press does
	   not add or move a layer under the pointer. */
	.glass-action-sheet-button {
		position: relative;
	}

	.glass-action-sheet-button::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.glass-action-sheet-button:active:not(:disabled)::after {
		inset: -2%;
	}

	/* A page's own --color-danger-text first. Then, on a measured tone, the
	   theme's danger strength, or as much below it as holds 4.5:1 on the
	   capsule and the glass (see adaptiveTone). Else the theme's danger text. */
	.glass-action-sheet-button.destructive {
		color: var(--color-danger-text, var(--glass-fg-danger, var(--_danger-text)));
	}

	/* iOS 26 sets Cancel in the regular weight. */
	.glass-action-sheet-button.preferred {
		font-weight: 600;
	}

	.glass-action-sheet-button:disabled {
		cursor: default;
		opacity: 0.45;
	}

	/* Shared focus ring, drawn inside, where it follows the capsule and the
	   revealed Cancel's group does not clip it. :where keeps it at
	   zero specificity, so a page's own focus rules win. */
	:where(.glass-action-sheet-button:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: calc(-1 * var(--glass-focus-ring-width, 2px));
		box-shadow: inset 0 0 0 calc(2 * var(--glass-focus-ring-width, 2px)) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* Forced colours drop the capsule fill, so a border keeps each action's
	   edge. */
	@media (forced-colors: active) {
		.glass-action-sheet-button {
			border: 1px solid ButtonText;
		}
	}

	@keyframes glass-action-sheet-pop {
		from {
			opacity: 0;
			transform: scale(1.12);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	@keyframes glass-action-sheet-fade {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	/* Reduced motion: the sheet fades in where it ends up, with no scale. */
	@media (prefers-reduced-motion: reduce) {
		.glass-action-sheet:not(.anchored) {
			animation-name: glass-action-sheet-fade;
		}
	}

	:global([data-reduced-motion='true']) .glass-action-sheet:not(.anchored) {
		animation-name: glass-action-sheet-fade;
	}
</style>
