# HStack, VStack, ZStack

Grouped: the three stacks share one page. They mirror SwiftUI's `HStack`, `VStack` and `ZStack`: a row, a column and an overlay. Use them for layout inside and around glass instead of hand-written flex rules.

## HStack

A flex row.

- `children` (`Snippet`), required.
- `spacing` (`'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'`), default `'md'`.
- `alignment` (`'top' | 'center' | 'bottom' | 'stretch'`), default `'center'`.
- `justify` (`'start' | 'center' | 'end' | 'between' | 'around' | 'evenly'`), default `'start'`.
- `wrap` (`boolean`), default `false`.
- `padding` (`'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'`), default `'none'`.
- `class` (`string`), default `''`.

## VStack

A flex column.

- `children` (`Snippet`), required.
- `spacing` (`'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'`), default `'md'`.
- `alignment` (`'leading' | 'center' | 'trailing' | 'stretch'`), default `'stretch'`.
- `padding` (`'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'`), default `'none'`.
- `class` (`string`), default `''`.

## ZStack

Children laid on top of each other in one grid cell. It takes only `alignment`, `children` and `class`: no spacing or padding.

- `children` (`Snippet`), required.
- `alignment` (`'topLeading' | 'top' | 'topTrailing' | 'leading' | 'center' | 'trailing' | 'bottomLeading' | 'bottom' | 'bottomTrailing'`), default `'center'`.
- `class` (`string`), default `''`.

## Example

```svelte
<script>
  import { HStack, VStack, ZStack, Toggle, Badge } from 'glasslikeui';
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
```

## Mistakes

- Passing `spacing` or `padding` to `ZStack`: it has neither. Wrap it in a `VStack` or style it with a class.
- Using `HStack` `alignment="leading"`: that value belongs to `VStack`. `HStack` aligns `top`, `center`, `bottom` or `stretch`.
