<!-- Generated from skills/glasslikeui/components/Stacks.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	const hero = '/hero.jpg';
	let wifi = $state(true);
  import { HStack, VStack, ZStack, Toggle, Badge } from '../../src/lib';
</script>

<VStack spacing="sm" padding="md">
  <HStack justify="between">
    <span>Wi-Fi</span>
    <Toggle label="Wi-Fi" bind:checked={wifi} />
  </HStack>
  <ZStack alignment="bottomTrailing">
    <img src={hero} alt="Harbour at dusk" />
    <Badge count={3} variant="notification" label="3 new photos" />
  </ZStack>
</VStack>
