<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { getIconPath } from '../../icons';
	import { dragSurface } from '../../actions/dragSurface';
	import {
		detentFractions,
		isDragStartAllowed,
		sheetYForFraction,
		detentAt,
		type SheetDetentName
	} from '../../actions/dragSnapMath';
	import { startSheetExit, type SheetExit } from '../../actions/sheetExit';
	import { inertSiblings } from '../../actions/inertSiblings';
	import { trapTab } from '../../actions/focusTrap';
	import {
		canCloseSheet,
		closeButtonLeads,
		initialDetentIndex,
		isAtScrollTop,
		sheetKeyAction
	} from '../../actions/sheetLogic';

	/** The parts of the sheet a drag starts from on the press: the handle and the header. */
	const DRAG_REGIONS = '.sheet-handle-container, .sheet-header';

	/**
	 * The body, where a press only arms a drag that starts once it pulls down
	 * with the content at the top, so taps and scrolling there keep working.
	 */
	const BODY_DRAG_REGION = '.sheet-content';

	interface Props {
		isOpen?: boolean;
		title?: string;
		children: Snippet;
		onClose?: () => void;
		onDetentChange?: (name: SheetDetentName) => void;
		detents?: readonly SheetDetentName[];
		initialDetent?: SheetDetentName;
		showHandle?: boolean;
		draggable?: boolean;
		/**
		 * Turns off drag to dismiss, mirroring SwiftUI's interactiveDismissDisabled.
		 * Dragging below the smallest detent then rubber-bands and snaps back. The
		 * close button, Escape and the backdrop still close the sheet.
		 */
		interactiveDismissDisabled?: boolean;
		/**
		 * Which side of the header the close button sits on. 'leading' (the
		 * default, as on iOS 26 sheets) is the left in LTR and the right in RTL;
		 * 'trailing' is the opposite side, the placement before 1.9. The button
		 * moves in the DOM too, so it is first in the header's Tab order when it
		 * leads.
		 */
		closePlacement?: 'leading' | 'trailing';
		class?: string;
	}

	let {
		isOpen = $bindable(false),
		title = '',
		children,
		onClose,
		onDetentChange,
		detents = ['medium', 'large'],
		initialDetent = 'medium',
		showHandle = true,
		draggable = true,
		interactiveDismissDisabled = false,
		closePlacement = 'leading',
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const titleId = `${uid}-title`;

	const closeLeads = $derived(closeButtonLeads(closePlacement));

	const fractions = $derived(detentFractions(detents));
	const initialIndex = $derived(initialDetentIndex(detents, initialDetent));

	let currentIndex = $derived(initialIndex);
	let sheetEl = $state<HTMLElement | undefined>();

	// The sheet stays in the DOM after isOpen turns false, for as long as its exit
	// animation runs. `mounted` is set once it has been shown and cleared when the
	// exit completes.
	let mounted = $state(false);
	let exit: SheetExit | null = null;
	let opener: Element | null = null;
	let releaseInert: (() => void) | null = null;

	const present = $derived(isOpen || mounted);
	const sheetState = $derived(isOpen ? 'open' : 'closing');

	/** Slide the sheet away, then unmount. Safe to call more than once. */
	function beginExit() {
		if (exit) return;
		if (!sheetEl) {
			finishExit();
			return;
		}
		let done = false;
		const handle = startSheetExit({
			element: sheetEl,
			restoreY: sheetYForFraction(detentAt(fractions, currentIndex)),
			onDone: () => {
				done = true;
				finishExit();
			}
		});
		// Under reduced motion onDone has already run, so there is nothing to track.
		if (!done) exit = handle;
	}

	function finishExit() {
		exit = null;
		mounted = false;
		// The opener sits behind the sheet, so it cannot take focus until the page
		// is no longer inert.
		releaseInert?.();
		if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
		opener = null;
	}

	function close() {
		// A closed or already closing sheet ignores repeat requests, so onClose
		// fires exactly once per close.
		if (!canCloseSheet(isOpen, exit !== null)) return;
		beginExit();
		isOpen = false;
		onClose?.();
	}

	function handleKeydown(e: KeyboardEvent) {
		// The window listener is always attached, so a closed sheet would
		// otherwise fire onClose on every Escape: sheetKeyAction ignores keys then.
		// A key something inside already handled, such as Escape closing a menu
		// or a popover in the sheet, is not the sheet's.
		if (e.defaultPrevented) return;
		const action = sheetKeyAction(e.key, isOpen);
		if (action === 'close') {
			e.preventDefault();
			close();
		} else if (action === 'trap' && sheetEl) {
			trapTab(e, sheetEl);
		}
	}

	function handleBackdropClick(e: MouseEvent) {
		if (e.target === e.currentTarget) {
			close();
		}
	}

	function handleSnap(index: number) {
		currentIndex = index;
		const name = detents[index];
		if (name) onDetentChange?.(name);
	}

	function canStartDrag(event: PointerEvent): boolean {
		if (exit || !sheetEl) return false;
		return isDragStartAllowed(event.target as Element | null, sheetEl, DRAG_REGIONS);
	}

	function canStartBodyDrag(event: PointerEvent): boolean {
		if (exit || !sheetEl) return false;
		return isDragStartAllowed(event.target as Element | null, sheetEl, BODY_DRAG_REGION);
	}

	/**
	 * Whether the content is scrolled to the top, mirrored to data-scroll-at-top.
	 * The browser reads touch-action when a touch begins, so this has to be right
	 * before the next pointerdown, not worked out during it.
	 */
	let contentAtTop = $state(true);

	function trackScrollTop(node: HTMLElement) {
		// Content is mounted afresh on every open, so start from its real offset.
		const sync = () => (contentAtTop = isAtScrollTop(node.scrollTop));
		sync();
		node.addEventListener('scroll', sync, { passive: true });
		return () => node.removeEventListener('scroll', sync);
	}

	// Follows isOpen: shows the sheet, cancels a pending exit when it is reopened
	// mid-animation, and starts the exit when the parent clears isOpen itself.
	$effect(() => {
		if (isOpen) {
			if (exit) {
				exit.cancel();
				exit = null;
			}
			mounted = true;
		} else if (sheetEl && mounted) {
			beginExit();
		}
	});

	// Move focus into the dialog when it appears and give it back on close.
	$effect(() => {
		if (!sheetEl) return;
		opener = document.activeElement;
		// Leave focus alone if something inside (an autofocus field) already has it.
		if (!sheetEl.contains(opener)) sheetEl.focus({ preventScroll: true });
	});

	// The page behind a modal dialog is inert for as long as the sheet is on screen.
	// Declared after the focus effect so the opener is recorded before it goes inert.
	$effect(() => {
		if (!sheetEl) return;
		const release = inertSiblings(sheetEl);
		releaseInert = release;
		return () => {
			release();
			if (releaseInert === release) releaseInert = null;
		};
	});

	$effect(() => {
		if (present) {
			document.body.style.overflow = 'hidden';
		}
		return () => {
			document.body.style.overflow = '';
		};
	});

	$effect(() => () => exit?.cancel());
</script>

<svelte:window onkeydown={handleKeydown} />

{#snippet closeButton()}
	<button type="button" class="sheet-close-btn" onclick={close} aria-label="Close">
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2.5"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			{@html getIconPath('xmark')}
		</svg>
	</button>
{/snippet}

{#if present}
	<div
		class="sheet-backdrop"
		class:open={isOpen}
		data-sheet-state={sheetState}
		onclick={handleBackdropClick}
		onkeydown={(e) => e.key === 'Escape' && !e.defaultPrevented && close()}
		role="presentation"
	>
		<div
			bind:this={sheetEl}
			class="sheet-container {className}"
			style:--sheet-hidden-height={sheetYForFraction(detentAt(fractions, currentIndex))}
			class:open={isOpen}
			data-sheet-state={sheetState}
			role="dialog"
			aria-modal="true"
			aria-labelledby={title ? titleId : undefined}
			aria-label={title ? undefined : 'Sheet'}
			tabindex="-1"
			{@attach fromAction(dragSurface, () => ({
				detents: fractions,
				initial: currentIndex,
				disabled: !draggable || (fractions.length < 2 && interactiveDismissDisabled),
				canStart: canStartDrag,
				canStartAfterSlop: canStartBodyDrag,
				onSnap: handleSnap,
				...(interactiveDismissDisabled ? {} : { onDismiss: close })
			}))}
		>
			{#if showHandle}
				<div class="sheet-handle-container">
					<div class="sheet-handle"></div>
				</div>
			{/if}

			{#if title}
				<header class="sheet-header" data-close-placement={closeLeads ? 'leading' : 'trailing'}>
					{#if closeLeads}
						{@render closeButton()}
					{:else}
						<div class="sheet-spacer"></div>
					{/if}
					<h2 class="sheet-title" id={titleId}>{title}</h2>
					{#if closeLeads}
						<div class="sheet-spacer"></div>
					{:else}
						{@render closeButton()}
					{/if}
				</header>
			{/if}

			<div class="sheet-content" data-scroll-at-top={contentAtTop} {@attach trackScrollTop}>
				{@render children()}
			</div>
		</div>
	</div>
{/if}

<style>
	.sheet-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.4);
		backdrop-filter: blur(var(--glass-backdrop-blur, 4px));
		-webkit-backdrop-filter: blur(var(--glass-backdrop-blur, 4px));
		z-index: 1000;
		opacity: 0;
		visibility: hidden;
		/* The fade runs in step with the sheet's slide, and stops with it under
		   reduced motion. */
		transition:
			opacity var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1)),
			visibility var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1));
	}

	.sheet-backdrop.open {
		opacity: 1;
		visibility: visible;
	}

	/* An exiting sheet ignores the pointer: no second close, no new drag. */
	.sheet-backdrop[data-sheet-state='closing'],
	.sheet-container[data-sheet-state='closing'] {
		pointer-events: none;
	}

	.sheet-container {
		--sheet-y: 100vh;
		position: fixed;
		left: 0;
		right: 0;
		top: 0;
		height: 100vh;
		box-sizing: border-box;
		margin: 0 auto;
		background: var(--glass-sheet-bg);
		backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		-webkit-backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		border-radius: var(--glass-radius-xl) var(--glass-radius-xl) 0 0;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		transform: translateY(var(--sheet-y));
		transition: transform var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1));
		z-index: 1001;
		border-top: 1px solid var(--glass-border);
		box-shadow:
			0 -8px 32px -8px var(--glass-shadow),
			inset 0 1px 0 0 var(--glass-highlight);
		touch-action: none;
		outline: none;
	}

	.sheet-handle-container {
		display: flex;
		justify-content: center;
		padding: 8px 0;
		cursor: grab;
	}
	.sheet-handle-container:active {
		cursor: grabbing;
	}

	.sheet-handle {
		width: 36px;
		height: 5px;
		background: var(--glass-handle);
		border-radius: 3px;
	}

	/* Title centred between the close button and an empty cell of the same
	   width, so the title stays centred whatever its length. The header is also a
	   drag region. */
	.sheet-header {
		padding: 0 var(--spacing-md);
		height: 56px;
		border-bottom: 1px solid var(--glass-divider);
		display: grid;
		grid-template-columns: 36px minmax(0, 1fr) 36px;
		align-items: center;
		gap: var(--spacing-sm);
		/* The library does not set --color-text, so fall back to the theme's own
		   text colour: unset, the header took the page's, black by default, onto
		   a dark sheet. The close button glyph follows it through currentColor. */
		color: var(--color-text, var(--glass-text-color-default, #f5f5f7));
	}

	/* Grid lines are logical: column 1 is the inline start, so a leading close
	   button sits on the left in LTR and on the right in RTL. The DOM order
	   matches, so Tab reaches the button on the side it is drawn. */
	.sheet-title {
		grid-column: 2;
	}

	.sheet-header[data-close-placement='leading'] .sheet-close-btn,
	.sheet-header[data-close-placement='trailing'] .sheet-spacer {
		grid-column: 1;
	}

	.sheet-header[data-close-placement='leading'] .sheet-spacer,
	.sheet-header[data-close-placement='trailing'] .sheet-close-btn {
		grid-column: 3;
	}

	/* The button is narrower than its column. Each placement pushes it to the
	   column's side nearest the title, so the two sit the same distance in from
	   the header's padding and are exact mirrors. */
	.sheet-header[data-close-placement='leading'] .sheet-close-btn {
		justify-self: end;
	}

	.sheet-header[data-close-placement='trailing'] .sheet-close-btn {
		justify-self: start;
	}

	.sheet-close-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		padding: 0;
		border: none;
		border-radius: 50%;
		/* currentColor, so the glyph and its tint follow the text colour even when
		   the page defines no --color-text token. */
		background: color-mix(in srgb, currentColor 10%, transparent);
		color: var(--color-text-secondary, currentColor);
		cursor: pointer;
		transition: background var(--transition-fast), opacity var(--transition-fast);
	}

	.sheet-close-btn:hover {
		background: color-mix(in srgb, currentColor 16%, transparent);
	}

	.sheet-close-btn:focus-visible {
		/* Two tones, so the ring holds 3:1 on a dark or a light sheet. The inner
		   ring is the shadow hugging the button, the outer one the outline. */
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--sheet-focus-ring-outer, #3b8eea));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--sheet-focus-ring-inner, #ffffff);
	}

	.sheet-title {
		font-size: 17px;
		font-weight: 600;
		color: var(--color-text, var(--glass-text-color-default, #f5f5f7));
		text-align: center;
		font-family: var(--font-system);
		margin: 0;
	}

	.sheet-spacer {
		width: 36px;
	}

	/* The sheet is a viewport tall and pushed down to its detent, so that much of
	   it is below the screen. The content gives it up, or its end could never be
	   scrolled into view. It follows the settled detent, not the finger, so a drag
	   does not lay the content out again on every move. */
	.sheet-content {
		flex: 1;
		margin-bottom: var(--sheet-hidden-height, 0px);
		overflow-y: auto;
		overflow-x: hidden;
		-webkit-overflow-scrolling: touch;
		font-family: var(--font-system);
		/* Scrolled down, the content keeps every native pan; a pull down scrolls it
		   back up. */
		touch-action: pan-x pan-y;
	}

	/* On a phone 100vh can reach behind the browser bars, which hides that much
	   more of the sheet. */
	@supports (height: 100dvh) {
		.sheet-content {
			margin-bottom: calc(var(--sheet-hidden-height, 0px) + 100vh - 100dvh);
		}
	}

	/* At the top, the browser keeps only the pan that scrolls the content down
	   (a finger moving up), so a finger moving down reaches the drag handlers
	   instead of becoming a pan and a pointercancel. Engines without directional
	   pans keep pan-x pan-y: the body scrolls, and touch drags use the handle. */
	@supports (touch-action: pan-down) {
		.sheet-content[data-scroll-at-top='true'] {
			touch-action: pan-x pan-down;
		}
	}

	@media (min-width: 769px) {
		.sheet-container {
			max-width: var(--glass-sheet-max-width, 900px);
		}
	}
</style>
