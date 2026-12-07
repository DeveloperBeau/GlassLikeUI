<script lang="ts">
	import Glass from '$lib/components/glass/Glass.svelte';
	import GlassDimLayer from '$lib/components/glass/GlassDimLayer.svelte';

	interface Props {
		/** What the container shows: an img, a video, or a background with an icon and text. */
		content?: 'img' | 'video' | 'background';
		media?: boolean;
	}

	let { content = 'img', media = false }: Props = $props();
</script>

<div class="media-box" style="position: relative; isolation: isolate">
	{#if content === 'img'}
		<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="Lake at dawn" />
	{:else if content === 'video'}
		<video muted></video>
	{:else}
		<svg class="icon" width="16" height="16" aria-hidden="true"></svg>
		<p class="caption">On a background image</p>
	{/if}
	<GlassDimLayer {media} />
	<Glass variant="clear">
		{#snippet children()}Controls{/snippet}
	</Glass>
</div>
