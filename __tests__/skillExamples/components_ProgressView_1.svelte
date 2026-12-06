<!-- Generated from skills/glasslikeui/components/ProgressView.md by npm run skill:examples. Do not edit. -->
<script lang="ts">
	import { ProgressView } from '../../src/lib';
	const progress = 0.4;
</script>

<ProgressView accessibilityLabel="Loading messages" />
<ProgressView value={progress} label="Downloading" currentValueLabel="40%" />
<ProgressView value={3} total={10} progressViewStyle="circular" size="lg" glass />
