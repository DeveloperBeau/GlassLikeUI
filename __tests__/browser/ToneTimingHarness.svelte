<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { Glass } from '$lib';

	interface Props {
		/** Cross-fades the page colour on a theme change, longer than the tone's own settle delay. */
		fade?: boolean;
	}

	let { fade = false }: Props = $props();
</script>

<header class="timing-header">
	<Glass class="header-glass" padding="sm"><span class="header-text">Header</span></Glass>
</header>
<main class="timing-page" class:fade>
	<p>Top of the page</p>
	<div class="spacer"></div>
	<section class="below">
		<Glass class="below-glass" padding="md"><span>Below the fold</span></Glass>
	</section>
	<div class="spacer"></div>
</main>

<style>
	.timing-header {
		position: fixed;
		top: 8px;
		left: 16px;
		z-index: 100;
	}
	.timing-page {
		background: var(--timing-bg, #000000);
		min-height: 3000px;
		padding-top: 80px;
	}
	:global([data-theme='light']) .timing-page {
		--timing-bg: #ffffff;
	}
	.timing-page.fade {
		transition: background-color 700ms linear;
	}
	.spacer {
		height: 1200px;
	}
</style>
