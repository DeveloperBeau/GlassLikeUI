<!-- Generated from skills/glasslikeui/components/TextField.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { TextField } from '../../src/lib';
	let email = $state('');
</script>

<TextField label="Email" type="email" autocomplete="email" bind:value={email} help="For the receipt only." clearable />
