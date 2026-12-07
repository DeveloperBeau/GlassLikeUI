<!-- Generated from skills/glasslikeui/components/Picker.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
  import { Picker } from '../../src/lib';
  import type { PickerOption } from '../../src/lib';
  let flavour = $state('vanilla');
  const flavours: PickerOption[] = [
    { value: 'vanilla', label: 'Vanilla' },
    { value: 'chocolate', label: 'Chocolate' },
    { value: 'pistachio', label: 'Pistachio', disabled: true }
  ];
</script>

<Picker label="Flavour" bind:value={flavour} options={flavours} />
