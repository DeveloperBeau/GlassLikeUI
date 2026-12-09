<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { adaptiveTone } from '../../actions/adaptiveTone';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import {
		MENU_ITEM_SELECTOR,
		activationCloses,
		menuItemState,
		menuKeyTarget
	} from '../../actions/menuLogic';
	import {
		followAnchor,
		placeScrollingPanel,
		playGrow,
		type ScrollingPlacement
	} from '../../actions/anchorPlacement';
	import { prefersReducedMotion } from '../../actions/reducedMotion';
	import { showInTopLayer } from '../../actions/topLayer';
	import { needsTopLayer, watchInPlace } from '../../actions/floatingLayer';

	interface Props {
		label: Snippet;
		children: Snippet;
		align?: 'start' | 'end';
		/**
		 * Grows the panel out of the trigger, as menus do on iOS 26, instead of
		 * the default scale and fade. Under reduced motion it only fades.
		 */
		morph?: boolean;
		class?: string;
	}

	let {
		label,
		children,
		align = 'start',
		morph = false,
		class: className = ''
	}: Props = $props();

	const panelId = $props.id();

	let open = $state(false);
	let triggerEl = $state<HTMLButtonElement>();
	let panelEl = $state<HTMLDivElement>();
	/**
	 * Where the panel is drawn while it floats, fixed by its trigger. Null while
	 * it does not: before it opens, and where it would have to go in the top
	 * layer in a browser without popover support, where it stays absolutely
	 * positioned under its trigger.
	 */
	let placement = $state<ScrollingPlacement | null>(null);

	/**
	 * Places the floating panel by its trigger, below when it fits, else above.
	 * Taller than the room on that side, it is capped to the room and scrolls
	 * inside, as an iOS menu does, rather than covering the trigger.
	 * Once placed it keeps its side, so an opening submenu grows it in place
	 * rather than flipping it over the trigger. When the trigger scrolls out of
	 * view the panel goes with it, as it did when it scrolled with the page.
	 */
	function position() {
		if (!panelEl || !triggerEl || !placement) return;
		const anchor = triggerEl.getBoundingClientRect();
		const size = { width: panelEl.offsetWidth, height: panelEl.offsetHeight };
		const next = placeScrollingPanel(
			anchor,
			size,
			{ width: window.innerWidth, height: window.innerHeight },
			// align is physical, as it always was: start is the left edge.
			align,
			false,
			placement.side
		);
		// Scrolled out of view, the trigger takes the panel with it, at the
		// height it had, rather than shrinking it to the room left off screen.
		const followed = followAnchor(next, anchor, size.height, window.innerHeight);
		applyPlacement(followed === next ? next : { ...followed, maxHeight: placement.maxHeight });
	}

	// Written straight onto the panel as well, so a measure taken right after
	// (the start of the grow) sees the panel where it will be drawn.
	function applyPlacement(next: ScrollingPlacement) {
		placement = next;
		if (!panelEl) return;
		panelEl.style.top = `${next.top}px`;
		panelEl.style.maxHeight = `${next.maxHeight}px`;
		panelEl.style.left = `${next.left}px`;
		panelEl.style.transformOrigin = `${next.originX}px ${next.originY}px`;
		panelEl.dataset.side = next.side;
	}

	/**
	 * Floats the panel, fixed by its trigger. Where something around the
	 * menu would clip it, cover it or move it, such as a transformed card,
	 * it goes in the browser's top layer instead (see needsTopLayer).
	 * Otherwise it stays in place, so Safari keeps drawing the page under its
	 * toolbar. Returns whether it floats.
	 */
	function float(panel: HTMLElement, trigger: HTMLElement): boolean {
		const lifted = needsTopLayer(panel);
		if (lifted && !showInTopLayer(panel)) return false;
		panel.dataset.floating = 'true';
		panel.setAttribute('data-layer', lifted ? 'top' : 'page');
		applyPlacement(
			placeScrollingPanel(
				trigger.getBoundingClientRect(),
				{ width: panel.offsetWidth, height: panel.offsetHeight },
				{ width: window.innerWidth, height: window.innerHeight },
				align
			)
		);
		return true;
	}

	/**
	 * The items of the menu that holds `from`: the panel itself, or an open
	 * submenu. Items of a nested submenu belong to it, not to this list.
	 */
	function menuItems(from: Element | null = null): HTMLElement[] {
		if (!panelEl) return [];
		const owner = from?.closest('[role="menu"]') ?? panelEl;
		const menu = panelEl.contains(owner) ? owner : panelEl;
		return Array.from(menu.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)).filter(
			(item) => item.parentElement?.closest('[role="menu"]') === menu
		);
	}

	async function openMenu() {
		open = true;
		await tick();
		const floated = panelEl && triggerEl ? float(panelEl, triggerEl) : false;
		if (morph && panelEl && triggerEl) playGrow(panelEl, triggerEl, prefersReducedMotion());
		// A floating panel is already placed on screen. The fallback panel sits in
		// the page, so focus scrolls its first item into view, as before.
		menuItems()[0]?.focus({ preventScroll: floated });
	}

	function closeMenu(focusTrigger = false) {
		open = false;
		placement = null;
		if (focusTrigger) triggerEl?.focus();
	}

	function toggle() {
		if (open) closeMenu();
		else openMenu();
	}

	function handlePanelKeydown(e: KeyboardEvent) {
		if (e.defaultPrevented) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			closeMenu(true);
			return;
		}
		const active = document.activeElement;
		const items = menuItems(active);
		const next = menuKeyTarget(e.key, items.indexOf(active as HTMLElement), items.length);
		if (next === null) return;
		e.preventDefault();
		items[next]?.focus();
	}

	function handlePanelClick(e: MouseEvent) {
		const item = (e.target as HTMLElement).closest(MENU_ITEM_SELECTOR);
		if (item && activationCloses(menuItemState(item))) {
			closeMenu();
		}
	}

	// Whether the panel floats in the top layer. The follow effect below keys on
	// this, not on placement: position() writes a new placement on every run, and
	// keying on it would tear the listeners down and set them up again each frame.
	const floating = $derived(placement !== null);

	// A floating panel follows its trigger as the page scrolls or resizes, and
	// stays on screen as a submenu opens inside it.
	$effect(() => {
		const panel = panelEl;
		if (!panel || !floating) return;
		let frame = 0;
		const schedule = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(position);
		};
		window.addEventListener('resize', schedule);
		window.addEventListener('scroll', schedule, true);
		const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
		resize?.observe(panel);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('resize', schedule);
			window.removeEventListener('scroll', schedule, true);
			resize?.disconnect();
		};
	});

	// Floating in place in a glass card, the panel moves to the top layer if
	// something added to the card needs the card's isolation back.
	$effect(() => {
		const panel = panelEl;
		if (!panel || !floating) return;
		return watchInPlace(panel);
	});

	function handleDocumentPointerDown(e: PointerEvent) {
		if (!open) return;
		const target = e.target as Node;
		if (triggerEl?.contains(target) || panelEl?.contains(target)) return;
		closeMenu();
	}
