import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { tick, type Component } from 'svelte';

// The wrappers take different props; the table only passes them through.
type AnyWrapper = Component<Record<string, unknown>>;
import ButtonWrapper from '../wrappers/ButtonWrapper.svelte';
import IconButtonWrapper from '../wrappers/IconButtonWrapper.svelte';
import MenuWrapper from '../wrappers/MenuWrapper.svelte';
import NavigationLinkWrapper from '../wrappers/NavigationLinkWrapper.svelte';
import SegmentedControlWrapper from '../wrappers/SegmentedControlWrapper.svelte';
import SliderWrapper from '../wrappers/SliderWrapper.svelte';
import TabViewWrapper from '../wrappers/TabViewWrapper.svelte';
import ToggleWrapper from '../wrappers/ToggleWrapper.svelte';
import * as lib from '../../src/lib';

/** Each part measures its ring on focus, on the element that draws it. */

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe.each<[string, AnyWrapper, Record<string, unknown>, string, string]>([
	['Button', ButtonWrapper as unknown as AnyWrapper, { text: 'b' }, '.button', '.button'],
	['link Button', ButtonWrapper as unknown as AnyWrapper, { text: 'b', href: '#a' }, '.button', '.button'],
	['IconButton', IconButtonWrapper as unknown as AnyWrapper, {}, '.icon-button', '.icon-button'],
	['Menu trigger', MenuWrapper as unknown as AnyWrapper, {}, '.glass-menu-trigger', '.glass-menu-trigger'],
	['NavigationLink', NavigationLinkWrapper as unknown as AnyWrapper, {}, '.navigation-link', '.navigation-link'],
	['SegmentedControl segment', SegmentedControlWrapper as unknown as AnyWrapper, {}, '.segmented-item', '.segmented-item'],
	['Slider', SliderWrapper as unknown as AnyWrapper, {}, '.slider-input', '.slider-knob'],
	['TabView item', TabViewWrapper as unknown as AnyWrapper, {}, '.tab-item', '.tab-item'],
	['Toggle', ToggleWrapper as unknown as AnyWrapper, {}, '.toggle-input', '.toggle-track']
])('%s', (_name, component, props, focused, drawn) => {
	it('marks the ring inset when it would be clipped', async () => {
		vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
			callback(0);
			return 1;
		});
		const { container } = render(component, { props });
		await tick();
		const part = container.querySelector<HTMLElement>(focused)!;
		const ring = container.querySelector<HTMLElement>(drawn)!;
		const real = window.getComputedStyle.bind(window);
		vi.spyOn(window, 'getComputedStyle').mockImplementation((element) =>
			element === ring
				? ({ outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '2px' } as CSSStyleDeclaration)
				: element === ring.parentElement
					? ({ overflowX: 'hidden', overflowY: 'hidden' } as CSSStyleDeclaration)
					: real(element)
		);
		Object.defineProperty(ring.parentElement!, 'clientWidth', { value: 1, configurable: true });
		part.focus();
		expect(ring).toHaveAttribute('data-focus-ring', 'inset');
	});
});

describe('the public surface', () => {
	it('keeps the ring measuring internal', () => {
		const surface: Record<string, unknown> = lib;
		expect(surface.fitFocusRing).toBeUndefined();
		expect(surface.isRingClipped).toBeUndefined();
	});
});
