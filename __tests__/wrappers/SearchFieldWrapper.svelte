<script lang="ts">
	import SearchField from '$lib/components/interactive/SearchField.svelte';
	import { untrack, type ComponentProps } from 'svelte';

	type FieldProps = ComponentProps<typeof SearchField>;

	interface Props extends Omit<FieldProps, 'value'> {
		initial?: string;
		onescape?: () => void;
	}

	let { initial = '', onescape, ...rest }: Props = $props();

	let value = $state(untrack(() => initial));

	// Stands in for a sheet or popover around the field that closes on Escape.
	function outerKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') onescape?.();
	}
</script>

<form data-testid="form" onsubmit={(event) => event.preventDefault()}>
	<div data-testid="outer" role="presentation" onkeydown={outerKeydown}>
		<SearchField bind:value {...rest} />
	</div>
</form>
<span data-testid="bound-value">{value}</span>
<button type="button" data-testid="set-outside" onclick={() => (value = 'tea')}>set</button>
