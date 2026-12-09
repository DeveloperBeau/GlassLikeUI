<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { SheetDetent, SheetDetentName, SheetLabels } from '../../actions/dragSnapMath';

	export interface SheetProps<D extends SheetDetent = SheetDetentName> {
		isOpen?: boolean;
		title?: string;
		children: Snippet;
		onClose?: () => void;
		/** Called with the detent the sheet settles on after a drag or a key press. */
		onDetentChange?: (detent: D) => void;
		/**
		 * The sizes the sheet snaps to: the named sizes, or custom ones as
		 * `{ fraction }` (a share of the viewport height, like SwiftUI's
		 * `.fraction`) or `{ height }` (CSS pixels, like `.height`). Mix freely in
		 * any order: the sheet sorts them, and counts sizes that match once.
		 */
		detents?: readonly D[];
		/** The detent the sheet opens at. A custom one matches by value. */
		initialDetent?: D;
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
		/**
		 * `false` shows a non-modal sheet, like a SwiftUI sheet with background
		 * interaction enabled: no dimmed backdrop, and the page behind stays
		 * usable. Focus is not trapped and the page is not made inert. Escape
		 * closes it only while focus is inside it. Default `true`.
		 */
		modal?: boolean;
		/**
		 * Floats the sheet in from the screen edges with rounded bottom corners, as
		 * iOS 26 shows sheets below full height. At a full height detent (`large`
		 * or taller) it meets the edges and turns more opaque. Default `true`.
		 */
		inset?: boolean;
		/**
		 * The grabber's spoken words, to translate them: its name (`size`), the
		 * named detents and `pixels(n)` for a height detent. Any left out stay
		 * in English.
		 */
		labels?: Partial<SheetLabels>;
		class?: string;
	}
</script>

