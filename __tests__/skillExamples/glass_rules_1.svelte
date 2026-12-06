<!-- Generated from skills/glasslikeui/glass-rules.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Glass } from '../../src/lib';
</script>

<!-- Incorrect: opacity on the surface stops the blur -->
<Glass style="opacity: 0.8"><span>Faded</span></Glass>

<!-- Correct: a lighter material -->
<Glass intensity="subtle"><span>Lighter</span></Glass>
