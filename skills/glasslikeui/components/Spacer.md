# Spacer

Flexible space in an `HStack` or `VStack`, as SwiftUI's `Spacer`. It pushes the items after it to the far end.

## Props

- `minLength` (`number`), default `0`.
- `class` (`string`), default `''`.

## Example

```svelte
<HStack>
  <span>Title</span>
  <Spacer />
  <IconButton label="Close" type="button" onclick={close}><SymbolImage name="xmark" /></IconButton>
</HStack>
```
