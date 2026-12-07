<script lang="ts">
	import Stepper from '$lib/components/interactive/Stepper.svelte';
	import { untrack, type ComponentProps } from 'svelte';

	type StepperProps = ComponentProps<typeof Stepper>;

	interface Props extends Omit<StepperProps, 'value' | 'label'> {
		initial?: number;
		label?: string;
	}

	let { initial = 2, label = 'Guests', ...rest }: Props = $props();

	let value = $state(untrack(() => initial));
</script>

<form data-testid="form" onsubmit={(event) => event.preventDefault()}>
	<Stepper bind:value {label} {...rest} />
</form>
<span data-testid="bound-value">{String(value)}</span>
<button type="button" data-testid="set-outside" onclick={() => (value = 7)}>set</button>
