<!-- Generated from skills/glasslikeui/components/Toggle.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Toggle } from '../../src/lib';
	let wifi = $state(true);
</script>

<Toggle label="Wi-Fi" bind:checked={wifi} />
<Toggle label="Airplane mode" appearance="classic" bind:checked={wifi} />
