# Setup

## Install

```sh
npm install glasslikeui   # peer dependency: svelte ^5.32.0
```

## Root layout

Import the stylesheets once and mount `LensFilters` once, in the root layout:

```svelte
<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { LensFilters, syncAccessibilityPreferences } from 'glasslikeui';
  import 'glasslikeui/glasslikeui.css'; // tokens, themes, adaptive tone
  import 'glasslikeui/lens.css';        // the glass surface layers
  import 'glasslikeui/squircle.css';    // .glass-squircle corners
  import 'glasslikeui/typography.css';  // --font-system font tokens
  let { children }: { children: Snippet } = $props();
  onMount(() => syncAccessibilityPreferences()); // returns its cleanup
</script>

<LensFilters />
{@render children()}
```

- `glasslikeui.css` and `lens.css` are required: without them glass has no tokens and no blur layers.
- `LensFilters` supplies the clip path `.glass-squircle` uses. Mount it once.
- `typography.css` does not restyle the page. Opt in with `body { font-family: var(--font-system); }`.

## Paint the page (required)

The library does not paint the page. `glasslikeui.css` sets no page background, no `body` colour and no `--color-text`, `--color-text-secondary`, `--color-text-tertiary` or `--color-bg`. On the browser's white canvas, the dark default tokens give unreadable results: `outlined` and `plain` Button labels near 1.6:1, and pale `SegmentedControl` labels. Set these for each theme, in a global stylesheet such as `src/app.css` imported from the root layout. Not in a component `<style>` block: Svelte scopes it and drops the `body` rule (or write `:global(body)`).

```css
/* src/app.css, imported once from the root layout: import './app.css'; */
:root {
  --color-bg: #000000;
  --color-text: #f5f5f7;
  --color-text-secondary: #aeaeb2;
  --color-text-tertiary: #8e8e93;
}
:root[data-theme='light'] {
  --color-bg: #f2f2f7;
  --color-text: #1d1d1f;
  --color-text-secondary: #636366;
  --color-text-tertiary: #8e8e93;
}
body {
  background: var(--color-bg);
  color: var(--color-text);
}
```

- The plain `glass` `Button` holds 4.5:1 only when `--color-text` is light in the dark theme (about `#f5f5f7`) and dark in the light theme (about `#1d1d1f`).
- `--color-bg` is also what a swipeable `ListRow` slides on outside a `List` card.
- A secondary or tertiary colour of your own is yours to check for contrast, including on the pressed `ListRow` highlight.

## Theme

- The token defaults on `:root` are the dark theme. `:root[data-theme='light']` switches every token to the light theme.
- The library does not read `prefers-color-scheme`. To follow the system, set `data-theme` yourself:

```ts
const query = matchMedia('(prefers-color-scheme: light)');
const apply = () => document.documentElement.setAttribute('data-theme', query.matches ? 'light' : 'dark');
apply();
query.addEventListener('change', apply);
```

- Override tokens on `:root`, such as `--color-accent`. If you make the accent or danger colour light, set `--color-on-accent` or `--color-on-danger` and check 4.5:1.

## Accessibility attributes

The library honours `prefers-reduced-transparency`, `prefers-contrast: more`, `prefers-reduced-motion` and `forced-colors` with no setup, where the browser reports them. `syncAccessibilityPreferences()` also writes them on `<html>` as `data-reduced-transparency="true"`, `data-contrast="more"` and `data-reduced-motion="true"`. Set those attributes yourself to force a mode, such as an in-app setting.

Safari (WebKit 27.2) and Firefox 159 do not report `prefers-reduced-transparency`: the query never matches, whatever the system setting. Only Chrome and Edge do, from 118. For Safari and Firefox users, offer an in-app setting that sets `data-reduced-transparency="true"` on `<html>`. `syncAccessibilityPreferences()` leaves the attribute of a preference the browser does not report alone, so it does not clear yours. Where the browser reports it (Chrome), the attribute mirrors the system setting and the call clears yours when there is none: set it again after the call, or do not call it.

## Browser support

- Full: Chrome and Edge 114 (118 for `prefers-reduced-transparency`), Safari 17, Firefox 125. `Alert`, `ActionSheet` and a `Popover` shown as a sheet are modal `<dialog>` elements with their dim on `::backdrop`; Safari before 17.4 does not pass custom properties into `::backdrop`, so the dim's fade keeps its default length there. `Menu` and the anchored `Popover` float in place, and use the top layer through `popover` from those versions only where something around them would clip them; before them they sit at a high `z-index`, where that ancestor can cut them off.
- `:has()` (Firefox 121) centres a lone label in `Glass`, draws `MenuSection` separators and hides labels in a minimised `TabView`.
- `color-mix()` (Chrome 111, Safari 16.2, Firefox 113) is needed for button, badge and focus ring shades.
- `prefers-reduced-transparency` is reported by Chrome and Edge only, from 118.
- Relative colours (full height `Sheet` opacity) need Safari 18, Chrome 119, Firefox 128; older engines keep `--glass-sheet-bg`.
