<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import '$lib/styles/lens.css';
	import { TabView } from '$lib';

	interface Props {
		/**
		 * capsule: the default fixed bar. dock: a search tab and a bottom
		 * accessory, so the fixed dock. scaled: a minimising dock inside a
		 * container drawn at half size. scaled-fixed: a fixed dock with an
		 * accessory that minimises as the page scrolls.
		 */
		scene: 'capsule' | 'capsule-top' | 'dock' | 'scaled' | 'scaled-fixed';
	}

	let { scene }: Props = $props();

	// With an icon, a minimised tab drops its label and gets shorter.
	const main = [
		{ id: 'home', label: 'Home', icon: dot },
		{ id: 'inbox', label: 'Inbox', icon: dot }
	];
	const tabs = $derived(scene === 'capsule' || scene === 'capsule-top' ? main : [...main, { id: 'find', label: 'Search', role: 'search' as const }]);
	const rows = Array.from({ length: 40 }, (_, i) => i);
</script>

{#snippet dot()}
	<span aria-hidden="true">o</span>
{/snippet}

{#snippet content()}
	{#each rows as row (row)}
		<p class="row" style="margin: 0; height: 40px">Row {row}</p>
	{/each}
	<p class="last-row" style="margin: 0; height: 40px">Last row</p>
{/snippet}

{#snippet accessory()}
	<span class="accessory">Now playing</span>
{/snippet}

{#if scene === 'scaled'}
	<div class="scaled" style="transform: scale(0.5); transform-origin: top left; width: 780px">
		<TabView {tabs} inline minimizeBehavior="onScrollDown" label="Sections">
			{#snippet children()}{@render content()}{/snippet}
		</TabView>
	</div>
	<div style="height: 3000px"></div>
{:else if scene === 'scaled-fixed'}
	<TabView {tabs} label="Sections" bottomAccessory={accessory} minimizeBehavior="onScrollDown">
		{#snippet children()}{@render content()}{/snippet}
	</TabView>
	<div style="height: 2000px"></div>
{:else if scene === 'dock'}
	<TabView {tabs} label="Sections" bottomAccessory={accessory}>
		{#snippet children()}{@render content()}{/snippet}
	</TabView>
{:else}
	<TabView {tabs} label="Sections" position={scene === 'capsule-top' ? 'top' : 'bottom'}>
		{#snippet children()}{@render content()}{/snippet}
	</TabView>
{/if}
