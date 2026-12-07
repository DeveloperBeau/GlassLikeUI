<script lang="ts">
	import Sheet from '$lib/components/glass/Sheet.svelte';
	import type { SheetDetent, SheetLabels } from '$lib/actions/dragSnapMath';

	interface Props {
		isOpen?: boolean;
		title?: string;
		content?: string;
		detents?: readonly SheetDetent[];
		initialDetent?: SheetDetent;
		showHandle?: boolean;
		draggable?: boolean;
		interactiveDismissDisabled?: boolean;
		closePlacement?: 'leading' | 'trailing';
		onClose?: () => void;
		onDetentChange?: (detent: SheetDetent) => void;
		modal?: boolean;
		inset?: boolean;
		labels?: Partial<SheetLabels>;
		controls?: boolean;
		onContentClick?: () => void;
		class?: string;
	}

	let {
		isOpen = $bindable(true),
		title = '',
		content = 'Sheet content',
		detents = ['medium', 'large'],
		initialDetent = 'medium',
		showHandle = true,
		draggable = true,
		interactiveDismissDisabled = false,
		closePlacement,
		onClose,
		onDetentChange,
		modal,
		inset,
		labels,
		controls = false,
		onContentClick,
		class: className = ''
	}: Props = $props();

	const rest = $derived({
		...(onClose === undefined ? {} : { onClose }),
		...(onDetentChange === undefined ? {} : { onDetentChange }),
		...(closePlacement === undefined ? {} : { closePlacement }),
		...(modal === undefined ? {} : { modal }),
		...(inset === undefined ? {} : { inset }),
		...(labels === undefined ? {} : { labels })
	});
</script>

<Sheet
	bind:isOpen
	{title}
	{detents}
	{initialDetent}
	{showHandle}
	{draggable}
	{interactiveDismissDisabled}
	{...rest}
	class={className}
>
	{#snippet children()}
		<div class="content" role="presentation" onclick={onContentClick}>{content}</div>
		{#if controls}
			<button type="button" class="content-button">Action</button>
			<input class="content-input" aria-label="Field" />
		{/if}
	{/snippet}
</Sheet>
