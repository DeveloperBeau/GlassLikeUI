<script lang="ts">
	import { Button, type ButtonVariant, type ButtonSize, type ButtonShape, type ButtonRole } from '$lib';

	interface Props {
		text?: string;
		variant?: ButtonVariant;
		size?: ButtonSize;
		shape?: ButtonShape;
		role?: ButtonRole;
		loading?: boolean;
		loadingLabel?: string;
		fullWidth?: boolean;
		disabled?: boolean;
		href?: string;
		target?: '_blank' | '_self' | '_parent' | '_top';
		rel?: string;
		onclick?: (e: MouseEvent) => void;
		type?: 'button' | 'submit' | 'reset';
		class?: string;
	}

	let {
		text = 'Button',
		variant = 'filled',
		size = 'md',
		shape = 'capsule',
		role,
		loading = false,
		loadingLabel,
		fullWidth = false,
		disabled = false,
		href,
		target,
		rel,
		onclick,
		type,
		class: className = ''
	}: Props = $props();
</script>

<Button {variant} {size} {shape} {role} {loading} {loadingLabel} {fullWidth} {disabled} {href} {target} {rel} {onclick} {type} class={className}>
	{#snippet children()}
		{text}
	{/snippet}
</Button>
