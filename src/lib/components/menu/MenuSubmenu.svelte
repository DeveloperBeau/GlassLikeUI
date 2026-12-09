<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import { getIconPath } from '../../icons';
	import { MENU_ITEM_SELECTOR, submenuKeyAction } from '../../actions/menuLogic';

	interface Props {
		/** The title of the item that opens the submenu, and the submenu's name. */
		label: string;
		children: Snippet;
		icon?: string;
		class?: string;
	}

	let { label, children, icon, class: className = '' }: Props = $props();

	const uid = $props.id();
	const triggerId = `${uid}-trigger`;
	const panelId = `${uid}-menu`;

	let open = $state(false);
	let triggerEl = $state<HTMLButtonElement>();
	let panelEl = $state<HTMLDivElement>();

	// Security Note: iconPath is always from the hardcoded ICONS map, never user input.
	const iconPath = $derived(icon ? getIconPath(icon) : '');

	function isRtl(): boolean {
		return triggerEl ? getComputedStyle(triggerEl).direction === 'rtl' : false;
	}

	async function expand() {
		open = true;
		await tick();
		panelEl?.querySelector<HTMLElement>(MENU_ITEM_SELECTOR)?.focus();
	}

	function collapse() {
		open = false;
		triggerEl?.focus();
	}

	function handleTriggerKeydown(e: KeyboardEvent) {
		if (submenuKeyAction(e.key, isRtl()) !== 'open') return;
		e.preventDefault();
		e.stopPropagation();
		expand();
	}

	function handlePanelKeydown(e: KeyboardEvent) {
		if (submenuKeyAction(e.key, isRtl()) !== 'close') return;
		// Only this submenu closes: the menu around it stays open.
		e.preventDefault();
		e.stopPropagation();
		collapse();
	}

	function toggle() {
		if (open) collapse();
		else expand();
	}
</script>

<div class="menu-submenu {className}" class:open role="none">
	<button
		bind:this={triggerEl}
		type="button"
		role="menuitem"
		id={triggerId}
		tabindex="-1"
		class="menu-item menu-submenu-trigger"
		aria-haspopup="menu"
		aria-expanded={open}
		aria-controls={open ? panelId : undefined}
		onclick={toggle}
		onkeydown={handleTriggerKeydown}
	>
		{#if icon}
			<svg
				class="menu-item-icon"
				xmlns="http://www.w3.org/2000/svg"
				width="18"
				height="18"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
				focusable="false"
			>
				{@html iconPath}
			</svg>
		{/if}
		<span class="menu-item-label">{label}</span>
		<svg
			class="menu-submenu-chevron"
			xmlns="http://www.w3.org/2000/svg"
			width="14"
			height="14"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2.5"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			{@html getIconPath('chevron.right')}
		</svg>
	</button>
	{#if open}
		<!-- iOS opens a submenu in place, under its item, so the nested menu is
		     shown inline rather than to the side. -->
		<div
			bind:this={panelEl}
			id={panelId}
			role="menu"
			tabindex="-1"
			aria-labelledby={triggerId}
			class="menu-submenu-panel"
			onkeydown={handlePanelKeydown}
		>
			{@render children()}
		</div>
	{/if}
</div>

<style>
	.menu-submenu-trigger {
		display: flex;
		align-items: center;
		gap: 10px;
		box-sizing: border-box;
		width: 100%;
		/* The same row as MenuItem. */
		min-height: 44px;
		padding: 10px 16px;
		background: none;
		border: none;
		border-radius: calc(var(--glass-radius-xl) - 8px);
		font: inherit;
		font-size: 17px;
		text-align: start;
		color: var(--glass-fg, var(--color-text));
		cursor: pointer;
	}

	.menu-submenu-trigger:hover,
	.menu-submenu-trigger:focus-visible {
		background: var(--glass-tone-hover-subtle, var(--glass-hover-subtle));
	}

	/* Pressed, it shrinks a little, as on iOS, and not at all under reduced
	   motion, where --glass-motion-enabled is 0. scale changes no layout. The
	   ::after keeps the hit area where it was, so a press near the edge
	   still lands on the control when it lets go. */
	.menu-submenu-trigger:active {
		scale: calc(1 - 0.03 * var(--glass-motion-enabled));
		background: var(--glass-tone-press-subtle, var(--glass-active-subtle));
	}

	/* An empty layer over the control, the same size at rest. While held it
	   reaches 2% past each edge, more than the 1.5% the shrink takes in, so
	   the hit area stays where it was. It is always there, so a press does
	   not add or move a layer under the pointer. */
	.menu-submenu-trigger {
		position: relative;
	}

	.menu-submenu-trigger::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.menu-submenu-trigger:active::after {
		inset: -2%;
	}

	:where(.menu-submenu-trigger:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		box-shadow: inset 0 0 0 calc(2 * var(--glass-focus-ring-width, 2px)) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	.menu-submenu-trigger:where(:focus-visible) {
		outline-offset: calc(-1 * var(--glass-focus-ring-width, 2px));
	}

	.menu-submenu-trigger .menu-item-label {
		flex: 1;
		min-width: 0;
	}

	.menu-submenu-chevron {
		flex-shrink: 0;
		transition: transform var(--transition-fast);
	}

	.open .menu-submenu-chevron {
		transform: rotate(90deg);
	}

	:global([dir='rtl']) .menu-submenu-chevron {
		transform: scaleX(-1);
	}

	:global([dir='rtl']) .open .menu-submenu-chevron {
		transform: rotate(90deg);
	}

	/* The open submenu is set in by a faint fill under its items, with no lines. */
	/* A submenu is a menu, so the library would start its text afresh, as
	   for a menu floating over the page. It sits inside its panel, so it
	   takes the panel's tone instead. */
	.menu-submenu-panel {
		--glass-fg: inherit;
		--glass-fg-secondary: inherit;
		--glass-fg-accent: inherit;
		--glass-fg-danger: inherit;
		/* And its rows shade on hover and press as the panel's do. */
		--glass-tone-hover-bg: inherit;
		--glass-tone-hover-subtle: inherit;
		--glass-tone-press-bg: inherit;
		--glass-tone-press-subtle: inherit;
		background: var(--glass-hover-subtle);
		border-radius: calc(var(--glass-radius-xl) - 8px);
	}

	.menu-submenu-panel :global(.menu-item) {
		padding-inline-start: 28px;
	}
</style>
