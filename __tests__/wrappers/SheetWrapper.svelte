<script lang="ts">
	import { Sheet } from '$lib';
	import type { SheetDetentName } from '$lib';

	interface Props {
		isOpen?: boolean;
		title?: string;
		content?: string;
		detents?: readonly SheetDetentName[];
		initialDetent?: SheetDetentName;
		showHandle?: boolean;
		draggable?: boolean;
		interactiveDismissDisabled?: boolean;
		onClose?: () => void;
		onDetentChange?: (name: SheetDetentName) => void;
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
		onClose,
		onDetentChange,
		controls = false,
		onContentClick,
		class: className = ''
	}: Props = $props();

	const rest = $derived({
		...(onClose === undefined ? {} : { onClose }),
		...(onDetentChange === undefined ? {} : { onDetentChange })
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
