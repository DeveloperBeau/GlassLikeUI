<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { adaptiveTone } from '../../actions/adaptiveTone';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import { FOCUSABLE_SELECTOR, isTabbable, trapTab } from '../../actions/focusTrap';
	import { inertSiblings } from '../../actions/inertSiblings';
	import { closeTopLayerDialog, showInTopLayer, showModalInTopLayer } from '../../actions/topLayer';
	import { needsTopLayer, watchInPlace } from '../../actions/floatingLayer';
	import { prefersReducedMotion } from '../../actions/reducedMotion';
	import {
		placeAnchored,
		playGrow,
		type AnchorAlignment,
		type AnchorPlacement
	} from '../../actions/anchorPlacement';
	import {
		isOutsidePress,
		popoverKeyAction,
		popoverPresentation,
		type PopoverCompactAdaptation
	} from '../../actions/popoverLogic';

	interface Props {
		/** Whether the popover is showing. Bind it to open and close it from outside. */
		isOpen?: boolean;
		/**
		 * The content of a trigger button the popover renders and anchors to. Leave
		 * it out and pass `anchor` to anchor to a control of your own.
		 */
		label?: Snippet | undefined;
		/** The element the popover grows from, when it renders no trigger of its own. */
		anchor?: HTMLElement | undefined;
		/** A heading at the top of the popover, and its accessible name. */
		title?: string | undefined;
		/** Which edges of the popover and its source line up. Logical, so swapped under right to left text. */
		align?: AnchorAlignment;
		/**
		 * What the popover becomes on a compact width (under 600px): a sheet from
		 * the bottom edge (the default, as on iPhone), or the anchored popover.
		 */
		compactAdaptation?: PopoverCompactAdaptation;
		/** Called once each time the popover closes, however it was closed. */
		onClose?: (() => void) | undefined;
		children: Snippet;
		class?: string;
	}

	let {
		isOpen = $bindable(false),
		label,
		anchor,
		title,
		align = 'center',
		compactAdaptation = 'sheet',
		onClose,
		children,
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const triggerId = `${uid}-trigger`;
	const panelId = `${uid}-popover`;
	const titleId = `${uid}-title`;

	let triggerEl = $state<HTMLButtonElement>();
	let panelEl = $state<HTMLDivElement>();
	let layerEl = $state<HTMLElement>();
	let releaseInert: (() => void) | null = null;
	let viewportWidth = $state(typeof window === 'undefined' ? 1024 : window.innerWidth);
	let placement = $state<AnchorPlacement | null>(null);

	const presentation = $derived(popoverPresentation(viewportWidth, compactAdaptation));
	const source = $derived<HTMLElement | undefined>(anchor ?? triggerEl);
	const labelledBy = $derived(title ? titleId : label ? triggerId : undefined);

	function close(returnFocus: boolean) {
		if (!isOpen) return;
		isOpen = false;
		onClose?.();
		// The sheet's source sits behind a modal dialog, so the page is made
		// usable again before it takes focus back.
		if (layerEl instanceof HTMLDialogElement) closeTopLayerDialog(layerEl);
		releaseInert?.();
		if (returnFocus && source?.isConnected) source.focus({ preventScroll: true });
	}

	/**
	 * The browser closed the sheet's dialog itself: a second Escape or back
	 * gesture it no longer lets the page cancel, a form with
	 * `method="dialog"`, or a `command="close"` button. It is off the screen,
	 * so the popover closes too. Its own close comes after it is closed.
	 */
	function handleDialogClose() {
		close(true);
	}

	/** A request to close the sheet that did not come as an Escape keydown, such as a back gesture. */
	function handleCancel(e: Event) {
		e.preventDefault();
		close(true);
	}

	function toggle() {
		if (isOpen) close(false);
		else isOpen = true;
	}

	function position() {
		if (!panelEl || !source || presentation !== 'popover') return;
		const rtl = getComputedStyle(source).direction === 'rtl';
		const next = placeAnchored(
			source.getBoundingClientRect(),
			{ width: panelEl.offsetWidth, height: panelEl.offsetHeight },
			{ width: window.innerWidth, height: window.innerHeight },
			align,
			rtl
		);
		placement = next;
		// Written straight onto the layer as well, so a measure taken right after
		// (the start of the grow) sees the panel where it will be drawn, not where
		// the last render left it.
		if (layerEl) {
			layerEl.style.top = `${next.top}px`;
			layerEl.style.left = `${next.left}px`;
			layerEl.style.visibility = '';
		}
	}

	/**
	 * Handles a key that reached the panel or the source (`focusWithin`), or the
	 * window. Keys bubble from the innermost element, so a menu or a nested
	 * popover inside handles Escape first and marks it handled.
	 */
	function handleKey(e: KeyboardEvent, focusWithin: boolean) {
		const action = popoverKeyAction(e.key, isOpen, presentation, e.defaultPrevented, focusWithin);
		if (action === 'close') {
			e.preventDefault();
			close(true);
		} else if (action === 'trap' && panelEl) {
			trapTab(e, panelEl);
		}
	}

	const handleOwnKeydown = (e: KeyboardEvent) => handleKey(e, true);

	// The modal sheet also hears keys from wherever focus has strayed to.
	function handleWindowKeydown(e: KeyboardEvent) {
		if (presentation === 'sheet') handleKey(e, false);
	}

	function handleDocumentPointerDown(e: PointerEvent) {
		if (!isOpen || presentation !== 'popover') return;
		if (isOutsidePress(e.target as Node | null, panelEl, source)) close(false);
	}

	function handleBackdropClick(e: MouseEvent) {
		if (e.target === e.currentTarget) close(true);
	}

	// Shows the panel: the sheet as a modal dialog, the anchored popover in
	// place or, where something around it would clip it, in the top layer (see
	// needsTopLayer). Then place it, grow it from the source and focus inside.
	$effect(() => {
		const panel = panelEl;
		const layer = layerEl;
		if (!panel || !layer) return;
		if (layer instanceof HTMLDialogElement) showModalInTopLayer(layer);
		else {
			const lifted = needsTopLayer(layer) && showInTopLayer(layer);
			layer.setAttribute('data-layer', lifted ? 'top' : 'page');
		}
		// In place in a glass card, the layer moves to the top layer if something
		// added to the card needs the card's isolation back.
		const stopWatching = layer instanceof HTMLDialogElement ? undefined : watchInPlace(layer);
		position();
		if (presentation === 'popover' && source) playGrow(panel, source, prefersReducedMotion());
		void tick().then(() => {
			if (!panel.isConnected || panel.contains(document.activeElement)) return;
			const first = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).find(
				isTabbable
			);
			// With nothing to focus inside, the sheet's dialog takes focus itself.
			(first ?? (layer instanceof HTMLDialogElement ? layer : panel)).focus({ preventScroll: true });
		});
		return stopWatching;
	});

	// A source of your own hears Escape too, while the popover is open.
	$effect(() => {
		if (!isOpen || !anchor) return;
		const target = anchor;
		target.addEventListener('keydown', handleOwnKeydown);
		return () => target.removeEventListener('keydown', handleOwnKeydown);
	});

	// The sheet is modal: the page behind it is inert while it shows.
	$effect(() => {
		if (!layerEl || presentation !== 'sheet') return;
		const release = inertSiblings(layerEl);
		releaseInert = release;
		return () => {
			release();
			if (releaseInert === release) releaseInert = null;
		};
	});

	// An anchored popover follows its source as the page scrolls or resizes.
	$effect(() => {
		if (!panelEl || presentation !== 'popover') return;
		let frame = 0;
		const schedule = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(position);
		};
		window.addEventListener('resize', schedule);
		window.addEventListener('scroll', schedule, true);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('resize', schedule);
			window.removeEventListener('scroll', schedule, true);
		};
	});
