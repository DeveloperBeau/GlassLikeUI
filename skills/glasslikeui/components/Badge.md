# Badge

A small label, count or dot, as iOS badges. `variant="notification"` is the red count of tab bars and app icons.

## Props

- `label` (`string`), default `''`.
- `count` (`number`), no default.
- `max` (`number`), default `99`.
- `dot` (`boolean`), default `false`.
- `variant` (`'default' | 'accent' | 'notification'`), default `'default'`.
- `size` (`'sm' | 'md'`), default `'md'`.
- `class` (`string`), default `''`.

## Behaviour

- `count` below 1 hides the badge. Above `max` it reads `99+`.
- With `count` or `dot`, `label` is the text read aloud and is not shown. Without them, `label` is the visible text.

## Example

```svelte
<Badge label="Beta" variant="accent" />
<Badge count={5} variant="notification" label="5 unread messages" />
<Badge dot variant="notification" label="New" />
```
