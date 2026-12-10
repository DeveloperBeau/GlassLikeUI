import { describe, it, expect, afterEach, vi } from 'vitest';
import { needsTopLayer } from '../../src/lib/actions/floatingLayer';

/** A panel inside a chain of wrappers, outermost first, each with the given inline style. */
function panelIn(...styles: string[]): HTMLElement {
	let parent: HTMLElement = document.body;
	for (const style of styles) {
		const wrapper = document.createElement('div');
		wrapper.setAttribute('style', style);
		parent.appendChild(wrapper);
		parent = wrapper;
	}
	const panel = document.createElement('div');
	parent.appendChild(panel);
	return panel;
}

afterEach(() => {
	document.body.innerHTML = '';
	document.body.removeAttribute('style');
	document.documentElement.removeAttribute('style');
});

describe('needsTopLayer', () => {
	it('keeps a panel in place where nothing around it would clip, move or cover it', () => {
		expect(needsTopLayer(panelIn('position: relative', 'display: flex', 'padding: 8px'))).toBe(false);
	});

	it('keeps a panel in place inside a container that only clips overflow', () => {
		// A fixed panel is clipped by overflow only through an ancestor that holds
		// fixed descendants, which is counted on its own.
		for (const overflow of ['hidden', 'clip', 'auto', 'scroll']) {
			expect(needsTopLayer(panelIn(`overflow: ${overflow}`))).toBe(false);
			expect(needsTopLayer(panelIn(`overflow-x: ${overflow}`))).toBe(false);
			expect(needsTopLayer(panelIn(`overflow-y: ${overflow}`))).toBe(false);
		}
	});

	it.each([
		['transform', 'transform: translateZ(0)'],
		['translate', 'translate: 10px'],
		['rotate', 'rotate: 1deg'],
		['scale', 'scale: 1.01'],
		['perspective', 'perspective: 100px'],
		['filter', 'filter: blur(1px)'],
		['backdrop-filter', 'backdrop-filter: blur(4px)'],
		['will-change: transform', 'will-change: transform'],
		['will-change: filter', 'will-change: scroll-position, filter'],
		['will-change: backdrop-filter', 'will-change: backdrop-filter'],
		['will-change: translate', 'will-change: translate'],
		['will-change: rotate', 'will-change: rotate'],
		['will-change: scale', 'will-change: scale'],
		['will-change: perspective', 'will-change: perspective'],
		['will-change: -webkit-backdrop-filter', 'will-change: -webkit-backdrop-filter'],
		['will-change: contain', 'will-change: contain'],
		['contain: size paint', 'contain: size paint'],
		['contain: paint', 'contain: paint'],
		['contain: layout', 'contain: layout'],
		['contain: strict', 'contain: strict'],
		['contain: content', 'contain: content'],
		['container-type', 'container-type: inline-size'],
		['content-visibility: auto', 'content-visibility: auto'],
		['content-visibility: hidden', 'content-visibility: hidden']
	])('lifts a panel whose ancestor holds fixed descendants: %s', (_name, style) => {
		expect(needsTopLayer(panelIn(style))).toBe(true);
	});

	it.each([
		['clip-path', 'clip-path: inset(0)'],
		['mask-image', 'mask-image: linear-gradient(black, transparent)']
	])('lifts a panel whose ancestor clips everything inside it: %s', (_name, style) => {
		expect(needsTopLayer(panelIn(style))).toBe(true);
	});

	it.each([
		['opacity under 1', 'opacity: 0.99'],
		['isolation', 'isolation: isolate'],
		['mix-blend-mode', 'mix-blend-mode: multiply'],
		['a positioned z-index', 'position: relative; z-index: 1'],
		['position: fixed', 'position: fixed'],
		['position: sticky', 'position: sticky'],
		['will-change: opacity', 'will-change: opacity'],
		['will-change: isolation', 'will-change: transform-origin, isolation'],
		['will-change: mix-blend-mode', 'will-change: mix-blend-mode'],
		['view-transition-name', 'view-transition-name: card']
	])('lifts a panel whose ancestor stacks apart, so later content could cover it: %s', (_name, style) => {
		expect(needsTopLayer(panelIn(style))).toBe(true);
	});

	it('lifts a panel in a flex or grid item with a z-index, which stacks apart unpositioned', () => {
		expect(needsTopLayer(panelIn('display: flex', 'z-index: 1'))).toBe(true);
		expect(needsTopLayer(panelIn('display: grid', 'z-index: 1'))).toBe(true);
		expect(needsTopLayer(panelIn('display: block', 'z-index: 1'))).toBe(false);
	});

	it('does not count what does nothing: none values, full opacity, a normal blend, an unpositioned z-index', () => {
		const style = [
			'transform: none',
			'filter: none',
			'clip-path: none',
			'will-change: scroll-position',
			'contain: size',
			'container-type: normal',
			'content-visibility: visible',
			'opacity: 1',
			'mix-blend-mode: normal',
			'isolation: auto',
			'z-index: 3'
		].join('; ');
		expect(needsTopLayer(panelIn(style))).toBe(false);
	});

	it('finds the cause however far up it is', () => {
		expect(needsTopLayer(panelIn('transform: scale(1)', 'padding: 4px', 'margin: 2px', 'display: block'))).toBe(true);
	});

	it('reads only the ancestors, not the panel itself', () => {
		const panel = panelIn('padding: 4px');
		panel.setAttribute('style', 'position: fixed; z-index: 200; backdrop-filter: blur(4px)');
		expect(needsTopLayer(panel)).toBe(false);
	});

	it('counts the body and root only for what holds fixed descendants or clips', () => {
		document.body.setAttribute('style', 'overflow-x: hidden; opacity: 0.9; position: relative; z-index: 1');
		document.documentElement.setAttribute('style', 'isolation: isolate');
		expect(needsTopLayer(panelIn('padding: 4px'))).toBe(false);
		document.body.setAttribute('style', 'transform: translateX(0)');
		expect(needsTopLayer(panelIn('padding: 4px'))).toBe(true);
		document.body.removeAttribute('style');
		document.documentElement.setAttribute('style', 'filter: grayscale(1)');
		expect(needsTopLayer(panelIn('padding: 4px'))).toBe(true);
	});

	it('looks past a shadow root to its host', () => {
		const host = panelIn('transform: translateZ(0)');
		const root = host.attachShadow({ mode: 'open' });
		const panel = document.createElement('div');
		root.appendChild(panel);
		expect(needsTopLayer(panel)).toBe(true);
	});

	it('walks a slotted panel through the slot it is shown in, not its light DOM parent', () => {
		const host = panelIn('padding: 1px').parentElement!;
		host.firstElementChild!.remove();
		const root = host.attachShadow({ mode: 'open' });
		root.innerHTML = '<div style="transform: translateZ(0)"><slot></slot></div>';
		const panel = document.createElement('div');
		host.appendChild(panel);
		expect(panel.assignedSlot).not.toBeNull();
		expect(needsTopLayer(panel)).toBe(true);
		root.innerHTML = '<div style="padding: 2px"><slot></slot></div>';
		expect(needsTopLayer(panel)).toBe(false);
	});

	it('keeps a detached panel in place', () => {
		expect(needsTopLayer(document.createElement('div'))).toBe(false);
	});
});

