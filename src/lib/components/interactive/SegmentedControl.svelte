<script lang="ts">
	import { onMount, tick } from 'svelte';
	import type { Segment } from './Segment';
	import { fitFocusRing } from '../../actions/focusRingFit';
	import { isInRightToLeft } from '../../actions/rovingIndex';
	import { isSegmentSelectable, segmentAtPoint, segmentKeyTarget, segmentTabStop } from '../../actions/segmentedLogic';
	import { isPressPointer } from '../../actions/toggleKnobLogic';

	interface Props {
		/** The choices, in order. */
		segments: Segment[];
		/** Two-way bound value of the chosen segment. */
		value?: string;
		/** The accessible name of the group. */
		label: string;
		/** Whether every segment is disabled. */
		disabled?: boolean;
		/** Called with the new value when the user picks a different segment. */
		onchange?: ((value: string) => void) | undefined;
		class?: string;
	}

	let {
		segments,
		value = $bindable(),
		label,
		disabled = false,
		onchange,
		class: className = ''
	}: Props = $props();

	let groupEl = $state<HTMLDivElement | undefined>();
	let buttonEls: (HTMLButtonElement | undefined)[] = $state([]);
	let thumbLeft = $state(0);
	let thumbWidth = $state(0);
	let thumbReady = $state(false);
	// The thumb only slides once its first position has been painted. Otherwise
	// it would slide in from the start edge on every load.
	let thumbAnimates = $state(false);

	// The held thumb, while the selected segment is held: the pointer holding
	// it, the segment it started on and the segment it is over. The thumb
	// follows it and turns into a lens; the selection moves on release.
	let drag = $state<{ pointerId: number; from: number; over: number } | null>(null);
	const dragIndex = $derived(drag?.over ?? null);
	// The click that ends a drag lands on the segment the drag started on,
	// which holds the pointer capture. It must not undo the drop. It comes in
	// the same task as the pointerup, so the flag only lasts until the next.
	let swallowClick = false;

	const tabStop = $derived(segmentTabStop(segments, value, disabled));
	const selectedIndex = $derived(segments.findIndex((s) => s.value === value));
	const thumbIndex = $derived(dragIndex ?? selectedIndex);

	function handleClick(index: number) {
		if (swallowClick) {
			swallowClick = false;
			return;
		}
		select(index);
	}

	function select(index: number) {
		const segment = segments[index];
		if (!segment || !isSegmentSelectable(segment, disabled)) return;
		if (segment.value === value) return;
		value = segment.value;
		onchange?.(segment.value);
	}

	async function handleKeydown(event: KeyboardEvent) {
		const focused = buttonEls.indexOf(event.target as HTMLButtonElement);
		if (focused === -1 || !groupEl) return;
		const target = segmentKeyTarget(event.key, segments, focused, disabled, isInRightToLeft(groupEl));
		if (target === null) return;
		event.preventDefault();
		select(target);
		await tick();
		buttonEls[target]?.focus();
	}

	function handlePointerDown(event: PointerEvent, index: number) {
		// A press from the pointer already dragging means its release was missed:
		// start over.
		if (drag !== null && isPressPointer(drag.pointerId, event)) drag = null;
		// One pointer drives the thumb. A second finger is ignored until it lets go.
		if (drag !== null || event.button !== 0 || index !== selectedIndex) return;
		if (!isSegmentSelectable(segments[index], disabled)) return;
		drag = { pointerId: event.pointerId, from: index, over: index };
		// Capture keeps the move and the release coming here even outside the
		// window; losing it ends the drag (see handleLostCapture).
		const button = event.currentTarget as HTMLElement;
		button.setPointerCapture?.(event.pointerId);
	}

	function handlePointerMove(event: PointerEvent) {
		if (drag === null || !isPressPointer(drag.pointerId, event)) return;
		// A mouse moving with no button down let go where no release reached the
		// page, such as outside the window: end the drag, changing nothing.
		if (event.pointerType === 'mouse' && event.buttons === 0) {
			drag = null;
			return;
		}
		const spans = buttonEls.map((el) => {
			const rect = el?.getBoundingClientRect();
			return { left: rect?.left ?? 0, right: rect?.right ?? 0 };
		});
		drag.over = segmentAtPoint(event.clientX, spans, segments, disabled) ?? drag.over;
	}

	function handlePointerUp(event: PointerEvent) {
		if (drag === null || !isPressPointer(drag.pointerId, event)) return;
		const { from, over } = drag;
		drag = null;
		if (over === from) return;
		swallowClick = true;
		setTimeout(() => (swallowClick = false), 0);
		select(over);
	}

	function handlePointerCancel(event: PointerEvent) {
		if (drag === null || !isPressPointer(drag.pointerId, event)) return;
		drag = null;
	}

	function measure() {
		const button = buttonEls[thumbIndex];
		if (!button) {
			thumbReady = false;
			return;
		}
		thumbLeft = button.offsetLeft;
		thumbWidth = button.offsetWidth;
		thumbReady = true;
		if (!thumbAnimates && typeof requestAnimationFrame !== 'undefined') {
			requestAnimationFrame(() => (thumbAnimates = true));
		}
	}

	$effect(() => {
		// Re-measure whenever the selection or a drag moves; RAF lets the DOM
		// settle first.
		void thumbIndex;
		void segments.length;
		if (typeof requestAnimationFrame === 'undefined') return;
		const id = requestAnimationFrame(measure);
		return () => cancelAnimationFrame(id);
	});

	onMount(() => {
		// The pointer can come up anywhere on the page once a drag is under way.
		window.addEventListener('pointermove', handlePointerMove);
		window.addEventListener('pointerup', handlePointerUp);
		window.addEventListener('pointercancel', handlePointerCancel);
		const unlisten = () => {
			window.removeEventListener('pointermove', handlePointerMove);
			window.removeEventListener('pointerup', handlePointerUp);
			window.removeEventListener('pointercancel', handlePointerCancel);
		};
		measure();
		if (typeof ResizeObserver === 'undefined' || !groupEl) return unlisten;
		const ro = new ResizeObserver(() => measure());
		ro.observe(groupEl);
		return () => {
			unlisten();
			ro.disconnect();
		};
	});
