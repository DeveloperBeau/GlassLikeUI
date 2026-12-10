<script lang="ts">
	import Glass from '$lib/components/glass/Glass.svelte';
	import type { GlassVariant, GlassIntensity } from '$lib/constants/variants';
	import type { GlassShape } from '$lib/constants/shapes';
	import type { GlassTone } from '$lib/actions/glassToneLogic';

	interface Props {
		content?: string;
		variant?: GlassVariant;
		intensity?: GlassIntensity;
		tint?: string;
		cornerRadius?: 'none' | 'sm' | 'md' | 'lg' | 'xl' | 'full';
		shape?: GlassShape;
		padding?: 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';
		shadow?: boolean;
		interactive?: boolean;
		motion?: boolean;
		tone?: GlassTone;
		floatInPlace?: boolean;
		class?: string;
		style?: string;
	}

	let {
		content = 'Glass Content',
		variant = 'regular',
		intensity = 'standard',
		tint = '',
		cornerRadius = 'lg',
		shape = 'rect',
		padding = 'md',
		shadow = true,
		interactive = false,
		motion = false,
		tone = 'auto',
		floatInPlace = false,
		class: className = '',
		style = ''
	}: Props = $props();
</script>

<Glass
	{variant}
	{intensity}
	{tint}
	{cornerRadius}
	{shape}
	{padding}
	{shadow}
	{interactive}
	{motion}
	{tone}
	{floatInPlace}
	class={className}
	{style}
>
	{#snippet children()}
		<div class="content">{content}</div>
	{/snippet}
</Glass>
