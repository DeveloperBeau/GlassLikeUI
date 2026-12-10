<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Glass } from '../glass';
	import type { GlassVariant } from '../../constants/variants';

	interface Props {
		/** The accessible name of the group. With one, the group is announced as a group. */
		label?: string | undefined;
		/** The glass the capsule is made of. */
		variant?: GlassVariant;
		/** The controls that share the capsule. */
		children: Snippet;
		/**
		 * Lets a Menu or anchored Popover opened inside float in place rather
		 * than in the top layer (see Glass floatInPlace). Leave it off when it
		 * holds anything with a z-index other than 0 or a blend mode.
		 */
		floatInPlace?: boolean;
		class?: string;
	}

	let { label, variant = 'regular', children, floatInPlace = false, class: className = '' }: Props = $props();
</script>

<div class="toolbar-group {className}" role={label ? 'group' : undefined} aria-label={label || undefined}>
	<Glass {variant} {floatInPlace} shape="capsule" padding="none" class="toolbar-group-glass">
		<div class="toolbar-group-items">
			{@render children()}
		</div>
	</Glass>
</div>

<style>
	.toolbar-group {
		display: inline-flex;
		flex: 0 0 auto;
	}

	.toolbar-group-items {
		display: flex;
		flex-direction: row;
		align-items: center;
		gap: var(--toolbar-group-gap, 2px);
		padding: var(--toolbar-group-padding, 4px);
	}

	/* A vertical toolbar stacks the controls in each capsule too. */
	:global(.toolbar.is-vertical) .toolbar-group-items {
		flex-direction: column;
	}
</style>
