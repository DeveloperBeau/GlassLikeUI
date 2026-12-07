<script lang="ts">
	import type { Snippet } from 'svelte';
	import { flushSync, onMount, untrack } from 'svelte';
	import { Glass } from '../glass';
	import { HStack } from '../layout';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import {
		collapsedTabId,
		needsTabDock,
		rovingTabIndex,
		tabGroups,
		tabKeyTarget
	} from '../../actions/tabViewLogic';
	import { type TabBarMinimizeBehavior } from '../../actions/tabBarMinimize';
	import { ScrollRunTracker, isIgnoredScrollSource } from '../../actions/scrollRunTracker';
	import { badgeDisplay, badgeSpokenText, type BadgeValue } from '../../constants/badge';
	import { getIconPath } from '../../icons';
	import { captureHeights, playHeightTransition } from '../../actions/heightTransition';
	import { prefersReducedMotion } from '../../actions/reducedMotion';

	interface Tab {
		id: string;
		label: string;
		icon?: Snippet;
		/** A badge on the tab: a count, a short text, or `true` for a dot. Below 1, empty or false shows none. */
		badge?: BadgeValue;
		/** The words read for the badge, such as "3 unread". Defaults to the badge text, or "New" for a dot. */
		badgeLabel?: string;
		/** `'search'` sets the tab apart at the trailing end of the bar, in its own circle. */
		role?: 'search';
	}

	/** Where the bottom accessory sits: above the bar, or inline with a minimised bar. */
	type AccessoryPlacement = 'expanded' | 'inline';

	interface Props {
		tabs: Tab[];
		activeTab?: string;
		children?: Snippet<[string]>;
		position?: 'top' | 'bottom';
		inline?: boolean;
		onchange?: (id: string) => void;
		/** Accessible name for the tab list, read before the tabs. */
		label?: string;
		/**
		 * Content in its own glass capsule above the bar, such as a now playing
		 * control. It moves inline between the collapsed tab and the search tab
		 * when the bar minimises, and gets the placement to adapt its layout.
		 */
		bottomAccessory?: Snippet<[{ placement: AccessoryPlacement }]>;
		/**
		 * When the bar minimises to the selected tab as the page or the tab
		 * content scrolls. Defaults to `'never'`.
		 */
		minimizeBehavior?: TabBarMinimizeBehavior;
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
		bottomAccessory,
		minimizeBehavior = 'never',
		class: className = ''
	}: Props = $props();

	const uid = $props.id();
	const panelId = `${uid}-panel`;
	const tabId = (id: string) => `${uid}-tab-${id}`;
	const tabLabelId = (id: string) => `${uid}-tab-${id}-label`;

	const groups = $derived(tabGroups(tabs));
	// Search tabs come last in the keyboard order, as they sit last on screen.
	const ordered = $derived([...groups.main, ...groups.search]);
	const dock = $derived(
		needsTabDock(groups.search.length > 0, bottomAccessory !== undefined, minimizeBehavior !== 'never')
	);

	// The one tab in the Tab order: the selected one, else the first.
	const focusIndex = $derived(rovingTabIndex(ordered.map((t) => t.id), activeTab));

	let minimized = $state(false);
	const collapsedId = $derived(collapsedTabId(groups.main.map((t) => t.id), activeTab));

	function selectTab(tabId: string) {
		activeTab = tabId;
		onchange?.(tabId);
	}

	function handleTabClick(id: string) {
		// Tapping the collapsed tab of a minimised bar expands it, as on iOS.
		expand();
		selectTab(id);
	}

	/** Arrow keys, Home and End move focus along the tabs and select as they go. */
	function handleKeydown(event: KeyboardEvent) {
		const current = ordered.findIndex((t) => buttonEls[t.id] === event.target);
		if (current < 0) return;
		const rtl = getComputedStyle(event.currentTarget as Element).direction === 'rtl';
		const next = tabKeyTarget(event.key, current, ordered.length, rtl);
		if (next === null) return;
		event.preventDefault();
		const tab = ordered[next];
		if (!tab) return;
		// A minimised bar hides the other tabs. Expand it first and apply the
		// change now, so the tab is shown before it takes focus.
		if (minimized) {
			expand();
			flushSync();
		}
		buttonEls[tab.id]?.focus();
		if (tab.id !== activeTab) selectTab(tab.id);
	}

	// Scroll runs per source (the page, the tab content or any other scroll
	// container), so one source's position is never measured against another's.
	const runs = new ScrollRunTracker();

	/**
	 * The scroll position of a scroll event's target. An element reports its
	 * own. Anything else is the page (the window or the document), which is
	 * tracked as the window.
	 */
	function scrollTopOf(target: EventTarget | null): { source: EventTarget; y: number } | null {
		if (target instanceof Element) {
			return isIgnoredScrollSource(target) ? null : { source: target, y: target.scrollTop };
		}
		return { source: window, y: window.scrollY };
	}

	function trackScroll(source: EventTarget, y: number) {
		minimized = runs.step(minimizeBehavior, minimized, source, y);
	}

	/** Expands a minimised bar; the next scroll has to run the whole threshold again to minimise it. */
	function expand() {
		if (!minimized) return;
		minimized = false;
		runs.restart();
	}

	let contentEl = $state<HTMLDivElement | undefined>();

	$effect(() => {
		if (minimizeBehavior === 'never') {
			minimized = false;
			return;
		}
		if (typeof window === 'undefined') return;
		const content = contentEl;
		runs.clear();
		runs.start(window, window.scrollY);
		if (content) runs.start(content, content.scrollTop);
		// Scroll events do not bubble, but they do pass the window in the capture
		// phase, so one listener hears the page, the tab content and any scroll
		// container the app uses. A container first seen mid scroll starts its
		// run where that event finds it. Text areas and anything in a dialog or
		// popover over the page are ignored (see isIgnoredScrollSource).
		const onScroll = (event: Event) => {
			const at = scrollTopOf(event.target);
			if (at) trackScroll(at.source, at.y);
		};
		window.addEventListener('scroll', onScroll, { capture: true, passive: true });
		return () => window.removeEventListener('scroll', onScroll, { capture: true });
	});

	let wrapperEl = $state<HTMLDivElement | undefined>();
	let buttonEls: Record<string, HTMLButtonElement | undefined> = $state({});
	let indicatorLeft = $state(0);
	let indicatorWidth = $state(0);
	let indicatorReady = $state(false);
	// The widths of the collapsed tab and the search circle, which set the
	// inline accessory's margins on a minimised bar.
	let leadEl = $state<HTMLDivElement | undefined>();
	let trailEl = $state<HTMLDivElement | undefined>();
	let leadWidth = $state(0);
	let trailWidth = $state(0);
	// The height of the fixed capsule or dock, so the content can end clear of
	// it. An inline bar pads nothing.
	let barHeight = $state(0);
	let dockEl = $state<HTMLDivElement | undefined>();

	/** The fixed capsule or dock, or null for an inline bar. */
	function fixedBar(): HTMLElement | null {
		if (inline) return null;
		if (dock) return dockEl ?? null;
		return wrapperEl?.closest<HTMLElement>('.tab-bar-container') ?? null;
	}

	function measure() {
		leadWidth = leadEl?.offsetWidth ?? 0;
		trailWidth = trailEl?.offsetWidth ?? 0;
		// A minimised dock keeps the padding of the expanded one: shrinking it
		// would shorten the page under a scroll that is minimising the bar.
		if (!(dock && minimized)) barHeight = fixedBar()?.offsetHeight ?? 0;
		const wrapper = wrapperEl;
		const btn = buttonEls[activeTab];
		// A selected search tab sits in its own circle: the pill stays hidden.
		if (!wrapper || !btn || !wrapper.contains(btn)) {
			indicatorReady = false;
			return;
		}
		indicatorLeft = btn.offsetLeft;
		indicatorWidth = btn.offsetWidth;
		indicatorReady = true;
	}

	$effect(() => {
		// Re-measure whenever the active tab changes or the bar minimises; RAF
		// lets the DOM settle first.
		void activeTab;
		void minimized;
		if (typeof requestAnimationFrame === 'undefined') return;
		const id = requestAnimationFrame(measure);
		return () => cancelAnimationFrame(id);
	});

	// A minimised bar drops the label row, so the tabs that stay shown get
	// shorter (and taller again on expanding). The height is read before the
	// change and played to the new one with the minimise transition.
	let heightsBefore = new Map<HTMLElement, number>();

	$effect.pre(() => {
		void minimized;
		untrack(() => {
			heightsBefore = captureHeights(
				Object.values(buttonEls).filter((el): el is HTMLButtonElement => el !== undefined)
			);
		});
	});

	$effect(() => {
		void minimized;
		untrack(() => playHeightTransition(heightsBefore, prefersReducedMotion()));
	});

	onMount(() => {
		measure();
		if (typeof ResizeObserver === 'undefined' || !wrapperEl) return;
		const ro = new ResizeObserver(() => measure());
		ro.observe(wrapperEl);
		if (leadEl) ro.observe(leadEl);
		if (trailEl) ro.observe(trailEl);
		return () => ro.disconnect();
	});

	// The fixed capsule or dock itself, border box included: page CSS that pads
	// or borders it, or an accessory that grows, changes its height without
	// resizing the wrapper. Observed again when the bar turns into the dock.
	$effect(() => {
		const bar = fixedBar();
		if (!bar || typeof ResizeObserver === 'undefined') return;
		const ro = new ResizeObserver(() => measure());
		ro.observe(bar, { box: 'border-box' });
		return () => ro.disconnect();
	});
