<script lang="ts">
	import Alert from '$lib/components/dialog/Alert.svelte';
	import type { AlertAction } from '$lib/constants/alertAction';

	interface Props {
		isOpen?: boolean;
		title?: string;
		message?: string;
		actions?: readonly AlertAction[];
		textField?: { label: string; placeholder?: string; type?: 'text' | 'password' };
		value?: string;
		onClose?: () => void;
	}

	let {
		isOpen = $bindable(false),
		title = 'Delete photo?',
		message,
		actions,
		textField,
		value = $bindable(''),
		onClose
	}: Props = $props();
</script>

<button id="opener" type="button" onclick={() => (isOpen = true)}>Open</button>
<p id="behind">Behind</p>
<output id="state">{isOpen ? 'open' : 'closed'}:{value}</output>
<Alert bind:isOpen bind:value {title} {message} {actions} {textField} {onClose} />
