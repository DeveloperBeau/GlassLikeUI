<script lang="ts">
	import '$lib/styles/glasslikeui.css';
	import { Glass, Picker, SearchField, Sheet, Stepper, TextField, type PickerOption } from '$lib';

	interface Props {
		/** Which arrangement to show. */
		scene: 'page' | 'glass-search' | 'glass-search-light' | 'glass-search-disabled' | 'glass-picker-light' | 'glass-picker-dark' | 'form' | 'sheet' | 'announce';
		/** Collects what the controls report, for the test to read. */
		log: string[];
		/** The bound values, for the test to read after a reset or a hold. */
		bag: Record<string, unknown>;
	}

	let { scene, log, bag }: Props = $props();

	let name = $state('');
	let email = $state('ada@example.com');
	let query = $state('');
	let guests = $state(2);
	let flavour = $state('vanilla');
	let wrapping = $state(0);
	let sheetOpen = $state(true);
	let error = $state<string | undefined>();
	let resetSearch = $state('tea');
	let resetEmail = $state('ada@example.com');
	let amount = $state('');
	$effect(() => {
		Object.assign(bag, { name, guests, flavour, wrapping, sheetOpen, query });
	});
	const flavours: PickerOption[] = [
		{ value: 'vanilla', label: 'Vanilla' },
		{ value: 'chocolate', label: 'Chocolate' },
		{ value: 'pistachio', label: 'Pistachio', disabled: true },
		{ value: 'mint', label: 'Mint' }
	];
</script>

{#if scene === 'page'}
	<div class="page">
		<TextField label="Name" placeholder="Jane Appleseed" bind:value={name} help="As on your card." clearable class="probe-name" />
		<TextField label="Email" type="email" bind:value={email} error="Enter a work address." class="probe-email" />
		<SearchField label="Search recipes" bind:value={query} onsubmit={(text) => log.push(`submit:${text}`)} class="probe-search" />
		<Stepper label="Guests" bind:value={guests} min={1} max={4} class="probe-stepper" />
		<Picker label="Flavour" bind:value={flavour} options={flavours} class="probe-picker" />
		<output class="probe-values">{name}|{query}|{guests}|{flavour}</output>
	</div>
{:else if scene === 'form'}
	<form class="probe-form page" onsubmit={(event) => event.preventDefault()}>
		<TextField label="Name" name="name" bind:value={name} {error} clearable class="probe-name" />
		<button type="button" class="probe-set-error" onclick={() => (error = 'Too short.')}>Error</button>
		<Stepper label="Guests" name="guests" bind:value={guests} min={1} max={4} class="probe-stepper" />
		<Stepper label="Laps" bind:value={wrapping} min={0} max={3} wraps class="probe-wrap" />
		<Picker label="Flavour" name="flavour" bind:value={flavour} options={flavours} class="probe-picker" />
	</form>
{:else if scene === 'sheet'}
	<Sheet bind:isOpen={sheetOpen} title="Find">
		<SearchField bind:value={query} class="probe-sheet-search" />
		<TextField label="Note" bind:value={name} clearable class="probe-sheet-text" />
	</Sheet>
{:else if scene === 'announce'}
	<div class="page">
		<SearchField label="Search the controls" bind:value={query} class="probe-say-default" />
		<SearchField label="Search mail" placeholder="Names, places" landmarkLabel="Mail" class="probe-say-distinct" />
		<SearchField label="Search the controls" variant="glass" class="probe-say-glass" />
		<TextField label="Email" placeholder="Email" bind:value={name} clearable class="probe-say-text" />
		<div dir="rtl">
			<SearchField label="חיפוש" class="probe-say-rtl" />
		</div>
		<TextField label="Amount" placeholder="Amount" type="number" bind:value={amount} class="probe-say-number" />
		<SearchField
			label="Search the controls and their many props, slots and styling hooks"
			class="probe-say-long"
		/>
		<button type="button" class="probe-say-set" onclick={() => ((query = 'tog'), (name = 'x@y.z'), (amount = '5'))}>Set</button>
		<button type="button" class="probe-say-unset" onclick={() => ((query = ''), (name = ''), (amount = ''))}>Unset</button>
		<form class="probe-say-form">
			<SearchField label="Search mail" bind:value={resetSearch} class="probe-say-reset-search" />
			<TextField label="Email" placeholder="Email" bind:value={resetEmail} class="probe-say-reset-text" />
			<SearchField label="Find" landmark={false} class="probe-say-reset-empty" />
			<TextField label="Count" placeholder="Count" type="number" class="probe-say-reset-number" />
		</form>
	</div>
{:else if scene === 'glass-picker-light' || scene === 'glass-picker-dark'}
	<div class="stage" class:light={scene === 'glass-picker-light'} class:dark={scene === 'glass-picker-dark'}>
		<Glass class="probe-glass-picker" padding="sm">
			<Picker label="Flavour" bind:value={flavour} options={flavours} />
		</Glass>
	</div>
{:else}
	<div class="stage" class:light={scene === 'glass-search-light'}>
		<SearchField variant="glass" bind:value={query} disabled={scene === 'glass-search-disabled'} class="probe-glass-search" />
	</div>
{/if}

<style>
	:global(:root) {
		--color-bg: #000000;
		--color-text: #f5f5f7;
		--color-text-secondary: #aeaeb2;
	}

	:global(:root[data-theme='light']) {
		--color-bg: #f2f2f7;
		--color-text: #1d1d1f;
		--color-text-secondary: #636366;
	}

	.page {
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding: 16px;
		color: var(--color-text);
		background: var(--color-bg);
	}

	.stage {
		padding: 24px;
		background: repeating-linear-gradient(90deg, #000 0 3px, #fff 3px 6px);
	}

	/* A light backdrop, solid so the tone is known. */
	.stage.light {
		background: #e9ebee;
	}

	.stage.dark {
		background: #1b1d22;
	}
</style>