</script>

<svelte:document onpointerdown={handleDocumentPointerDown} />

<div class="glass-menu">
	<button
		bind:this={triggerEl}
		{@attach fitFocusRing}
		type="button"
		class="glass-menu-trigger {className}"
		aria-haspopup="menu"
		aria-expanded={open}
		aria-controls={panelId}
		onclick={toggle}
	>
		{@render label()}
	</button>

	{#if open}
		<div
			bind:this={panelEl}
			id={panelId}
			role="menu"
			tabindex="-1"
			class="glass-menu-panel"
			class:align-end={align === 'end'}
			class:morph
			onkeydown={handlePanelKeydown}
			onclick={handlePanelClick}
			{@attach fromAction(adaptiveTone, () => ({}))}
		>
			{@render children()}
		</div>
	{/if}
</div>

<style>
	.glass-menu {
		position: relative;
		display: inline-flex;
	}

	.glass-menu-trigger {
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
	:where(.glass-menu-trigger:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* The same ring moved inside, for a part flush in a container that would clip
	   it (see focusRingFit). The trigger has no padding, so it goes no
	   deeper than its edge. */
	:where(.glass-menu-trigger:global([data-focus-ring='inset']):focus-visible) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the container cuts it off. Only the offset outranks it. */
	.glass-menu-trigger:global([data-focus-ring='inset']):where(:focus-visible) {
		outline-offset: calc(-1 * var(--glass-focus-ring-width, 2px));
	}

	.glass-menu-panel {
		position: absolute;
		top: calc(100% + 8px);
		left: 0;
		box-sizing: border-box;
		/* iOS 26 menus are wider and rounder, and their rows sit 8px in from the
		   edge, so a row's rounding is concentric with the panel's. */
		min-width: 250px;
		padding: 8px;
		overflow: hidden;
		/* The veil the adaptive tone lays over the glass where the labels would
		   not hold 4.5:1 on it (see adaptiveTone). */
		background: linear-gradient(var(--_glass-tone-veil, transparent), var(--_glass-tone-veil, transparent)), var(--glass-sheet-bg);
		backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		-webkit-backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		border: var(--glass-border-width) solid var(--glass-border);
		border-radius: var(--glass-radius-xl);
		box-shadow:
			0 12px 40px -8px var(--glass-shadow),
			0 4px 12px -2px var(--glass-shadow);
		z-index: 200;
		transform-origin: top left;
		animation: glass-menu-pop 0.18s cubic-bezier(0.32, 0.72, 0, 1);
	}

	/* The rows follow the tone of the backdrop (see adaptiveTone). The labels
	   sit on the glass, or on a pressed row inside an open submenu: the worst
	   tint under them is named for each tone, so the labels, the destructive
	   one included, hold 4.5:1 there too. The danger strength is the theme's
	   live one where the tone is the theme's, else the other theme's token. */
	.glass-menu-panel {
		--_glass-tone-label-fill-light: rgba(0, 0, 0, 0.06);
		--_glass-tone-label-fill-dark: rgba(255, 255, 255, 0.1);
		--_glass-tone-danger-strength-light: var(--glass-danger-text-strength, 25%);
		--_glass-tone-danger-strength-dark: var(--glass-danger-text-strength, 25%);
		/* The destructive item sits on the glass, not on a light capsule as the
		   Alert's does. Where its red would not hold there, as over a mid grey,
		   the tone veils the glass until it does (see dangerVeil). */
		--_glass-tone-keep-red: 1;
	}

	:global(:root:not([data-theme='light'])) .glass-menu-panel {
		--_glass-tone-danger-strength-light: var(--glass-theme-light-danger-text-strength);
	}

	:global(:root[data-theme='light']) .glass-menu-panel {
		--_glass-tone-danger-strength-dark: var(--glass-theme-dark-danger-text-strength);
	}

	.glass-menu-panel.align-end {
		left: auto;
		right: 0;
		transform-origin: top right;
	}

	/* Floating, in place at its z-index or in the top layer (see
	   floatingLayer.ts), the panel is placed by script against the viewport,
	   by its trigger. These also reset the browser's popover box. The rules
	   above stay the fallback where it would need the top layer and there is
	   no popover support. */
	.glass-menu-panel:global([data-floating='true']) {
		position: fixed;
		inset: auto;
		/* In place, over the page's own fixed bars and banners. The top layer
		   ignores it. */
		z-index: var(--glass-floating-z, 100000);
		margin: 0;
		color: inherit;
		max-height: calc(100vh - 16px);
		max-height: calc(100dvh - 16px);
		overflow-y: auto;
	}

	/* The grow from the trigger runs in script, so the keyframes stand down. */
	.glass-menu-panel.morph {
		animation: none;
	}

	@keyframes glass-menu-pop {
		from {
			opacity: 0;
			transform: scale(0.92);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.glass-menu-panel {
			animation: glass-menu-fade 0.01s linear;
		}
	}

	:global([data-reduced-motion='true']) .glass-menu-panel {
		animation: glass-menu-fade 0.01s linear;
	}

	@keyframes glass-menu-fade {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
</style>
