<!-- Generated from skills/glasslikeui/setup.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { LensFilters, syncAccessibilityPreferences } from '../../src/lib';
  import '../../src/lib/styles/glasslikeui.css'; // tokens, themes, adaptive tone
  import '../../src/lib/styles/lens.css';        // the glass surface layers
  import '../../src/lib/styles/squircle.css';    // .glass-squircle corners
  import '../../src/lib/styles/typography.css';  // --font-system font tokens
  let { children }: { children: Snippet } = $props();
  onMount(() => syncAccessibilityPreferences()); // returns its cleanup
</script>

<LensFilters />
{@render children()}
