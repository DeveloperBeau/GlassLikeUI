# NavigationLink

A pill-style link for in-page navigation. `active` draws an accent fill and sets `aria-current="page"`.

## Props

- `children` (`Snippet`), required.
- `href` (`string`), required.
- `active` (`boolean`), default `false`.
- `class` (`string`), default `''`.

## Example

```svelte
<HStack spacing="xs">
  <NavigationLink href="/" active>Home</NavigationLink>
  <NavigationLink href="/blog">Blog</NavigationLink>
</HStack>
```