</script>

{#snippet tabButton(tab: Tab, i: number)}
	{@const badge = badgeDisplay(tab.badge)}
	{@const search = tab.role === 'search'}
	<button
		type="button"
		class="tab-item"
		class:active={activeTab === tab.id}
		class:search
		class:collapsed-away={minimized && !search && tab.id !== collapsedId}
		id={tabId(tab.id)}
		role="tab"
		aria-selected={activeTab === tab.id}
		aria-controls={children ? panelId : undefined}
		tabindex={i === focusIndex ? 0 : -1}
		onclick={() => handleTabClick(tab.id)}
		bind:this={buttonEls[tab.id]}
		{@attach fitFocusRing}
	>
		{#if tab.icon}
			<span class="tab-icon">{@render tab.icon()}</span>
		{:else if search}
			<span class="tab-icon">
				<svg
					xmlns="http://www.w3.org/2000/svg"
					width="1em"
					height="1em"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.25"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
					focusable="false"
				>
					{@html getIconPath('magnifyingglass')}
				</svg>
			</span>
		{/if}
		<span class="tab-label" id={tabLabelId(tab.id)}>{tab.label}</span>
		{#if badge.kind !== 'hidden'}
			<span
				class="tab-badge"
				class:dot={badge.kind === 'dot'}
				data-badge-form={badge.kind === 'dot' ? 'dot' : 'count'}
				aria-hidden="true">{badge.kind === 'text' ? badge.text : ''}</span
			>
			<span class="tab-sr">, {badgeSpokenText(badge, tab.badgeLabel)}</span>
		{/if}
	</button>
{/snippet}

{#snippet mainBar(isTablist: boolean)}
	<!-- The indicator is aria-hidden and the stack a plain div, so the tabs are
	     the list's only accessible children. The list itself takes no focus:
	     the roving tabindex puts one tab in the Tab order instead. -->
	<!-- svelte-ignore a11y_interactive_supports_focus -->
	<div
		class="tab-bar-wrapper"
		bind:this={wrapperEl}
		role={isTablist ? 'tablist' : undefined}
		aria-label={isTablist ? label : undefined}
		aria-orientation={isTablist ? 'horizontal' : undefined}
		onkeydown={isTablist ? handleKeydown : undefined}
	>
		<span
			class="tab-indicator"
			class:ready={indicatorReady}
			style="transform: translateX({indicatorLeft}px); width: {indicatorWidth}px;"
			aria-hidden="true"
		></span>
		<HStack spacing="xs" justify="center" class="tab-bar">
			{#each groups.main as tab, i (tab.id)}
				{@render tabButton(tab, i)}
			{/each}
		</HStack>
	</div>
{/snippet}

<div
	class="tab-view {className}"
	class:position-bottom={position === 'bottom' && !inline}
	class:position-top={position === 'top' && !inline}
	class:fixed-bar={!dock && !inline}
	class:fixed-dock={dock && !inline}
	class:has-accessory={dock && bottomAccessory !== undefined}
	class:inline
	style:--_tab-bar-height={barHeight ? `${barHeight}px` : undefined}
	data-minimized={minimizeBehavior === 'never' ? undefined : String(minimized)}
>
	{#if children}
		<div
			class="tab-content"
			id={panelId}
			role="tabpanel"
			aria-labelledby={tabs.some((t) => t.id === activeTab) ? tabLabelId(activeTab) : undefined}
			tabindex="0"
			bind:this={contentEl}
		>
			{@render children(activeTab)}
		</div>
	{/if}

	{#if !dock}
		<Glass
			variant="regular"
			intensity="prominent"
			cornerRadius="full"
			padding="xs"
			class={inline ? 'tab-bar-container-inline' : 'tab-bar-container'}
		>
			{@render mainBar(true)}
		</Glass>
	{:else}
		<div
			class="tab-dock"
			bind:this={dockEl}
			class:dock-inline={inline}
			class:minimized
			class:has-search={groups.search.length > 0}
			style:--tab-dock-lead="{leadWidth}px"
			style:--tab-dock-trail="{trailWidth}px"
		>
			{#if bottomAccessory}
				<Glass
					variant="regular"
					intensity="prominent"
					cornerRadius="full"
					padding="xs"
					class="tab-accessory"
				>
					<div class="tab-accessory-content">
						{@render bottomAccessory({ placement: minimized ? 'inline' : 'expanded' })}
					</div>
				</Glass>
			{/if}
			<!-- One tab list holds both glass groups, so the arrow keys and the
			     roving tabindex run across the search tab too. Focus anywhere in it
			     expands a minimised bar, so every tab is reachable. -->
			<!-- svelte-ignore a11y_interactive_supports_focus -->
			<div
				class="tab-dock-row"
				role="tablist"
				aria-label={label}
				aria-orientation="horizontal"
				onkeydown={handleKeydown}
				onfocusin={expand}
			>
				{#if groups.main.length > 0}
					<div class="tab-dock-main" bind:this={leadEl}>
						<Glass
							variant="regular"
							intensity="prominent"
							cornerRadius="full"
							padding="xs"
							class={inline ? 'tab-bar-container-inline tab-bar-docked' : 'tab-bar-container tab-bar-docked'}
						>
							{@render mainBar(false)}
						</Glass>
					</div>
				{/if}
				{#if groups.search.length > 0}
					<div class="tab-dock-search" bind:this={trailEl}>
						<Glass
							variant="regular"
							intensity="prominent"
							cornerRadius="full"
							padding="xs"
							class="tab-search-container"
						>
							<div class="tab-search-group">
								{#each groups.search as tab, j (tab.id)}
									{@render tabButton(tab, groups.main.length + j)}
								{/each}
							</div>
						</Glass>
					</div>
				{/if}
			</div>
		</div>
	{/if}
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
		bottom: calc(var(--spacing-md) + env(safe-area-inset-bottom, 0px));
		left: 50%;
		transform: translateX(-50%);
		z-index: 50;
	}

	.tab-view.position-top > :global(.tab-bar-container) {
		top: calc(var(--spacing-md) + env(safe-area-inset-top, 0px));
		bottom: auto;
	}

	/* The fixed bar floats over the page, so the content ends clear of it and
	   its last line can scroll into view. Until the bar is measured (before
	   hydration, or with no script) the fallback is the default bar's height,
	   an icon over a label. */
	.tab-view.fixed-bar.position-bottom > .tab-content {
		padding-bottom: calc(var(--_tab-bar-height, 4.8125rem) + var(--spacing-md) + env(safe-area-inset-bottom, 0px));
	}

	.tab-view.fixed-bar.position-top > .tab-content {
		padding-top: calc(var(--_tab-bar-height, 4.8125rem) + var(--spacing-md) + env(safe-area-inset-top, 0px));
	}

	/* The dock floats at the bottom whatever the position, so the content ends
	   clear of it the same way. Its measured height includes the accessory
	   above the bar. */
	.tab-view.fixed-dock > .tab-content {
		padding-bottom: calc(var(--_tab-bar-height, 4.8125rem) + var(--spacing-md) + env(safe-area-inset-bottom, 0px));
	}

	/* Until it is measured, a dock with an accessory is the default bar, the
	   gap and a one line accessory capsule above it: 143px at a 16px root. */
	.tab-view.fixed-dock.has-accessory > .tab-content {
		padding-bottom: calc(var(--_tab-bar-height, 8.9375rem) + var(--spacing-md) + env(safe-area-inset-bottom, 0px));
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
		/* On a toned bar with no accent left, a pill that leans away from the label (see adaptiveTone). */
		background: var(--glass-tone-active-bg, var(--glass-active-bg));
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
		/* Centred: a tab whose label is hidden (a search tab, or any tab of a
		   minimised bar) keeps its icon in the middle when it is taller than
		   its content, as while its height animates. */
		justify-content: center;
		gap: 4px;
		padding: 10px 20px;
		background: transparent;
		border: none;
		border-radius: var(--glass-radius-full);
		/* The bar's adaptive tone (see adaptiveTone), or the theme colour. */
		color: var(--glass-fg-secondary, var(--color-text-secondary));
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
		color: var(--glass-fg, var(--color-text));
	}

	/* On a toned bar, the accent that still holds 4.5:1 over the backdrop
	   (see adaptiveTone). */
	.tab-item.active {
		color: var(--glass-fg-accent, var(--_accent-text));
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
	/* The dock: the layout for a search tab, a bottom accessory or a bar that
	   minimises. Without any of them the single capsule above is used, so the
	   default bar looks exactly as before. */
	.tab-dock {
		position: fixed;
		bottom: calc(var(--spacing-md) + env(safe-area-inset-bottom, 0px));
		left: 50%;
		transform: translateX(-50%);
		z-index: 50;
		display: grid;
		gap: var(--spacing-xs, 8px);
		width: max-content;
		max-width: calc(100vw - 2 * var(--spacing-md, 16px));
	}

	.tab-dock.dock-inline {
		position: static;
		transform: none;
	}

	.tab-dock-row {
		display: flex;
		align-items: stretch;
		gap: var(--spacing-xs, 8px);
	}

	.tab-dock-main,
	.tab-dock-search {
		display: flex;
		min-width: 0;
	}

	/* Inside the dock the capsule flows in the row; the dock itself is placed. */
	.tab-dock-row :global(.tab-bar-docked) {
		position: relative;
		left: auto;
		bottom: auto;
		transform: none;
		display: block;
	}

	.tab-search-group {
		display: flex;
		align-items: stretch;
		height: 100%;
	}

	.tab-accessory-content {
		display: flex;
		align-items: center;
		box-sizing: border-box;
		/* Fills the capsule, so the content stays centred when the capsule is
		   stretched to the height of a minimised bar. */
		height: 100%;
		min-height: 2.75rem;
		padding: 0 var(--spacing-sm, 12px);
	}

	/* Minimised: the accessory moves inline, between the collapsed tab and the
	   search tab. Both share one grid cell and the row lets clicks through its
	   gap, so the accessory is laid out without leaving the tab list. */
	.tab-dock.minimized {
		grid-template-areas: 'dock';
	}

	.tab-dock.minimized > :global(*) {
		grid-area: dock;
	}

	.tab-dock.minimized .tab-dock-row {
		justify-content: space-between;
		pointer-events: none;
	}

	.tab-dock.minimized .tab-dock-row > * {
		pointer-events: auto;
	}

	.tab-dock.minimized :global(.tab-accessory) {
		margin-inline-start: calc(var(--tab-dock-lead) + var(--spacing-xs, 8px));
	}

	.tab-dock.minimized.has-search :global(.tab-accessory) {
		margin-inline-end: calc(var(--tab-dock-trail) + var(--spacing-xs, 8px));
	}

	/* Hidden from sight only, not with display: none, so the arrow keys can
	   still focus it (which expands the bar) and its name stays in the
	   accessibility tree. */
	.tab-item.collapsed-away {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
		opacity: 0;
	}

	/* A minimised bar and a search tab show the icon alone. The label is
	   hidden from sight and out of the layout, so the bar shrinks to the
	   icons, and it stays in the accessible name. */
	.tab-dock.minimized .tab-item:has(.tab-icon) .tab-label,
	.tab-item.search .tab-label {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
		opacity: 0;
	}

	.tab-dock.minimized .tab-item:has(.tab-icon),
	.tab-item.search {
		padding-inline: 16px;
	}

	/* Compact: with no label row a tab is its icon and 12px above and below,
	   44px tall, the same as the inline accessory. */
	.tab-dock.minimized .tab-item:has(.tab-icon),
	.tab-dock.minimized .tab-item.search {
		padding-block: 12px;
	}

	.tab-item.search.active {
		background: var(--glass-tone-active-bg, var(--glass-active-bg));
	}

	/* The tab badge: the notification red of iOS, white text at 4.7:1 on the
	   default danger colour, over the top trailing corner of the icon. */
	.tab-badge {
		position: absolute;
		top: 4px;
		inset-inline-start: calc(50% + 4px);
		box-sizing: border-box;
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--glass-radius-full);
		background: var(--glass-badge-notification-bg, var(--color-danger));
		color: var(--glass-badge-notification-text, #ffffff);
		font-size: 0.6875rem;
		font-weight: 600;
		line-height: 1;
		font-variant-numeric: tabular-nums;
		pointer-events: none;
	}

	.tab-badge.dot {
		min-width: 10px;
		width: 10px;
		height: 10px;
		padding: 0;
		top: 8px;
	}

	.tab-sr {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip: rect(0 0 0 0);
		clip-path: inset(50%);
		white-space: nowrap;
		border: 0;
	}

	.tab-label {
		transition:
			transform var(--transition-spring),
			opacity var(--transition-fast),
			max-width var(--transition-spring);
	}
</style>
