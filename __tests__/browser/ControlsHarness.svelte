<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { ScrollView } from '$lib';

	interface Props {
		/** Called when a pull refreshes. */
		onRefresh?: () => void | Promise<void>;
	}

	let { onRefresh = () => {} }: Props = $props();
</script>

<ScrollView class="refresh-scroller" {onRefresh}>
	{#each { length: 40 }, i (i)}
		<p class="refresh-row">Row {i + 1}</p>
	{/each}
</ScrollView>

<style>
	:global(.refresh-scroller) {
		position: relative;
		height: 400px;
	}

	.refresh-row {
		margin: 0;
		padding: 12px 16px;
	}
</style>
