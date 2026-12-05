/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/svelte';
import dimSource from '../../src/lib/components/glass/GlassDimLayer.svelte?raw';
import glassSource from '../../src/lib/components/glass/Glass.svelte?raw';
import DimMediaWrapper from '../wrappers/DimMediaWrapper.svelte';
import { componentRules, declarationsOf, unscoped } from '../helpers/componentCss';

/**
 * GlassDimLayer sat at z-index -1. In a container with an <img> or <video>,
 * that paints the layer before the media, which is in-flow content, so the
 * media covered it and nothing was dimmed. jsdom does not paint, so the
 * stacking is worked out from the compiled CSS: a positioned layer at
 * z-index 0 paints after in-flow content, and before positioned content later
 * in the document, such as the Glass.
 */

const dim = componentRules(dimSource);
const MEDIA = ['img', 'picture', 'video', 'canvas', 'svg', 'iframe'];

/** The z-index a rendered dim layer gets from the compiled rules that match it. */
function zIndexOf(layer: Element): string {
	let z = declarationsOf(dim, '.glass-dim-layer')!['z-index']!;
	for (const rule of dim) {
		const selector = unscoped(rule.selector).trim();
		if (rule.at === null && selector !== '.glass-dim-layer' && rule.declarations['z-index'] && layer.matches(selector)) {
			z = rule.declarations['z-index'];
		}
	}
	return z;
}

describe('GlassDimLayer over media', () => {
	it('stays a full-size, click-through layer', () => {
		const d = declarationsOf(dim, '.glass-dim-layer')!;
		expect(d.position).toBe('absolute');
		expect(d.inset).toBe('0');
		expect(d['pointer-events']).toBe('none');
	});

	it.each(MEDIA)('comes up to z-index 0 next to a direct <%s>', (tag) => {
		expect(declarationsOf(dim, `:has(> ${tag}) > .glass-dim-layer`)?.['z-index']).toBe('0');
	});

	it.each(['img', 'video'] as const)('paints over a sibling <%s> and under the clear Glass after it', (media) => {
		const { container } = render(DimMediaWrapper, { props: { media } });
		const box = container.querySelector('.media-box')!;
		const layer = box.querySelector('.glass-dim-layer')!;
		const glass = box.querySelector('.glass-surface')!;
		const mediaElement = box.querySelector(media)!;
		// Over the media: positioned at z-index 0, the media is in-flow and unpositioned.
		expect(zIndexOf(layer)).toBe('0');
		expect(getComputedStyle(mediaElement).position || 'static').toBe('static');
		// Under the Glass: both positioned at the same level, and the Glass comes later.
		expect(declarationsOf(componentRules(glassSource), ':where(.glass-surface)')?.position).toBe('relative');
		expect(layer.compareDocumentPosition(glass) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it('keeps z-index -1 in a container with no media element, so text in it stays on top', () => {
		const { container } = render(DimMediaWrapper, { props: { media: 'background' } });
		expect(zIndexOf(container.querySelector('.glass-dim-layer')!)).toBe('-1');
	});
});