<script lang="ts" generics="D extends SheetDetent = SheetDetentName">
	import { untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { getIconPath } from '../../icons';
	import { dragSurface } from '../../actions/dragSurface';
	import { adaptiveTone } from '../../actions/adaptiveTone';
	import {
		detentLabel,
		sheetLabels,
		isDragStartAllowed,
		isFullHeightFraction,
		clampIndex,
		detentKey,
		isDetentOffered,
		levelIndexOf,
		openingDetent,
		normalizeDetents,
		sheetYForFraction,
		detentAt
	} from '../../actions/dragSnapMath';
	import { startSheetExit, type SheetExit } from '../../actions/sheetExit';
	import { inertSiblings } from '../../actions/inertSiblings';
	import { closeTopLayerDialog, showModalInTopLayer } from '../../actions/topLayer';
	import { trapTab } from '../../actions/focusTrap';
	import {
		canCloseSheet,
		closeButtonLeads,
		grabberKeyTarget,
		isAtScrollTop,
		sheetKeyAction,
		shouldReturnFocus
	} from '../../actions/sheetLogic';

	/** The parts of the sheet a drag starts from on the press: the handle and the header. */
	const DRAG_REGIONS = '.sheet-handle-container, .sheet-header';

	/**
	 * The body, where a press only arms a drag that starts once it pulls down
	 * with the content at the top, so taps and scrolling there keep working.
	 */
	const BODY_DRAG_REGION = '.sheet-content';

	let {
		isOpen = $bindable(false),
		title = '',
		children,
		onClose,
		onDetentChange,
		detents = ['medium', 'large'] as readonly SheetDetent[] as readonly D[],
		initialDetent = 'medium' as D,
		showHandle = true,
		draggable = true,
		interactiveDismissDisabled = false,
		closePlacement = 'leading',
		modal = true,
		inset = true,
		labels,
		class: className = ''
	}: SheetProps<D> = $props();

	const uid = $props.id();
	const titleId = `${uid}-title`;

	const closeLeads = $derived(closeButtonLeads(closePlacement));

	// Height detents are a share of the viewport, so they follow its height.
	let viewportHeight = $state(typeof window === 'undefined' ? 0 : window.innerHeight);
	// Sorted smallest first and deduplicated, so the grabber, the slider value
	// and the drag all walk the sizes in order. Each level keeps the detent the
	// consumer passed, which is what onDetentChange reports.
	const levels = $derived(normalizeDetents(detents, viewportHeight));
	const fractions = $derived(levels.map((level) => level.fraction));
	// The selection is the detent itself, not its place in the list: a resize
	// can reorder height detents against fraction ones, and the sheet must stay
	// on the size the user picked. It starts at initialDetent (the smallest when
	// that is not offered), and starts over only when initialDetent's value
	// changes. The key is a string, so a new object with the same value, as an
	// inline or spread literal makes on every update, changes nothing.
	const initialKey = $derived(detentKey(initialDetent));
	let selectedDetent = $derived.by<SheetDetent>(() => {
		void initialKey;
		return untrack(() => openingDetent(levels, initialDetent, viewportHeight));
	});
	// The level with the selected detent's size, or the nearest when that size
	// is no longer offered. Clamped, so an empty list never yields an index past it.
	const currentIndex = $derived(
		clampIndex(levelIndexOf(levels, selectedDetent, viewportHeight), levels.length)
	);
	let sheetEl = $state<HTMLElement | undefined>();
	let rootEl = $state<HTMLElement | undefined>();

	// The grabber is a vertical slider over the detents when there is more than
	// one to move between.
	// A detents list that no longer offers the selected size moves the sheet to
	// the nearest one. Adopt it as the selection and report it, so the
	// consumer's state follows what is on screen.
	$effect(() => {
		const shown = levels[currentIndex]?.detent;
		if (shown === undefined || isDetentOffered(levels, selectedDetent, viewportHeight)) return;
		untrack(() => {
			selectedDetent = shown;
			onDetentChange?.(shown);
		});
	});

	const words = $derived(sheetLabels(labels));
	const grabberActive = $derived(showHandle && draggable && levels.length > 1);
	const currentDetent = $derived(levels[currentIndex]?.detent);
	const fullHeight = $derived(isFullHeightFraction(detentAt(fractions, currentIndex)));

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
		const active = document.activeElement;
		const giveBack = shouldReturnFocus(
			modal,
			!active || active === document.body || (sheetEl?.contains(active) ?? false)
		);
		exit = null;
		mounted = false;
		// The opener sits behind the sheet, so it cannot take focus until the page
		// is no longer inert, nor while the modal dialog blocks it.
		if (rootEl instanceof HTMLDialogElement) closeTopLayerDialog(rootEl);
		releaseInert?.();
		if (giveBack && opener instanceof HTMLElement && opener.isConnected) {
			opener.focus({ preventScroll: true });
		}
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
		const action = sheetKeyAction(e.key, isOpen, {
			modal,
			focusInside: sheetEl?.contains(document.activeElement) ?? false
		});
		if (action === 'close') {
			e.preventDefault();
			close();
		} else if (action === 'trap' && sheetEl) {
			trapTab(e, sheetEl);
		}
	}

	/**
	 * A request to close the modal dialog that did not come through the Escape
	 * handler, such as a back gesture. The dialog stays open for the exit
	 * animation, and the sheet closes as it does on Escape.
	 */
	function handleCancel(e: Event) {
		e.preventDefault();
		close();
	}

	function handleBackdropClick(e: MouseEvent) {
		if (e.target === e.currentTarget) {
			close();
		}
	}

	function handleSnap(index: number) {
		const detent = levels[index]?.detent;
		if (detent === undefined) return;
		selectedDetent = detent;
		onDetentChange?.(detent);
	}

	/** Arrow keys, Page Up and Down, Home and End on the grabber change the detent. */
	function handleGrabberKey(e: KeyboardEvent) {
		const next = grabberKeyTarget(e.key, currentIndex, levels.length);
		if (next === null) return;
		e.preventDefault();
		if (next !== currentIndex) handleSnap(next);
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
	// A modal sheet is shown as a modal dialog in the top layer here, once the
	// opener is recorded, so its dim is the dialog's ::backdrop.
	$effect(() => {
		const sheet = sheetEl;
		if (!sheet) return;
		untrack(() => {
			opener = document.activeElement;
			// Something inside, such as an autofocus field, may already have focus.
			// Showing a modal dialog moves focus itself, so it is given back after.
			const focusedInside = opener instanceof HTMLElement && sheet.contains(opener) ? opener : null;
			if (modal && rootEl instanceof HTMLDialogElement) showModalInTopLayer(rootEl);
			(focusedInside ?? sheet).focus({ preventScroll: true });
		});
	});

	// The page behind a modal dialog is inert for as long as the sheet is on screen.
	// Declared after the focus effect so the opener is recorded before it goes inert.
	$effect(() => {
		if (!sheetEl || !rootEl || !modal) return;
		// From the wrapper, so the backdrop beside the sheet still takes the
		// press that closes it.
		const release = inertSiblings(rootEl);
		releaseInert = release;
		return () => {
			release();
			if (releaseInert === release) releaseInert = null;
		};
	});

	// Only a modal sheet locks the page's scroll: a non-modal one leaves it usable.
	$effect(() => {
		if (present && modal) {
			document.body.style.overflow = 'hidden';
		}
		return () => {
			document.body.style.overflow = '';
		};
	});

	$effect(() => () => exit?.cancel());
</script>

<svelte:window onkeydown={handleKeydown} bind:innerHeight={viewportHeight} />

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

{#snippet panel()}
	<div
		bind:this={sheetEl}
		class="sheet-container {className}"
		style:--sheet-hidden-height={sheetYForFraction(detentAt(fractions, currentIndex))}
		class:open={isOpen}
		data-sheet-state={sheetState}
		role="dialog"
		aria-modal={modal ? 'true' : undefined}
		aria-labelledby={title ? titleId : undefined}
		aria-label={title ? undefined : 'Sheet'}
		tabindex="-1"
		{@attach fromAction(adaptiveTone, () => ({}))}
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
			{#if grabberActive}
				<div
					class="sheet-handle-container"
					role="slider"
					tabindex="0"
					aria-label={words.size}
					aria-orientation="vertical"
					aria-valuemin={1}
					aria-valuemax={levels.length}
					aria-valuenow={currentIndex + 1}
					aria-valuetext={currentDetent === undefined ? undefined : detentLabel(currentDetent, words)}
					onkeydown={handleGrabberKey}
				>
					<div class="sheet-handle"></div>
				</div>
			{:else}
				<div class="sheet-handle-container">
					<div class="sheet-handle"></div>
				</div>
			{/if}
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
{/snippet}

{#if present}
	<!-- The backdrop and the sheet are siblings. An element with a
	     backdrop-filter, or an opacity under 1, is the backdrop root of
	     everything inside it, so a sheet inside the blurred backdrop blurred
	     only the dimmed backdrop and the page showed sharp through it. The
	     wrapper is a fixed layer over the viewport that takes no pointer, so
	     each open sheet, with its backdrop, stacks over the one before. -->
	<!-- A modal sheet's layer is a modal dialog, so its dim and blur are the
	     ::backdrop (see showModalInTopLayer). It only lays out and dims: the
	     sheet inside is the dialog, so this one is a generic box. Chromium
	     keeps a dialog's own role under role="presentation". -->
	<svelte:element
		this={modal ? 'dialog' : 'div'}
		class="sheet-root"
		bind:this={rootEl}
		role={modal ? 'generic' : undefined}
		data-sheet-state={sheetState}
		oncancel={modal ? handleCancel : undefined}
	>
		<div
			class="sheet-backdrop"
			class:open={isOpen}
			data-sheet-state={sheetState}
			data-modal={modal ? 'true' : 'false'}
			onclick={handleBackdropClick}
			role="presentation"
		></div>
		{#if inset}
			<!-- Clips the sheet above the bottom edge and rounds its lower corners.
			     It ignores the pointer, so a press above the sheet still reaches the
			     backdrop. -->
			<div class="sheet-inset-frame" data-full-height={fullHeight ? 'true' : 'false'}>
				{@render panel()}
			</div>
		{:else}
			{@render panel()}
		{/if}
	</svelte:element>
{/if}

<style>
	/* One layer per sheet, over the viewport, at --glass-sheet-z: a second
	   sheet's backdrop covers the first sheet. Fixed, so it takes no place in
	   the layout it is mounted in. Neither position nor z-index makes it a
	   backdrop root, so the sheet inside still blurs the page. It ignores the
	   pointer; the modal backdrop and the sheet take it back. */
	.sheet-root {
		position: fixed;
		inset: 0;
		z-index: var(--glass-sheet-z, 1000);
		pointer-events: none;
		/* Reset the browser's dialog box, for a modal sheet's layer (see
		   showModalInTopLayer). Shown before it is opened as a modal too, so the
		   sheet has its size from the first frame. */
		display: block;
		margin: 0;
		padding: 0;
		border: none;
		width: auto;
		height: auto;
		max-width: none;
		max-height: none;
		overflow: visible;
		background: transparent;
		color: inherit;
	}

	/* A modal sheet's dim and blur. As a modal dialog they are its ::backdrop,
	   which Safari also lays under its toolbar: a blurred dim on an element
	   left a solid bar there instead. They fade with the sheet's slide. */
	.sheet-root::backdrop {
		background: rgba(0, 0, 0, 0.4);
		backdrop-filter: blur(var(--glass-backdrop-blur, 4px));
		-webkit-backdrop-filter: blur(var(--glass-backdrop-blur, 4px));
		transition: opacity var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1));
	}

	.sheet-root[data-sheet-state='closing']::backdrop {
		opacity: 0;
	}

	/* Shown as a modal dialog, the backdrop element only takes the press that
	   closes the sheet. Where the dialog cannot be a modal, it dims as before. */
	.sheet-root:modal > .sheet-backdrop {
		background: transparent;
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
	}

	.sheet-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.4);
		backdrop-filter: blur(var(--glass-backdrop-blur, 4px));
		-webkit-backdrop-filter: blur(var(--glass-backdrop-blur, 4px));
		/* Under the sheet in the sheet's layer. Move the layer with --glass-sheet-z. */
		z-index: 0;
		pointer-events: auto;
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
		/* The layer around it ignores the pointer. */
		pointer-events: auto;
		position: fixed;
		left: 0;
		right: 0;
		top: 0;
		height: 100vh;
		box-sizing: border-box;
		margin: 0 auto;
		background: var(--glass-sheet-bg);
		/* The adaptive tone (see adaptiveTone), as on Glass, or the colour
		   around it, for the content inside. */
		color: var(--glass-fg, currentColor);
		backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		-webkit-backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		border-radius: var(--glass-radius-xl) var(--glass-radius-xl) 0 0;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		transform: translateY(var(--sheet-y));
		transition: transform var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1));
		z-index: 1;
		border-top: 1px solid var(--glass-border);
		/* A drop shadow above, and the rim of Glass inside every edge. */
		box-shadow:
			0 -8px 32px -8px var(--glass-shadow),
			inset 0 0 0 0.5px var(--glass-highlight),
			inset 0 0 10px 0 rgba(255, 255, 255, 0.06);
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

	/* The grabber's keyboard focus ring goes on the pill: the sheet clips its
	   own edges, so a ring around the full width row would be cut off. :where
	   keeps it at zero specificity, so a page's own focus rules win. */
	.sheet-handle-container:focus-visible {
		outline: none;
	}

	:where(.sheet-handle-container:focus-visible .sheet-handle) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* Title centred between the close button and an empty cell of the same
	   width, so the title stays centred whatever its length. The header is also a
	   drag region. */
	.sheet-header {
		padding: 0 var(--spacing-md);
		height: 56px;
		display: grid;
		grid-template-columns: 36px minmax(0, 1fr) 36px;
		align-items: center;
		gap: var(--spacing-sm);
		/* The library does not set --color-text, so fall back to the theme's own
		   text colour: unset, the header took the page's, black by default, onto
		   a dark sheet. The close button glyph uses the same colour. */
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)));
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

	/* The close button is the iOS 26 glass button, as on a toolbar. Sheet is a
	   primitive and cannot import IconButton, so these rules repeat the plain
	   glass IconButton's, with its glass variant values set here rather than
	   inline. A test keeps the two the same. */
	.sheet-close-btn {
		--btn-glass-blur: 10px;
		--btn-glass-saturation: 1.4;
		--btn-glass-opacity: 0.3;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		padding: 0;
		border: none;
		border-radius: 50%;
		position: relative;
		background: transparent;
		/* The theme's text colour when the page sets no --color-text. */
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)));
		isolation: isolate;
		cursor: pointer;
		/* Named properties rather than all, which the sheet never animates. */
		transition:
			background var(--transition-fast),
			opacity var(--transition-fast),
			scale 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
	}

	.sheet-close-btn::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: var(--glass-button-fill, rgba(62, 62, 64, 0.75));
		backdrop-filter: blur(var(--btn-glass-blur)) saturate(var(--btn-glass-saturation));
		-webkit-backdrop-filter: blur(var(--btn-glass-blur)) saturate(var(--btn-glass-saturation));
		pointer-events: none;
	}

	.sheet-close-btn::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		pointer-events: none;
		border: var(--glass-border-width) solid var(--glass-border);
		/* The rim of Glass: a thin line and a soft glow inside every edge. */
		box-shadow:
			inset 0 0 0 0.5px var(--glass-highlight),
			inset 0 0 10px 0 rgba(255, 255, 255, 0.06);
	}

	.sheet-close-btn > :global(*) {
		position: relative;
		z-index: 2;
	}

	.sheet-close-btn:hover::before {
		background: var(--glass-button-fill-hover, var(--glass-button-fill, rgba(50, 50, 52, 0.75)));
	}

	.sheet-close-btn:active::before {
		background: var(--glass-button-fill-active, var(--glass-button-fill, rgba(38, 38, 40, 0.75)));
	}

	/* Pressed, glass grows a little and settles back with a small overshoot, as
	   iOS 26 glass scales and bounces (WWDC25 323). Not under reduced motion. */
	.sheet-close-btn:active {
		scale: 1.04;
	}

	@media (prefers-reduced-motion: reduce) {
		.sheet-close-btn:active {
			scale: none;
		}
	}
	:global(:where([data-reduced-motion='true'])) .sheet-close-btn:active {
		scale: none;
	}

	:global(:where(:root[data-theme='light'])) .sheet-close-btn::before {
		background: var(--glass-button-fill, rgba(255, 255, 255, 0.55));
	}

	:global(:where(:root[data-theme='light'])) .sheet-close-btn:hover::before {
		background: var(--glass-button-fill-hover, var(--glass-button-fill, rgba(255, 255, 255, 0.65)));
	}

	:global(:where(:root[data-theme='light'])) .sheet-close-btn:active::before {
		background: var(--glass-button-fill-active, var(--glass-button-fill, rgba(255, 255, 255, 0.75)));
	}

	@media (prefers-reduced-transparency: reduce) {
		.sheet-close-btn::before {
			content: none;
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
		}
		/* The line alone, as on Glass. */
		.sheet-close-btn::after {
			box-shadow: inset 0 0 0 0.5px var(--glass-highlight);
		}
		.sheet-container {
			box-shadow:
				0 -8px 32px -8px var(--glass-shadow),
				inset 0 0 0 0.5px var(--glass-highlight);
		}
		.sheet-close-btn {
			background: color-mix(
				in srgb,
				white calc(var(--btn-glass-opacity) * 93%),
				rgb(var(--glass-surface-color, 28, 28, 30))
			);
		}
		.sheet-close-btn:hover {
			background: color-mix(
				in srgb,
				white calc(var(--btn-glass-opacity) * 76%),
				rgb(var(--glass-surface-color, 28, 28, 30))
			);
		}
		.sheet-close-btn:active {
			background: color-mix(
				in srgb,
				white calc(var(--btn-glass-opacity) * 60%),
				rgb(var(--glass-surface-color, 28, 28, 30))
			);
		}
	}
	:global(:where([data-reduced-transparency='true'])) .sheet-close-btn::before {
		content: none;
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
	}
	:global(:where([data-reduced-transparency='true'])) .sheet-close-btn::after {
		box-shadow: inset 0 0 0 0.5px var(--glass-highlight);
	}
	:global(:where([data-reduced-transparency='true'])) .sheet-container {
		box-shadow:
			0 -8px 32px -8px var(--glass-shadow),
			inset 0 0 0 0.5px var(--glass-highlight);
	}
	:global(:where([data-reduced-transparency='true'])) .sheet-close-btn {
		background: color-mix(
			in srgb,
			white calc(var(--btn-glass-opacity) * 93%),
			rgb(var(--glass-surface-color, 28, 28, 30))
		);
	}
	:global(:where([data-reduced-transparency='true'])) .sheet-close-btn:hover {
		background: color-mix(
			in srgb,
			white calc(var(--btn-glass-opacity) * 76%),
			rgb(var(--glass-surface-color, 28, 28, 30))
		);
	}
	:global(:where([data-reduced-transparency='true'])) .sheet-close-btn:active {
		background: color-mix(
			in srgb,
			white calc(var(--btn-glass-opacity) * 60%),
			rgb(var(--glass-surface-color, 28, 28, 30))
		);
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
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)));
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

	/* Non-modal: no dimming or blur, and presses beside the sheet reach the page.
	   The sheet itself still takes the pointer, except while it slides out. */
	.sheet-backdrop[data-modal='false'] {
		background: transparent;
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
		pointer-events: none;
	}

	.sheet-inset-frame > .sheet-container:not([data-sheet-state='closing']) {
		pointer-events: auto;
	}

	/* Inset: a frame fixed to the viewport, its sides and bottom pulled in by
	   --glass-sheet-inset, clips the sheet and rounds its lower corners. The
	   sheet slides inside it exactly as it does on its own. At a full height
	   detent the frame grows to the screen edges, in step with the slide. */
	.sheet-inset-frame {
		--_sheet-lift: var(--glass-sheet-inset, 8px);
		position: fixed;
		top: 0;
		bottom: var(--_sheet-lift);
		left: var(--_sheet-lift);
		right: var(--_sheet-lift);
		margin: 0 auto;
		/* clip, not hidden: a hidden box is a scroll container, and WebKit
		   scrolled it to bring the focused sheet into view while it was still
		   below the frame, which left the sheet drawn up to a viewport too high
		   and its content off the top. clip cannot scroll. hidden stays for
		   engines without clip. */
		overflow: hidden;
		overflow: clip;
		border-radius: 0 0 var(--glass-sheet-inset-radius, var(--glass-radius-xl))
			var(--glass-sheet-inset-radius, var(--glass-radius-xl));
		pointer-events: none;
		z-index: 1;
		transition:
			left var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1)),
			right var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1)),
			bottom var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1)),
			border-radius var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1));
	}

	.sheet-inset-frame[data-full-height='true'] {
		--_sheet-lift: 0px;
		border-radius: 0;
	}

	.sheet-inset-frame > .sheet-container {
		position: absolute;
		max-width: none;
		margin: 0;
	}

	/* Full height is more opaque, as on iOS 26: the sheet's own colour with its
	   alpha raised to --glass-sheet-full-height-alpha. Engines without relative
	   colours keep --glass-sheet-bg. */
	.sheet-inset-frame[data-full-height='true'] > .sheet-container {
		background: var(--glass-sheet-bg);
		background: rgb(from var(--glass-sheet-bg) r g b / max(alpha, var(--glass-sheet-full-height-alpha, 0.94)));
	}

	/* The frame ends --_sheet-lift above the screen's bottom, so the content
	   gives up that much more to keep its end reachable. */
	.sheet-inset-frame .sheet-content {
		margin-bottom: calc(var(--sheet-hidden-height, 0px) + var(--_sheet-lift));
	}

	@supports (height: 100dvh) {
		.sheet-inset-frame .sheet-content {
			margin-bottom: calc(var(--sheet-hidden-height, 0px) + var(--_sheet-lift) + 100vh - 100dvh);
		}
	}

	@media (min-width: 769px) {
		.sheet-inset-frame {
			max-width: var(--glass-sheet-max-width, 900px);
		}
	}
</style>
