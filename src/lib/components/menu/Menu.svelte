<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import {
		MENU_ITEM_SELECTOR,
		activationCloses,
		menuItemState,
		menuKeyTarget
	} from '../../actions/menuLogic';
	import { playGrow } from '../../actions/anchorPlacement';
	import { prefersReducedMotion } from '../../actions/reducedMotion';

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
		if (morph && panelEl && triggerEl) playGrow(panelEl, triggerEl, prefersReducedMotion());
		menuItems()[0]?.focus();
	}

	function closeMenu(focusTrigger = false) {
		open = false;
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
		min-width: 220px;
		padding: 0;
		overflow: hidden;
		background: var(--glass-sheet-bg);
		backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		-webkit-backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		border: var(--glass-border-width) solid var(--glass-border);
		border-radius: var(--glass-radius-md);
		box-shadow:
			0 12px 40px -8px var(--glass-shadow),
			0 4px 12px -2px var(--glass-shadow);
		z-index: 200;
		transform-origin: top left;
		animation: glass-menu-pop 0.18s cubic-bezier(0.32, 0.72, 0, 1);
	}

	.glass-menu-panel.align-end {
		left: auto;
		right: 0;
		transform-origin: top right;
	}

	/* The grow from the trigger runs in script, so the keyframes stand down. */
	.glass-menu-panel.morph {
		animation: none;
	}

	/* Hairline divider between consecutive items. */
	.glass-menu-panel :global(.menu-item + .menu-item),
	.glass-menu-panel :global(.menu-item + .menu-submenu),
	.glass-menu-panel :global(.menu-submenu + .menu-item),
	.glass-menu-panel :global(.menu-submenu + .menu-submenu) {
		border-top: var(--glass-border-width) solid var(--glass-divider);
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
