<script lang="ts">
	import Button from '$lib/components/interactive/Button.svelte';
	import type { ButtonVariant } from '$lib/constants/variants';
	import type { ButtonSize, ButtonShape, ButtonRoleInput } from '$lib/constants/buttons';

	interface Props {
		text?: string;
		variant?: ButtonVariant;
		size?: ButtonSize;
		shape?: ButtonShape;
		buttonRole?: ButtonRoleInput;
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
		buttonRole,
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

<Button {variant} {size} {shape} {buttonRole} {loading} {loadingLabel} {fullWidth} {disabled} {href} {target} {rel} {onclick} {type} class={className}>
	{#snippet children()}
		{text}
	{/snippet}
</Button>
