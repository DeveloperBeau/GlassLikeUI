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
 * media covered it and nothing was dimmed. The `media` prop raises it to
 * z-index 0. Off, the 1.10 layering holds, so a container with a background
 * image keeps its text and icons over the layer. jsdom does not paint, so the
 * stacking is worked out from the compiled CSS. The pixels are checked in
 * Chrome for the pull request.
 */

const dim = componentRules(dimSource);

/** The z-index a rendered dim layer gets from the compiled rules that match it. */
function zIndexOf(layer: Element): string {
	let z = '';
	for (const rule of dim) {
		if (rule.at !== null || !rule.declarations['z-index']) continue;
		if (layer.matches(unscoped(rule.selector).trim())) z = rule.declarations['z-index'];
	}
	return z;
}

describe('GlassDimLayer', () => {
	it('stays a full-size, click-through layer', () => {
		const d = declarationsOf(dim, '.glass-dim-layer')!;
		expect(d.position).toBe('absolute');
		expect(d.inset).toBe('0');
		expect(d['pointer-events']).toBe('none');
	});

	it('sniffs nothing: no :has() rule decides its layer', () => {
		expect(dim.some((rule) => rule.selector.includes(':has('))).toBe(false);
	});

	it.each(['img', 'video'] as const)('with media, paints over a sibling <%s> and under the clear Glass after it', (content) => {
		const { container } = render(DimMediaWrapper, { props: { content, media: true } });
		const box = container.querySelector('.media-box')!;
		const layer = box.querySelector('.glass-dim-layer')!;
		const glass = box.querySelector('.glass-surface')!;
		expect(layer).toHaveClass('over-media');
		// Over the media: positioned at z-index 0, while the media is in-flow.
		expect(zIndexOf(layer)).toBe('0');
		// Under the Glass: both positioned at the same level, and the Glass comes later.
		expect(declarationsOf(componentRules(glassSource), ':where(.glass-surface)')?.position).toBe('relative');
		expect(layer.compareDocumentPosition(glass) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it('without media, keeps z-index -1, so an icon child does not lift it over the text', () => {
		const { container } = render(DimMediaWrapper, { props: { content: 'background' } });
		const layer = container.querySelector('.glass-dim-layer')!;
		expect(container.querySelector('.media-box > svg')).not.toBeNull();
		expect(layer).not.toHaveClass('over-media');
		expect(zIndexOf(layer)).toBe('-1');
	});

	it('defaults to the 1.10 layering next to an img too', () => {
		const { container } = render(DimMediaWrapper, { props: { content: 'img' } });
		expect(zIndexOf(container.querySelector('.glass-dim-layer')!)).toBe('-1');
	});
});
