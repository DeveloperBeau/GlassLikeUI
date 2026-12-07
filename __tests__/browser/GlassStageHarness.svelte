<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { SearchField } from '$lib';

	interface Props {
		/** The backdrop behind the glass, as a CSS background. */
		backdrop: string;
	}

	let { backdrop }: Props = $props();
	let query = $state('');
</script>

<div class="stage" style="background: {backdrop}">
	<SearchField variant="glass" bind:value={query} label="Search recipes" class="probe-stage-search" />
</div>

<style>
	:global(:root) {
		--color-text: #f5f5f7;
		--color-text-secondary: #aeaeb2;
	}

	.stage {
		width: 340px;
		padding: 24px;
	}
</style>
