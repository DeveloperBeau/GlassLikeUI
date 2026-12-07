<script lang="ts">
	import ActionSheet from '$lib/components/dialog/ActionSheet.svelte';
	import type { AlertAction } from '$lib/constants/alertAction';

	interface Props {
		isOpen?: boolean;
		title?: string;
		message?: string;
		label?: string;
		actions: readonly AlertAction[];
		anchored?: boolean;
		onClose?: () => void;
	}

	let { isOpen = $bindable(false), title, message, label, actions, anchored = false, onClose }: Props = $props();
	let opener = $state<HTMLButtonElement>();
</script>

<button id="opener" type="button" bind:this={opener} onclick={() => (isOpen = true)}>Open</button>
<p id="behind">Behind</p>
<output id="state">{isOpen ? 'open' : 'closed'}</output>
<ActionSheet bind:isOpen {title} {message} {label} {actions} anchor={anchored ? opener : null} {onClose} />