</script>

<div
	class="segmented {className}"
	class:is-disabled={disabled}
	role="radiogroup"
	aria-label={label}
	aria-disabled={disabled ? 'true' : undefined}
	tabindex="-1"
	bind:this={groupEl}
	onkeydown={handleKeydown}
>
	<span
		class="segmented-thumb"
		class:ready={thumbReady}
		class:animates={thumbAnimates}
		class:is-lens={dragIndex !== null}
		style="transform: translateX({thumbLeft}px); width: {thumbWidth}px;"
		aria-hidden="true"
	></span>
	{#each segments as segment, index}
		{@const checked = index === selectedIndex}
		<button
			type="button"
			role="radio"
			class="segmented-item"
			class:is-selected={checked}
			aria-checked={checked}
			aria-label={segment.hidesLabel ? segment.label : undefined}
			disabled={disabled || segment.disabled === true}
			tabindex={index === tabStop ? 0 : -1}
			onclick={() => handleClick(index)}
			onpointerdown={(event) => handlePointerDown(event, index)}
			onlostpointercapture={handlePointerCancel}
			bind:this={buttonEls[index]}
			{@attach fitFocusRing}
		>
			{#if segment.icon}
				<span class="segmented-icon" aria-hidden="true">{@render segment.icon()}</span>
			{/if}
			{#if !segment.hidesLabel}
				<span class="segmented-label">{segment.label}</span>
			{/if}
		</button>
	{/each}
</div>

<style>
	.segmented {
		--_track: var(--glass-segmented-track, rgba(118, 118, 128, 0.24));
		--_thumb: var(--glass-segmented-thumb, #636366);
		position: relative;
		/* Keeps the segments' z-index inside the control. Its backdrop-filter
		   does too, but reduced transparency turns that off, and in a Glass
		   card with floatInPlace the segments would then stack against the
		   page while a menu is open. */
		isolation: isolate;
		display: inline-flex;
		align-items: stretch;
		gap: 0;
		padding: 2px;
		min-height: 32px;
		border-radius: var(--glass-radius-full);
		background: var(--_track);
		backdrop-filter: blur(var(--glass-blur, 20px)) saturate(var(--glass-saturation, 1.8));
		-webkit-backdrop-filter: blur(var(--glass-blur, 20px)) saturate(var(--glass-saturation, 1.8));
		font-family: var(--font-system);
		color: var(--glass-fg, var(--color-text, var(--glass-text-color-default)));
		outline: none;
		/* A sideways drag moves the thumb rather than panning the page. */
		touch-action: pan-y;
	}

	:global(:where(:root[data-theme='light'])) .segmented {
		--_track: var(--glass-segmented-track, rgba(118, 118, 128, 0.12));
		--_thumb: var(--glass-segmented-thumb, #ffffff);
	}

	.segmented.is-disabled {
		opacity: 0.5;
	}

	/* The selected segment's raised capsule. It slides under the labels rather
	   than each segment painting its own fill, as in the native control. */
	.segmented-thumb {
		position: absolute;
		top: 2px;
		bottom: 2px;
		left: 0;
		width: 0;
		border-radius: var(--glass-radius-full);
		background: var(--_thumb);
		box-shadow:
			inset 0 0.5px 0 var(--glass-highlight),
			0 3px 8px rgba(0, 0, 0, 0.12),
			0 3px 1px rgba(0, 0, 0, 0.04);
		pointer-events: none;
		opacity: 0;
	}

	.segmented-thumb.animates {
		transition:
			transform var(--transition-spring),
			width var(--transition-spring),
			opacity var(--transition-fast),
			scale var(--transition-fast),
			background-color var(--transition-fast),
			box-shadow var(--transition-fast);
	}

	.segmented-thumb.ready {
		opacity: 1;
	}

	/* While the selected segment is held or dragged, the thumb grows a little
	   into Liquid Glass, as in iOS 26 and as the Slider knob does, with the same
	   blur and rim. The fill keeps 90% of the thumb colour, so the label on it
	   holds 4.5:1 whatever the page behind. */
	.segmented-thumb.is-lens {
		scale: 1.04 1.12;
		background: color-mix(in srgb, var(--_thumb) 90%, transparent);
		backdrop-filter: blur(1px) saturate(var(--glass-saturation, 1.8));
		-webkit-backdrop-filter: blur(1px) saturate(var(--glass-saturation, 1.8));
		box-shadow:
			inset 0 0 0 0.5px rgba(255, 255, 255, 0.7),
			inset 0 1px 3px rgba(255, 255, 255, 0.6),
			inset 0 -1px 3px rgba(0, 0, 0, 0.12),
			0 6px 16px rgba(0, 0, 0, 0.18);
	}

	@media (prefers-reduced-motion: reduce) {
		.segmented-thumb.is-lens {
			scale: none;
		}
	}
	:global(:where([data-reduced-motion='true'])) .segmented-thumb.is-lens {
		scale: none;
	}

	.segmented-item {
		position: relative;
		z-index: 1;
		flex: 1 1 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-width: 0;
		padding: 6px 14px;
		border: none;
		border-radius: var(--glass-radius-full);
		background: transparent;
		color: inherit;
		font: inherit;
		font-size: 0.8125rem;
		font-weight: 500;
		white-space: nowrap;
		cursor: pointer;
		transition:
			opacity var(--transition-fast),
			scale var(--transition-fast),
			background-color var(--transition-fast);
	}

	.segmented-item.is-selected {
		font-weight: 600;
	}

	.segmented-item:disabled {
		cursor: default;
	}

	/* A single disabled segment dims on its own. A disabled control dims as one. */
	.segmented:not(.is-disabled) .segmented-item:disabled {
		opacity: 0.4;
	}

	/* A held segment is shaded, with the tone's press fill on toned glass
	   (see glasslikeui.css), and shrinks a little, except under reduced
	   motion. It is not faded: at 60% opacity the label fell under 4.5:1 on
	   light glass and over mid greys. */
	.segmented-item:not(.is-selected):not(:disabled):active {
		scale: calc(1 - 0.03 * var(--glass-motion-enabled));
		background: var(--glass-tone-press-subtle, var(--glass-active-subtle));
	}

	/* An empty layer over the control, the same size at rest. While held it
	   reaches 2% past each edge, more than the 1.5% the shrink takes in, so
	   the hit area stays where it was. It is always there, so a press does
	   not add or move a layer under the pointer. */
	.segmented-item::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.segmented-item:not(.is-selected):not(:disabled):active::after {
		inset: -2%;
	}

	.segmented-icon {
		display: inline-flex;
		font-size: 1rem;
		line-height: 1;
	}

	/* Shared focus ring. :where keeps it at zero specificity, so a page's own
	   focus rules win. */
	:where(.segmented-item:focus-visible) {
		outline: var(--glass-focus-ring-width, 2px) solid var(--glass-focus-ring-color, var(--glass-focus-ring-color-default, #9ecbff));
		outline-offset: var(--glass-focus-ring-offset, 2px);
		box-shadow: 0 0 0 var(--glass-focus-ring-offset, 2px) var(--glass-focus-ring-halo-color, var(--glass-focus-ring-halo-color-default, #000000));
	}

	/* The same ring moved inside, for a part flush in a container that would clip
	   it (see focusRingFit). The label colour stands out on the part's own fill. */
	:where(.segmented-item:global([data-focus-ring='inset']):focus-visible) {
		outline-color: var(--glass-focus-ring-color, currentColor);
	}

	/* A page's own :focus-visible rule must not push the ring back out, where
	   the container cuts it off. Only the offset outranks it. */
	.segmented-item:global([data-focus-ring='inset']):where(:focus-visible) {
		outline-offset: calc(-2 * var(--glass-focus-ring-width, 2px));
	}

	/* Reduced transparency: no blur behind the track, and a solid track. The
	   held thumb stays solid too. */
	@media (prefers-reduced-transparency: reduce) {
		.segmented-thumb.is-lens {
			background: var(--_thumb);
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
		}
		.segmented {
			--_track: var(--glass-segmented-track, #3a3a3c);
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
		}
		:global(:where(:root[data-theme='light'])) .segmented {
			--_track: var(--glass-segmented-track, #e3e3e8);
		}
	}
	:global(:where([data-reduced-transparency='true'])) .segmented-thumb.is-lens {
		background: var(--_thumb);
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
	}
	:global(:where([data-reduced-transparency='true'])) .segmented {
		--_track: var(--glass-segmented-track, #3a3a3c);
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
	}
	:global(:where(:root[data-theme='light'])) :global(:where([data-reduced-transparency='true'])) .segmented,
	:global(:where(:root[data-theme='light'][data-reduced-transparency='true'])) .segmented {
		--_track: var(--glass-segmented-track, #e3e3e8);
	}
</style>
