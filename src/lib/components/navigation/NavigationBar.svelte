<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { HStack } from '../layout';
	import { adaptiveTone } from '../../actions/adaptiveTone';
	import { watchScrollUnder } from '../../actions/scrollUnder';

	interface Props {
		title?: string;
		leading?: Snippet;
		trailing?: Snippet;
		largeTitle?: boolean;
		/**
		 * Kept for compatibility. The bar is now transparent at rest by default
		 * and shows the scroll edge effect once content scrolls under it, so
		 * this changes nothing but the `transparent` class.
		 */
		transparent?: boolean;
		/** Shows the scroll edge effect even at the top, for content that scrolls in its own container. */
		scrolled?: boolean;
		class?: string;
	}

	let {
		title = '',
		leading,
		trailing,
		largeTitle = false,
		transparent = false,
		scrolled = $bindable(false),
		class: className = ''
	}: Props = $props();

	let sentinelEl = $state<HTMLElement | undefined>();
	let collapsed = $state(false);
	let scrolledUnder = $state(false);
	const showsEdge = $derived(scrolled || scrolledUnder || collapsed);

	// The bar is fixed to the viewport, so content is under it whenever the
	// window has scrolled. A page that scrolls an inner container passes
	// `scrolled` instead.
	$effect(() => {
		if (typeof window === 'undefined') return;
		return watchScrollUnder(window, (under) => {
			scrolledUnder = under;
		});
	});

	$effect(() => {
		if (!largeTitle || !sentinelEl || typeof IntersectionObserver === 'undefined') return;

		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					collapsed = !entry.isIntersecting;
				}
			},
			{ threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
		);
		observer.observe(sentinelEl);
		return () => observer.disconnect();
	});
</script>

{#if largeTitle}
	<div class="nav-large {className}" class:is-collapsed={collapsed}>
		<header class="navigation-bar large" class:transparent class:scrolled={showsEdge} {@attach fromAction(adaptiveTone, () => ({}))}>
			<nav class="nav-content">
				<HStack spacing="sm" alignment="center" justify="between">
					<div class="nav-leading">
						{#if leading}
							{@render leading()}
						{/if}
					</div>

					{#if title}
						<h1 class="nav-title-compact">{title}</h1>
					{/if}

					<div class="nav-trailing">
						{#if trailing}
							{@render trailing()}
						{/if}
					</div>
				</HStack>
			</nav>
		</header>

		<div class="nav-large-title-block">
			<h1 class="nav-large-title">{title}</h1>
			<div bind:this={sentinelEl} class="nav-title-sentinel" aria-hidden="true"></div>
		</div>
	</div>
{:else}
	<header class="navigation-bar {className}" class:transparent class:scrolled={showsEdge} {@attach fromAction(adaptiveTone, () => ({}))}>
		<nav class="nav-content">
			<HStack spacing="sm" alignment="center" justify="between">
				<div class="nav-leading">
					{#if leading}
						{@render leading()}
					{/if}
				</div>

				{#if title}
					<h1 class="nav-title-compact">{title}</h1>
				{/if}

				<div class="nav-trailing">
					{#if trailing}
						{@render trailing()}
					{/if}
				</div>
			</HStack>
		</nav>
	</header>
{/if}

<style>
	/* iOS 26 draws no bar background and no divider. The bar floats over the
	   content, and only the glass buttons in it have a surface. */
	.navigation-bar {
		/* The solid bar more contrast asks for. */
		--_nav-solid: rgba(0, 0, 0, 0.98);
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		z-index: 100;
		height: 56px;
		display: flex;
		align-items: center;
		font-family: var(--font-system);
	}

	/* The scroll edge effect: a blur and a tint behind the bar that fade out
	   below it, shown only while content scrolls under the bar, so the title
	   stays readable over busy content without a hard edge. The header is a
	   stacking context (fixed, with a z-index), so -1 keeps the layer above the
	   page and below the bar's own content. */
	.navigation-bar::before {
		content: '';
		position: absolute;
		inset: 0 0 calc(-1 * var(--glass-nav-edge-fade, 24px)) 0;
		z-index: -1;
		pointer-events: none;
		background: var(--glass-nav-bg);
		backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		-webkit-backdrop-filter: blur(var(--glass-blur-nav)) saturate(var(--glass-saturation));
		mask-image: linear-gradient(to bottom, #000 calc(100% - var(--glass-nav-edge-fade, 24px)), transparent);
		-webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - var(--glass-nav-edge-fade, 24px)), transparent);
		opacity: 0;
		transition: opacity var(--transition);
	}

	.navigation-bar.scrolled::before {
		opacity: 1;
	}

	:global(:where(:root[data-theme='light'])) .navigation-bar {
		--_nav-solid: rgba(255, 255, 255, 0.98);
	}

	/* Reduced transparency: a solid bar, cut off at its edge. --glass-nav-bg is
	   near opaque then. */
	@media (prefers-reduced-transparency: reduce) {
		.navigation-bar::before {
			inset: 0;
			mask-image: none;
			-webkit-mask-image: none;
		}
	}
	:global(:where([data-reduced-transparency='true'])) .navigation-bar::before {
		inset: 0;
		mask-image: none;
		-webkit-mask-image: none;
	}

	/* More contrast: a near opaque bar with no blur and a strong divider, so
	   its edge is plain to see. */
	@media (prefers-contrast: more) {
		.navigation-bar::before {
			inset: 0;
			background: var(--_nav-solid);
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
			mask-image: none;
			-webkit-mask-image: none;
			border-bottom: 1px solid #8e8e93;
		}
	}
	:global(:where([data-contrast='more'])) .navigation-bar::before {
		inset: 0;
		background: var(--_nav-solid);
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
		mask-image: none;
		-webkit-mask-image: none;
		border-bottom: 1px solid #8e8e93;
	}

	@media (forced-colors: active) {
		.navigation-bar::before {
			inset: 0;
			background: Canvas;
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
			mask-image: none;
			-webkit-mask-image: none;
			border-bottom: 1px solid CanvasText;
		}
	}

	.nav-content {
		width: 100%;
		max-width: var(--max-width);
		margin: 0 auto;
		padding: 0 var(--spacing-md);
	}

	.nav-leading,
	.nav-trailing {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		min-width: 80px;
	}

	.nav-trailing {
		justify-content: flex-end;
	}

	.nav-title-compact {
		font-size: 17px;
		font-weight: 600;
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default)));
		text-align: center;
		flex: 1;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		margin: 0;
		transition: opacity var(--transition);
	}

	.nav-large {
		position: relative;
	}

	.navigation-bar.large .nav-title-compact {
		opacity: 0;
	}

	.nav-large.is-collapsed .navigation-bar.large .nav-title-compact {
		opacity: 1;
	}

	.nav-large-title-block {
		padding: calc(56px + var(--spacing-sm)) var(--spacing-md) var(--spacing-md);
	}

	.nav-large-title {
		font-size: clamp(1.75rem, 5vw, 2.25rem);
		font-weight: 700;
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default)));
		letter-spacing: -0.02em;
		margin: 0;
		font-family: var(--font-system);
		transition: opacity var(--transition);
	}

	.nav-large.is-collapsed .nav-large-title {
		opacity: 0;
	}

	.nav-title-sentinel {
		height: 1px;
		width: 100%;
	}
</style>
