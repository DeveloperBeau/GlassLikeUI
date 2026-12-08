<script lang="ts">
	import TextField from '$lib/components/interactive/TextField.svelte';
	import { untrack, type ComponentProps } from 'svelte';

	type FieldProps = ComponentProps<typeof TextField>;

	interface Props extends Omit<FieldProps, 'value' | 'label'> {
		initial?: string;
		label?: string;
	}

	let { initial = '', label = 'Name', ...rest }: Props = $props();

	// Held here so the test can observe the two-way binding, not just the DOM.
	let value = $state(untrack(() => initial));
</script>

<form data-testid="form" onsubmit={(event) => event.preventDefault()}>
	<TextField bind:value {label} {...rest} />
</form>
<span data-testid="bound-value">{value}</span>
<button type="button" data-testid="set-outside" onclick={() => (value = 'From outside')}>set</button>
<button type="button" data-testid="clear-outside" onclick={() => (value = '')}>clear</button>
