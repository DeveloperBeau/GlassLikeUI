# SearchField

A search capsule with a magnifier and a clear button, over a native `<input type="search">`, as the iOS 26 search field. By default it sits in a search landmark.

## Props

- `value` (`string`), default `''`. Bindable.
- `label` (`string`), default `'Search'`.
- `placeholder` (`string | undefined`), no default.
- `variant` (`'fill' | 'glass'`), default `'fill'`.
- `landmark` (`boolean`), default `true`.
- `landmarkLabel` (`string | undefined`), no default.
- `disabled` (`boolean`), default `false`.
- `clearLabel` (`string`), default `'Clear'`.
- `name` (`string | undefined`), no default.
- `oninput` (`((value: string) => void) | undefined`), no default.
- `onsubmit` (`((value: string) => void) | undefined`), no default.
- `onclear` (`(() => void) | undefined`), no default.
- `class` (`string`), default `''`.

## Behaviour

- `label` names the field, once. It is also the hint while the field is empty, drawn over the input with `aria-hidden`, never set as the placeholder, so a screen reader does not read it twice. Style that hint with `.search-field-hint`, where you would style `::placeholder`. A `placeholder` that says something else is a real placeholder, read after the name.
- The `search` landmark has no name by default, as the field names it. On a page with more than one search, give each a `landmarkLabel` that does not repeat `label`, such as "Mail". One that repeats `label` is left out.
- `onsubmit` fires on Return or the search key, empty text included.
- Escape clears the text and stops there. On an empty field Escape passes on, so a sheet around it can close.
- The clear button shows while there is text, as the next Tab stop after the input, with its own focus ring. It is removed while there is nothing to clear. Clearing puts focus back in the input and sends a native `input` event, so listeners on the form see it. Escape on the focused clear button clears too.
- A form reset puts the first value back, in the field and the binding.
- `landmark={false}` drops the landmark, for a filter inside a list or a menu. Keep one landmark per search.

## Glass and tone

`variant="glass"` puts it on a capsule of `Glass`, as in an iOS 26 toolbar. The text follows the glass tone there. Do not wrap it in anything with `opacity`: a disabled field dims inside the capsule for that reason. The `fill` variant reads `--glass-field-fill`, else `--glass-fg-wash` on toned glass.

## Example

```svelte
<SearchField label="Search recipes" bind:value={query} onsubmit={(text) => console.log(text)} />
<SearchField variant="glass" bind:value={query} />
```
