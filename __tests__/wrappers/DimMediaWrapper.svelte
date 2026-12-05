<script lang="ts">
	import { Glass, GlassDimLayer } from '$lib';

	interface Props {
		media?: 'img' | 'video' | 'background';
	}

	let { media = 'img' }: Props = $props();
</script>

<div class="media-box" style="position: relative">
	{#if media === 'img'}
		<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="Lake at dawn" />
	{:else if media === 'video'}
		<video muted></video>
	{:else}
		<p class="caption">On a background image</p>
	{/if}
	<GlassDimLayer />
	<Glass variant="clear">
		{#snippet children()}Controls{/snippet}
	</Glass>
</div>
