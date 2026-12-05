<!-- Generated from skills/glasslikeui/components/SegmentedControl.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { SegmentedControl } from '../../src/lib';
	let range = $state('week');
</script>

<SegmentedControl
  label="Range"
  bind:value={range}
  segments={[
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month', disabled: true }
  ]}
/>
