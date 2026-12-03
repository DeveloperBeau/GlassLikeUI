<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { Glass } from '../glass';
	import { HStack } from '../layout';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import { rovingTabIndex, tabKeyTarget } from '../../actions/tabViewLogic';

	interface Tab {
		id: string;
		label: string;
		icon?: Snippet;
	}

	interface Props {
		tabs: Tab[];
		activeTab?: string;
		children?: Snippet<[string]>;
		position?: 'top' | 'bottom';
		inline?: boolean;
		onchange?: (id: string) => void;
		/** Accessible name for the tab list, read before the tabs. */
		label?: string;
		class?: string;
	}

	let {
		tabs,
		activeTab = $bindable(tabs[0]?.id || ''),
		children,
		position = 'bottom',
		inline = false,
		onchange,
		label,
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const panelId = `${uid}-panel`;
	const tabId = (id: string) => `${uid}-tab-${id}`;

	// The one tab in the Tab order: the selected one, else the first.
	const focusIndex = $derived(rovingTabIndex(tabs.map((t) => t.id), activeTab));

	function selectTab(tabId: string) {
		activeTab = tabId;
		onchange?.(tabId);
	}

	/** Arrow keys, Home and End move focus along the tabs and select as they go. */
	function handleKeydown(event: KeyboardEvent) {
		const current = tabs.findIndex((t) => buttonEls[t.id] === event.target);
		if (current < 0) return;
		const rtl = getComputedStyle(event.currentTarget as Element).direction === 'rtl';
		const next = tabKeyTarget(event.key, current, tabs.length, rtl);
		if (next === null) return;
		event.preventDefault();
		const tab = tabs[next];
		if (!tab) return;
		buttonEls[tab.id]?.focus();
		if (tab.id !== activeTab) selectTab(tab.id);
	}

	let wrapperEl = $state<HTMLDivElement | undefined>();
	let buttonEls: Record<string, HTMLButtonElement | undefined> = $state({});
	let indicatorLeft = $state(0);
	let indicatorWidth = $state(0);
	let indicatorReady = $state(false);

	function measure() {
		const wrapper = wrapperEl;
		const btn = buttonEls[activeTab];
		if (!wrapper || !btn) {
			indicatorReady = false;
			return;
		}
		indicatorLeft = btn.offsetLeft;
		indicatorWidth = btn.offsetWidth;
		indicatorReady = true;
	}

	$effect(() => {
		// Re-measure whenever the active tab changes; RAF lets the DOM settle first.
		void activeTab;
		if (typeof requestAnimationFrame === 'undefined') return;
		const id = requestAnimationFrame(measure);
		return () => cancelAnimationFrame(id);
	});

	onMount(() => {
		measure();
		if (typeof ResizeObserver === 'undefined' || !wrapperEl) return;
		const ro = new ResizeObserver(() => measure());
		ro.observe(wrapperEl);
		return () => ro.disconnect();
	});
</script>

<div
	class="tab-view {className}"
	class:position-bottom={position === 'bottom' && !inline}
	class:inline
>
	{#if children}
		<div
			class="tab-content"
			id={panelId}
			role="tabpanel"
			aria-labelledby={tabs.some((t) => t.id === activeTab) ? tabId(activeTab) : undefined}
			tabindex="0"
		>
			{@render children(activeTab)}
		</div>
	{/if}

	<Glass
		variant="regular"
		intensity="prominent"
		cornerRadius="full"
		padding="xs"
		class={inline ? 'tab-bar-container-inline' : 'tab-bar-container'}
	>
		<!-- The indicator is aria-hidden and the stack a plain div, so the tabs are
		     the list's only accessible children. The list itself takes no focus:
		     the roving tabindex puts one tab in the Tab order instead. -->
		<!-- svelte-ignore a11y_interactive_supports_focus -->
		<div
			class="tab-bar-wrapper"
			bind:this={wrapperEl}
			role="tablist"
			aria-label={label}
			aria-orientation="horizontal"
			onkeydown={handleKeydown}
		>
			<span
				class="tab-indicator"
				class:ready={indicatorReady}
				style="transform: translateX({indicatorLeft}px); width: {indicatorWidth}px;"
				aria-hidden="true"
			></span>
			<HStack spacing="xs" justify="center" class="tab-bar">
				{#each tabs as tab, i (tab.id)}
					<button
						type="button"
						class="tab-item"
						class:active={activeTab === tab.id}
						id={tabId(tab.id)}
						role="tab"
						aria-selected={activeTab === tab.id}
						aria-controls={children ? panelId : undefined}
						tabindex={i === focusIndex ? 0 : -1}
						onclick={() => selectTab(tab.id)}
						bind:this={buttonEls[tab.id]}
						{@attach fitFocusRing}
					>
						{#if tab.icon}
							<span class="tab-icon">{@render tab.icon()}</span>
						{/if}
						<span class="tab-label">{tab.label}</span>
					</button>
				{/each}
			</HStack>
		</div>
	</Glass>
</div>

<style>
	.tab-view {
		display: flex;
		flex-direction: column;
		min-height: 100%;
	}

	.tab-view.position-bottom {
		flex-direction: column-reverse;
	}

	.tab-content {
		flex: 1;
		overflow: auto;
	}

	:global(.tab-bar-container) {
		position: fixed;
		bottom: var(--spacing-md);
		left: 50%;
		transform: translateX(-50%);
		z-index: 50;
	}

	:global(.tab-bar-container-inline) {
		display: block;
	}

	.tab-view.inline {
		display: block;
		min-height: 0;
	}

	.tab-bar-wrapper {
		position: relative;
		display: block;
	}

	:global(.tab-bar) {
		min-width: 0;
		position: relative;
		z-index: 1;
	}

	.tab-indicator {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		width: 0;
		border-radius: var(--glass-radius-full);
		background: var(--glass-active-bg);
		pointer-events: none;
		opacity: 0;
		z-index: 0;
		transition:
			transform var(--transition-spring),
			width var(--transition-spring),
			opacity var(--transition-fast);
	}

	.tab-indicator.ready {
		opacity: 1;
	}

	.tab-item {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		padding: 10px 20px;
		background: transparent;
		border: none;
		border-radius: var(--glass-radius-full);
		color: var(--color-text-secondary);
		font-size: 0.75rem;
		font-weight: 500;
		cursor: pointer;
		transition: color var(--transition-fast);
		--_accent-text: var(--color-accent-text, color-mix(in srgb, var(--color-accent) var(--glass-accent-text-strength, 33%), var(--glass-text-toward, white)));
	}

	/* Shared focus ring. :where keeps it at zero specificity, so a page's own
	   focus rules win. */
	:where(.tab-item:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* The same ring moved inside, for a part flush in a container that would clip
	   it (see focusRingFit). The label colour stands out on the part's own fill. */
	:where(.tab-item:global([data-focus-ring='inset']):focus-visible) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the container cuts it off. Only the offset outranks it. */
	.tab-item:global([data-focus-ring='inset']):where(:focus-visible) {
		outline-offset: calc(-2 * var(--glass-focus-ring-width, 2px));
	}

	/* The panel's focus ring, for the panel's own Tab stop. Drawn inside its
	   edge: the panel scrolls, and an outline outside it would be clipped by
	   the page around it. The same two tones as the shared ring, the halo inside
	   the outline. :where keeps it at zero specificity, so a page's own focus
	   rules win. */
	:where(.tab-content:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: calc(-1 * var(--glass-focus-ring-width, 2px));
		box-shadow: inset 0 0 0 calc(2 * var(--glass-focus-ring-width, 2px)) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	.tab-item:not(.active):hover {
		color: var(--color-text);
	}

	.tab-item.active {
		color: var(--_accent-text);
	}

	.tab-icon,
	.tab-label {
		display: inline-block;
		transform-origin: center;
		transform: scale(1);
		transition: transform var(--transition-spring);
		will-change: transform;
	}

	.tab-item.active .tab-icon {
		transform: scale(1.18);
	}

	.tab-item.active .tab-label {
		transform: scale(1.06);
	}

	.tab-icon {
		font-size: 1.25rem;
		line-height: 1;
	}

	.tab-label {
		white-space: nowrap;
	}
</style>
