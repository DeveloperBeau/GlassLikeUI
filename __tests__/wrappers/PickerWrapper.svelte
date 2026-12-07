<script lang="ts">
	import { Picker, type PickerOption } from '$lib';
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

<Picker bind:value {label} {options} {...rest} />
<span data-testid="bound-value">{value}</span>
<button type="button" data-testid="set-outside" onclick={() => (value = 'mint')}>set</button>
