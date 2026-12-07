<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { Glass } from '$lib';

	interface Props {
		/** The colour of the block behind the glass. */
		backdrop: string;
	}

	let { backdrop }: Props = $props();
</script>

<div class="layer-stage" style:background={backdrop}>
	<Glass class="layer-glass" padding="md"><span class="layer-text">Text on glass</span></Glass>
</div>

<style>
	.layer-stage {
		padding: 40px 16px;
	}
</style>