describe('needsTopLayer, with what jsdom cannot compute', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		document.body.innerHTML = '';
	});

	/** Makes one wrapper's computed style read as given, through getPropertyValue only. */
	function withProperty(name: string, value: string) {
		const panel = panelIn('padding: 1px');
		const wrapper = panel.parentElement!;
		const real = window.getComputedStyle.bind(window);
		vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => {
			const style = real(el, pseudo);
			if (el !== wrapper) return style;
			return new Proxy(style, {
				get(target, key) {
					if (key === 'getPropertyValue') return (n: string) => (n === name ? value : target.getPropertyValue(n));
					const v = Reflect.get(target, key);
					return typeof v === 'function' ? v.bind(target) : v;
				}
			});
		});
		return panel;
	}

	it('reads the prefixed backdrop filter, which holds fixed descendants', () => {
		expect(needsTopLayer(withProperty('-webkit-backdrop-filter', 'blur(4px)'))).toBe(true);
	});

	it('reads view-transition-name where the engine has no property for it', () => {
		expect(needsTopLayer(withProperty('view-transition-name', 'card'))).toBe(true);
	});

	it('reads the prefixed mask, which clips', () => {
		expect(needsTopLayer(withProperty('-webkit-mask-image', 'linear-gradient(black, transparent)'))).toBe(true);
	});

	it('looks past a modal dialog or an open popover, which the page cannot cover', () => {
		for (const selector of [':modal', ':popover-open']) {
			const panel = panelIn('position: fixed');
			const layer = panel.parentElement!;
			const real = Element.prototype.matches;
			const spy = vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, s: string) {
				if (s === ':modal' || s === ':popover-open') return this === layer && s === selector;
				return real.call(this, s);
			});
			expect(needsTopLayer(panel)).toBe(false);
			spy.mockRestore();
			document.body.innerHTML = '';
		}
	});

	it('still counts what clips or moves a panel inside a modal dialog', () => {
		const panel = panelIn('position: fixed; transform: translateZ(0)');
		const layer = panel.parentElement!;
		const real = Element.prototype.matches;
		vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, s: string) {
			if (s === ':modal') return this === layer;
			return real.call(this, s);
		});
		expect(needsTopLayer(panel)).toBe(true);
	});

	it('treats a stacking context as one where the engine cannot parse the top layer selectors', () => {
		const panel = panelIn('position: fixed');
		const real = Element.prototype.matches;
		vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, s: string) {
			if (s === ':modal' || s === ':popover-open') throw new SyntaxError('unknown pseudo-class');
			return real.call(this, s);
		});
		expect(needsTopLayer(panel)).toBe(true);
	});

	it('keeps a panel in a document with no window in place', () => {
		const doc = document.implementation.createHTMLDocument('');
		const wrapper = doc.createElement('div');
		wrapper.setAttribute('style', 'transform: translateZ(0)');
		const panel = doc.createElement('div');
		wrapper.appendChild(panel);
		doc.body.appendChild(wrapper);
		expect(needsTopLayer(panel)).toBe(false);
	});

	describe('a Glass card, which isolates unless it opts in with floatInPlace', () => {
		/** A Glass card as Glass draws it: surface and content isolated, a rim element before the content. */
		function glassCard(parent: Element, surfaceClass = 'glass-surface has-rim', optIn = true, surfaceStyle = 'position: relative; isolation: isolate'): HTMLElement {
			const surface = document.createElement('div');
			surface.className = surfaceClass;
			surface.setAttribute('style', surfaceStyle);
			if (optIn) surface.setAttribute('data-float-in-place', '');
			const rim = document.createElement('span');
			rim.className = 'glass-rim';
			const content = document.createElement('div');
			content.className = 'glass-content';
			content.setAttribute('style', 'position: relative; isolation: isolate');
			surface.append(rim, content);
			parent.appendChild(surface);
			return content;
		}

		function panelIn(content: Element): HTMLElement {
			const panel = document.createElement('div');
			content.appendChild(panel);
			return panel;
		}

		/** An engine that can or cannot release the isolation, which is a :has() rule. jsdom has no CSS.supports. */
		function hasSupport(supported: boolean) {
			vi.stubGlobal('CSS', { supports: (query: string) => supported && query === 'selector(:has(*))' });
		}

		afterEach(() => {
			vi.unstubAllGlobals();
		});

		it('keeps the panel in place in a card that opts in', () => {
			hasSupport(true);
			expect(needsTopLayer(panelIn(glassCard(document.body)))).toBe(false);
		});

		it('lifts it from a card that does not opt in, as in 1.15.0', () => {
			hasSupport(true);
			expect(needsTopLayer(panelIn(glassCard(document.body, undefined, false)))).toBe(true);
		});

		it('lifts it where the engine has no :has(), or no CSS.supports, so the card stays isolated', () => {
			hasSupport(false);
			expect(needsTopLayer(panelIn(glassCard(document.body)))).toBe(true);
			vi.stubGlobal('CSS', undefined);
			expect(needsTopLayer(panelIn(glassCard(document.body)))).toBe(true);
			vi.stubGlobal('CSS', {});
			expect(needsTopLayer(panelIn(glassCard(document.body)))).toBe(true);
		});

		it('lifts it from an interactive card, which scales on hover and would then hold the panel', () => {
			hasSupport(true);
			expect(needsTopLayer(panelIn(glassCard(document.body, 'glass-surface has-rim is-interactive')))).toBe(true);
		});

		it('lifts it from glass markup without the rim element, whose content stays at z-index 2', () => {
			hasSupport(true);
			expect(needsTopLayer(panelIn(glassCard(document.body, 'glass-surface')))).toBe(true);
		});

		it('still counts whatever else the card does: a z-index, a transform, a clip', () => {
			hasSupport(true);
			for (const style of [
				'position: relative; isolation: isolate; z-index: 1',
				'position: relative; isolation: isolate; transform: scale(1.01)',
				'position: relative; isolation: isolate; clip-path: inset(0)'
			]) {
				expect(needsTopLayer(panelIn(glassCard(document.body, undefined, true, style))), style).toBe(true);
			}
		});

		it('lets only the opted-in surface and its own content go, not another isolated element', () => {
			hasSupport(true);
			const content = glassCard(document.body);
			const wrapper = document.createElement('div');
			wrapper.className = 'glass-content';
			wrapper.setAttribute('style', 'isolation: isolate');
			content.appendChild(wrapper);
			expect(needsTopLayer(panelIn(wrapper))).toBe(true);
			const loose = document.createElement('div');
			loose.className = 'glass-content';
			loose.setAttribute('style', 'isolation: isolate');
			document.body.append(loose);
			expect(needsTopLayer(panelIn(loose))).toBe(true);
		});

		it('needs every card around the panel to opt in', () => {
			hasSupport(true);
			const outerIn = glassCard(document.body);
			expect(needsTopLayer(panelIn(glassCard(outerIn)))).toBe(false);
			const outerOut = glassCard(document.body, undefined, false);
			expect(needsTopLayer(panelIn(glassCard(outerOut)))).toBe(true);
			const outerIn2 = glassCard(document.body);
			expect(needsTopLayer(panelIn(glassCard(outerIn2, undefined, false)))).toBe(true);
		});

		it('reads a glass content at the top of a shadow root, with no element parent, as not opted in', () => {
			hasSupport(true);
			const host = document.createElement('div');
			document.body.append(host);
			const content = document.createElement('div');
			content.className = 'glass-content';
			content.setAttribute('style', 'isolation: isolate');
			host.attachShadow({ mode: 'open' }).append(content);
			expect(needsTopLayer(panelIn(content))).toBe(true);
		});
	});
});
