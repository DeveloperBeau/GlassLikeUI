<script lang="ts">
	import Picker from '$lib/components/interactive/Picker.svelte';
	import type { PickerOption } from '$lib/constants/pickerOption';
	import { untrack, type ComponentProps } from 'svelte';

	type PickerProps = ComponentProps<typeof Picker>;

	interface Props extends Omit<PickerProps, 'value' | 'label' | 'options'> {
		initial?: string;
		label?: string;
		options?: PickerOption[];
	}

	const FLAVOURS: PickerOption[] = [
		{ value: 'vanilla', label: 'Vanilla' },
		{ value: 'chocolate', label: 'Chocolate' },
		{ value: 'pistachio', label: 'Pistachio', disabled: true },
		{ value: 'mint', label: 'Mint' }
	];

	let { initial = 'chocolate', label = 'Flavour', options = FLAVOURS, ...rest }: Props = $props();

	let value = $state(untrack(() => initial));
</script>

<form data-testid="form" onsubmit={(event) => event.preventDefault()}>
	<Picker bind:value {label} {options} {...rest} />
</form>
<span data-testid="bound-value">{value}</span>
<button type="button" data-testid="set-outside" onclick={() => (value = 'mint')}>set</button>