</script>

<svelte:window bind:innerWidth={viewportWidth} onkeydown={handleWindowKeydown} />
<svelte:document onpointerdown={handleDocumentPointerDown} />

{#snippet body()}
	{#if title}
		<h2 class="glass-popover-title" id={titleId}>{title}</h2>
	{/if}
	<div class="glass-popover-content">
		{@render children()}
	</div>
{/snippet}

{#if label}
	<button
		bind:this={triggerEl}
		{@attach fitFocusRing}
		type="button"
		id={triggerId}
		class="glass-popover-trigger"
		aria-haspopup="dialog"
		aria-expanded={isOpen}
		aria-controls={isOpen ? panelId : undefined}
		onclick={toggle}
		onkeydown={handleOwnKeydown}
	>
		{@render label()}
	</button>
{/if}

{#if isOpen}
	{#if presentation === 'sheet'}
		<!-- The dialog, shown as a modal dialog so the dim is its ::backdrop (see
		     showModalInTopLayer). It covers the viewport and takes a tap outside
		     the panel. The panel inside draws the glass. -->
		<dialog
			bind:this={layerEl}
			id={panelId}
			class="glass-popover-layer"
			aria-modal="true"
			aria-labelledby={labelledBy}
			aria-label={labelledBy ? undefined : 'Popover'}
			tabindex="-1"
			onclick={handleBackdropClick}
			oncancel={handleCancel}
			onclose={handleDialogClose}
			onkeydown={handleOwnKeydown}
		>
			<div
				bind:this={panelEl}
				class="glass-popover-panel glass-popover-sheet {className}"
				data-presentation="sheet"
				{@attach fromAction(adaptiveTone, () => ({}))}
			>
				{@render body()}
			</div>
		</dialog>
	{:else}
		<div
			bind:this={layerEl}
			class="glass-popover-anchor-layer"
			style:top={placement ? `${placement.top}px` : undefined}
			style:left={placement ? `${placement.left}px` : undefined}
			style:visibility={placement ? undefined : 'hidden'}
		>
			<div
				bind:this={panelEl}
				id={panelId}
				class="glass-popover-panel {className}"
				role="dialog"
				aria-labelledby={labelledBy}
				aria-label={labelledBy ? undefined : 'Popover'}
				tabindex="-1"
				data-presentation="popover"
				data-side={placement?.side}
				onkeydown={handleOwnKeydown}
				{@attach fromAction(adaptiveTone, () => ({}))}
			>
				{@render body()}
			</div>
		</div>
	{/if}
{/if}

<style>
	.glass-popover-trigger {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin: 0;
		padding: 0;
		background: none;
		border: none;
		font: inherit;
		color: inherit;
		cursor: pointer;
	}

	/* Shared focus ring. :where keeps it at zero specificity, so a page's own
	   focus rules win. */
	:where(.glass-popover-trigger:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	:where(.glass-popover-trigger:global([data-focus-ring='inset']):focus-visible) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	.glass-popover-trigger:global([data-focus-ring='inset']):where(:focus-visible) {
		outline-offset: calc(-1 * var(--glass-focus-ring-width, 2px));
	}

	/* The anchored layer may be shown in the top layer with the popover
	   attribute, and the sheet's layer is a modal dialog. These reset the
	   browser's popover and dialog boxes, so the layer is only a position. */
	.glass-popover-anchor-layer,
	.glass-popover-layer {
		margin: 0;
		padding: 0;
		border: none;
		background: none;
		color: inherit;
		overflow: visible;
	}

	.glass-popover-anchor-layer {
		position: fixed;
		inset: auto;
		top: 0;
		left: 0;
		width: max-content;
		height: auto;
		/* In place, over the page's own fixed bars and banners. The top layer
		   ignores it. */
		z-index: var(--glass-floating-z, 100000);
	}

	.glass-popover-layer {
		position: fixed;
		inset: 0;
		/* Shown before it is opened as a modal too, so the panel has its size
		   from the first frame. */
		display: block;
		width: auto;
		height: auto;
		max-width: none;
		max-height: none;
		/* The dim, where the dialog cannot be shown as a modal. */
		background: rgba(0, 0, 0, 0.3);
		z-index: 1000;
		animation: glass-popover-fade var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1));
	}

	/* Shown as a modal, the dim is the ::backdrop, which Safari also lays under
	   its toolbar. A dim on the dialog box left a solid bar there instead. */
	.glass-popover-layer:modal {
		background: transparent;
	}

	/* It takes focus only when nothing inside can, as the dialog itself. */
	.glass-popover-layer:focus {
		outline: none;
	}

	.glass-popover-layer::backdrop {
		background: rgba(0, 0, 0, 0.3);
		animation: glass-popover-fade var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1));
	}

	.glass-popover-panel {
		box-sizing: border-box;
		min-width: 200px;
		max-width: min(360px, calc(100vw - 16px));
		max-height: calc(100vh - 16px);
		overflow: auto;
		padding: 16px;
		/* The adaptive tone (see adaptiveTone), or the theme colour. */
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default, #f5f5f7)));
		background: var(--glass-sheet-bg);
		backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		-webkit-backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		border: var(--glass-border-width) solid var(--glass-border);
		border-radius: var(--glass-radius-lg);
		box-shadow:
			0 12px 40px -8px var(--glass-shadow),
			0 4px 12px -2px var(--glass-shadow);
	}

	/* On a compact width the popover is a sheet inset from the screen edges, as
	   on iPhone, rising from the bottom. */
	.glass-popover-sheet {
		position: absolute;
		left: 8px;
		right: 8px;
		bottom: 8px;
		max-width: none;
		max-height: 85vh;
		padding: 20px;
		border-radius: var(--glass-radius-2xl);
		animation: glass-popover-rise var(--transition-spring, 0.4s cubic-bezier(0.32, 0.72, 0, 1));
	}

	.glass-popover-title {
		margin: 0 0 8px;
		font-size: 1.0625rem;
		font-weight: 600;
		text-align: center;
	}

	@keyframes glass-popover-fade {
		from {
			opacity: 0;
		}
	}

	@keyframes glass-popover-rise {
		from {
			transform: translateY(100%);
		}
	}
</style>
