<!-- Generated from skills/glasslikeui/adaptive-tone.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { Glass } from '../../src/lib';
	const hero = '/hero.jpg';
</script>

<!-- Incorrect: the image is skipped, so the glass keeps the theme colours -->
<section><img src={hero} alt="Harbour" /><Glass><span>Caption</span></Glass></section>

<!-- Correct -->
<section data-glass-backdrop="dark"><img src={hero} alt="Harbour" /><Glass><span>Caption</span></Glass></section>
