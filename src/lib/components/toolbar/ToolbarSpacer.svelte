<script lang="ts">
	interface Props {
		/**
		 * `flexible` takes all the free room, pushing the items after it to the far
		 * end. `fixed` is a set gap between two glass groups. Mirrors SwiftUI's
		 * ToolbarSpacer, which is flexible by default.
		 */
		sizing?: 'fixed' | 'flexible';
		class?: string;
	}

	let { sizing = 'flexible', class: className = '' }: Props = $props();
</script>

<div
	class="toolbar-spacer {className}"
	class:is-fixed={sizing === 'fixed'}
	class:is-flexible={sizing !== 'fixed'}
	aria-hidden="true"
></div>

<style>
	.toolbar-spacer {
		flex: 0 0 auto;
		align-self: stretch;
	}

	.toolbar-spacer.is-flexible {
		flex: 1 1 auto;
	}

	/* The basis runs along the toolbar, so the same rule serves a vertical one. */
	.toolbar-spacer.is-fixed {
		flex: 0 0 var(--toolbar-spacer-fixed, var(--spacing-xs));
	}
</style>
