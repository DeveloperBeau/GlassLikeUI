<script lang="ts">
	// A design system wrapper that forwards an optional label, as consumers write
	// them. It must type-check: label is string | undefined here.
	import { IconButton, SymbolImage } from '$lib';

	interface Props {
		label?: string | undefined;
		attributes?: Record<string, string>;
	}

	let { label, attributes = {} }: Props = $props();
</script>

<IconButton {label}><SymbolImage name="star" /></IconButton>
<IconButton {...attributes}><SymbolImage name="plus" /></IconButton>
