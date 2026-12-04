<script lang="ts">
	import { untrack } from 'svelte';
	import type { AlertAction } from '../../constants/alertAction';
	import {
		actionSheetDismissal,
		actionSheetGroups,
		initialFocusIndex,
		warnAlertActions
	} from '../../actions/alertLogic';
	import { openModalDialog } from '../../actions/modalDialog';
	import {
		isCompactWidth,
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
		 * The control that opened the sheet. On a regular width the sheet grows out
		 * of it, as iOS 26 does. Without one, or on a compact width, the sheet rises
		 * from the bottom edge.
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
	const anchored = $derived(anchor !== null && !isCompactWidth(viewportWidth));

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
			if (anchored && anchor) playGrow(dialog, anchor, prefersReducedMotion());
			return openModalDialog(dialog, {
				layer: dialog.parentElement,
				initialFocus: () => {
					const index = initialFocusIndex(actions, anchored);
					return index === null ? null : (buttonEls[index] ?? null);
				},
				onEscape: cancel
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
	<div
		class="glass-action-sheet-backdrop"
		class:anchored
		role="presentation"
		onclick={handleBackdropClick}
	>
		<div
			bind:this={dialogEl}
			class="glass-action-sheet {className}"
			class:anchored
			data-placement={anchored ? 'anchored' : 'bottom'}
			role="alertdialog"
			aria-modal="true"
			aria-labelledby={title ? titleId : undefined}
			aria-label={title ? undefined : label}
			aria-describedby={message ? messageId : undefined}
			tabindex="-1"
		>
			<div class="glass-action-sheet-group">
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
			<!-- Anchored, iOS draws no Cancel button: a tap outside or Escape
			     cancels. The button is kept, hidden from sight, so screen reader
			     users (touch VoiceOver has no Escape) can still cancel, and it
			     shows while it has keyboard focus. It shows over the page beside
			     the sheet, out of the sheet's flow, so the sheet and its rows never
			     move under the pointer. -->
			{#if groups.cancel !== null}
				<div class="glass-action-sheet-group cancel-group" class:concealed={anchored}>
					{@render actionButton(groups.cancel)}
				</div>
			{/if}
		</div>
	</div>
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
		align-items: flex-end;
		justify-content: center;
		padding: 8px 8px max(8px, env(safe-area-inset-bottom));
		box-sizing: border-box;
		background: rgba(0, 0, 0, 0.4);
		animation: glass-action-sheet-fade var(--glass-action-sheet-duration, 0.3s) ease-out;
	}

	/* Anchored, the page stays visible: iOS does not dim behind a popover. */
	.glass-action-sheet-backdrop.anchored {
		background: transparent;
	}

	.glass-action-sheet {
		box-sizing: border-box;
		width: min(400px, 100%);
		max-height: calc(100vh - 16px);
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 8px;
		color: var(--color-text, var(--glass-text-color-default, #f5f5f7));
		font-family: var(--font-system);
		outline: none;
		animation: glass-action-sheet-rise var(--glass-action-sheet-duration, 0.3s) cubic-bezier(0.32, 0.72, 0, 1);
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

	.glass-action-sheet-group {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		background: var(--glass-sheet-bg);
		backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		-webkit-backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		border: var(--glass-border-width) solid var(--glass-border);
		border-radius: var(--glass-action-sheet-radius, 28px);
		box-shadow:
			0 16px 48px -12px var(--glass-shadow),
			inset 0 1px 0 0 var(--glass-highlight);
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

	.glass-action-sheet-header {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 16px 20px 12px;
		text-align: center;
	}

	.glass-action-sheet-title {
		margin: 0;
		font-size: 13px;
		font-weight: 600;
		line-height: 1.35;
	}

	.glass-action-sheet-message {
		margin: 0;
		font-size: 13px;
		line-height: 1.35;
	}

	.glass-action-sheet-button {
		min-height: 52px;
		padding: 12px 20px;
		font: inherit;
		font-size: 17px;
		color: inherit;
		background: none;
		border: none;
		border-top: var(--glass-border-width) solid var(--glass-divider);
		cursor: pointer;
		transition: background var(--transition-fast);
		--_danger-text: var(--color-danger-text, color-mix(in srgb, var(--color-danger) var(--glass-danger-text-strength, 30%), var(--glass-text-toward, white)));
	}

	.glass-action-sheet-group > .glass-action-sheet-button:first-child {
		border-top: none;
		/* The group clips to its rounded corners, so the button at each end
		   takes those corners too, and its inset focus ring follows the
		   capsule instead of being cut off at the ends. */
		border-top-left-radius: inherit;
		border-top-right-radius: inherit;
	}

	.glass-action-sheet-group > .glass-action-sheet-button:last-child {
		border-bottom-left-radius: inherit;
		border-bottom-right-radius: inherit;
	}

	.glass-action-sheet-button:hover:not(:disabled) {
		background: var(--glass-hover-bg);
	}

	.glass-action-sheet-button:active:not(:disabled) {
		background: var(--glass-active-bg);
	}

	.glass-action-sheet-button.destructive {
		color: var(--_danger-text);
	}

	.glass-action-sheet-button.cancel,
	.glass-action-sheet-button.preferred {
		font-weight: 600;
	}

	.glass-action-sheet-button:disabled {
		cursor: default;
		opacity: 0.45;
	}

	/* Shared focus ring, drawn inside because the group clips. :where keeps it at
	   zero specificity, so a page's own focus rules win. */
	:where(.glass-action-sheet-button:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: calc(-1 * var(--glass-focus-ring-width, 2px));
		box-shadow: inset 0 0 0 calc(2 * var(--glass-focus-ring-width, 2px)) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	@keyframes glass-action-sheet-rise {
		from {
			transform: translateY(100%);
		}
		to {
			transform: translateY(0);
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

	/* Reduced motion: the sheet fades in where it ends up, with no slide. */
	@media (prefers-reduced-motion: reduce) {
		.glass-action-sheet:not(.anchored) {
			animation-name: glass-action-sheet-fade;
		}
	}

	:global([data-reduced-motion='true']) .glass-action-sheet:not(.anchored) {
		animation-name: glass-action-sheet-fade;
	}
</style>
