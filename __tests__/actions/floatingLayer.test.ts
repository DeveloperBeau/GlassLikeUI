import { describe, it, expect, afterEach, vi } from 'vitest';
import { needsTopLayer, watchInPlace } from '../../src/lib/actions/floatingLayer';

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

	describe('a Glass card, which lets go of its isolation while a panel floats inside', () => {
		/** A panel in a Glass card's content, the surface and content isolated as Glass draws them. */
		function panelInGlass(surfaceClass = 'glass-surface has-rim', surfaceStyle = 'position: relative; isolation: isolate'): HTMLElement {
			const surface = document.createElement('div');
			surface.className = surfaceClass;
			surface.setAttribute('style', surfaceStyle);
			const rim = document.createElement('span');
			rim.className = 'glass-rim';
			const content = document.createElement('div');
			content.className = 'glass-content';
			content.setAttribute('style', 'position: relative; isolation: isolate');
			const panel = document.createElement('div');
			content.appendChild(panel);
			surface.append(rim, content);
			document.body.appendChild(surface);
			return panel;
		}

		/**
		 * An engine that can or cannot release the isolation, which is a :has()
		 * rule, and that has popover, to move the panel to the top layer when
		 * the card needs its isolation back. jsdom has neither.
		 */
		function hasSupport(supported: boolean, popover = true) {
			vi.stubGlobal('CSS', { supports: (query: string) => supported && query === 'selector(:has(*))' });
			if (popover) {
				HTMLElement.prototype.showPopover = function (this: HTMLElement) {
					this.dataset.shown = 'true';
				};
			}
		}

		afterEach(() => {
			vi.unstubAllGlobals();
			Reflect.deleteProperty(HTMLElement.prototype, 'showPopover');
		});

		it('still lifts it where the engine has no popover, which a later move to the top layer would need', () => {
			hasSupport(true, false);
			expect(needsTopLayer(panelInGlass())).toBe(true);
		});

		it('reads whether the card may let go even once it has, as while the panel is open', () => {
			hasSupport(true);
			const panel = panelInGlass();
			const content = panel.parentElement!;
			content.style.isolation = 'auto';
			content.parentElement!.style.isolation = 'auto';
			expect(needsTopLayer(panel)).toBe(false);
			besidePanel(panel, 'position: absolute; z-index: -1');
			expect(needsTopLayer(panel)).toBe(true);
		});

		it('counts a z-index on an ancestor laid out by a flex box past display: contents', () => {
			hasSupport(true);
			const panel = panelInGlass();
			const content = panel.parentElement!;
			const wrapper = document.createElement('div');
			wrapper.setAttribute('style', 'display: contents');
			const item = document.createElement('div');
			item.setAttribute('style', 'z-index: 1');
			content.setAttribute('style', 'position: relative; isolation: isolate; display: flex');
			content.append(wrapper);
			wrapper.append(item);
			item.append(panel);
			expect(needsTopLayer(panel)).toBe(true);
			content.style.display = 'block';
			expect(needsTopLayer(panel)).toBe(false);
		});

		it('reads an element with display: contents as holding nothing', () => {
			hasSupport(true);
			const panel = panelInGlass();
			besidePanel(panel, 'display: contents; isolation: isolate', 'position: relative; z-index: 1');
			expect(needsTopLayer(panel)).toBe(true);
		});

		it.each([
			['a transform', 'transform: scale(1)'],
			['a clip-path', 'clip-path: inset(0)'],
			['isolation', 'isolation: isolate']
		])('reads %s as holding what is inside it', (_name, style) => {
			hasSupport(true);
			const panel = panelInGlass();
			besidePanel(panel, style, 'position: relative; z-index: 1');
			expect(needsTopLayer(panel)).toBe(false);
		});

		it('keeps the group once the card takes too long to read', () => {
			hasSupport(true);
			const panel = panelInGlass();
			besidePanel(panel, '');
			let t = 0;
			vi.spyOn(performance, 'now').mockImplementation(() => (t += 10));
			expect(needsTopLayer(panel)).toBe(true);
		});

		it('reads a glass content at the top of a shadow root, with no element parent', () => {
			hasSupport(true);
			const host = document.createElement('div');
			document.body.append(host);
			const content = document.createElement('div');
			content.className = 'glass-content';
			content.setAttribute('style', 'isolation: isolate');
			const panel = document.createElement('div');
			content.append(panel);
			host.attachShadow({ mode: 'open' }).append(content);
			expect(needsTopLayer(panel)).toBe(true);
		});

		describe('watchInPlace', () => {
			const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

			function floating(panel: HTMLElement) {
				panel.setAttribute('data-layer', 'page');
				return watchInPlace(panel);
			}

			it('moves the panel to the top layer when something added to the card needs its isolation', async () => {
				hasSupport(true);
				const panel = panelInGlass();
				const stop = floating(panel);
				besidePanel(panel, 'position: relative');
				await flush();
				expect(panel.dataset.layer).toBe('page');
				besidePanel(panel, 'position: absolute; z-index: -1');
				await flush();
				expect(panel.dataset.layer).toBe('top');
				expect(panel.getAttribute('popover')).toBe('manual');
				expect(panel.dataset.shown).toBe('true');
				stop();
			});

			it('also on a change of style or class, on a new style sheet, and on a change to the card itself', async () => {
				hasSupport(true);
				for (const change of [
					(panel: HTMLElement) => besidePanel(panel, '').setAttribute('style', 'mix-blend-mode: multiply'),
					(panel: HTMLElement) => {
						const style = document.createElement('style');
						style.textContent = '.panel-sibling:hover { position: relative; z-index: 2; }';
						besidePanel(panel, '').className = 'panel-sibling';
						return document.head.append(style);
					},
					(panel: HTMLElement) => panel.closest('.glass-surface')!.classList.add('is-interactive')
				]) {
					document.body.innerHTML = '';
					document.head.innerHTML = '';
					const panel = panelInGlass();
					const stop = floating(panel);
					change(panel);
					await flush();
					expect(panel.dataset.layer).toBe('top');
					stop();
				}
			});

			it('ignores changes inside the panel, and stops once the panel leaves the page or the page layer', async () => {
				hasSupport(true);
				const panel = panelInGlass();
				const stop = floating(panel);
				const item = document.createElement('div');
				panel.append(item);
				item.setAttribute('style', 'position: relative; z-index: 3');
				panel.style.top = '10px';
				await flush();
				expect(panel.dataset.layer).toBe('page');
				panel.remove();
				besidePanel(panelInGlass(), '');
				document.querySelector('.glass-content')!.append(document.createElement('i'));
				await flush();
				expect(panel.dataset.layer).toBe('page');
				stop();
			});

			it('stops when it no longer floats in place, and when stopped', async () => {
				hasSupport(true);
				let panel = panelInGlass();
				let stop = floating(panel);
				panel.setAttribute('data-layer', 'top');
				besidePanel(panel, 'position: absolute; z-index: -1');
				await flush();
				expect(panel.dataset.shown).toBeUndefined();
				stop();
				document.body.innerHTML = '';
				panel = panelInGlass();
				stop = floating(panel);
				stop();
				besidePanel(panel, 'position: absolute; z-index: -1');
				await flush();
				expect(panel.dataset.layer).toBe('page');
			});

			it('does nothing for a panel that is not in place, or not in a glass card', async () => {
				hasSupport(true);
				const panel = panelInGlass();
				panel.setAttribute('data-layer', 'top');
				watchInPlace(panel)();
				const loose = document.createElement('div');
				loose.setAttribute('data-layer', 'page');
				document.body.append(loose);
				const stop = watchInPlace(loose);
				document.body.append(document.createElement('i'));
				await flush();
				expect(loose.dataset.layer).toBe('page');
				stop();
				const plain = panelInGlass('glass-surface');
				plain.setAttribute('data-layer', 'page');
				watchInPlace(plain)();
			});

			it('sets up no observer for a panel not in place, or in an engine with none', () => {
				hasSupport(true);
				const made = vi.fn();
				const Real = window.MutationObserver;
				vi.stubGlobal(
					'MutationObserver',
					class extends Real {
						constructor(callback: MutationCallback) {
							super(callback);
							made();
						}
					}
				);
				const panel = panelInGlass();
				panel.setAttribute('data-layer', 'top');
				watchInPlace(panel)();
				expect(made).not.toHaveBeenCalled();
				panel.setAttribute('data-layer', 'page');
				watchInPlace(panel)();
				expect(made).toHaveBeenCalledTimes(1);
				vi.stubGlobal('MutationObserver', undefined);
				watchInPlace(panel)();
				expect(made).toHaveBeenCalledTimes(1);
			});

			it('runs no check for a change inside the panel alone, and one for a change beside it', async () => {
				hasSupport(true);
				const panel = panelInGlass();
				// Content that needs the isolation, there before the watch starts.
				besidePanel(panel, 'position: absolute; z-index: -1');
				const stop = floating(panel);
				panel.append(document.createElement('i'));
				await flush();
				expect(panel.dataset.layer).toBe('page');
				panel.append(document.createElement('i'));
				besidePanel(panel, '');
				await flush();
				expect(panel.dataset.layer).toBe('top');
				stop();
			});

			it('checks again for a new style sheet alone', async () => {
				hasSupport(true);
				const panel = panelInGlass();
				besidePanel(panel, '').className = 'later-hover';
				const stop = floating(panel);
				const style = document.createElement('style');
				style.textContent = '.later-hover:hover { position: relative; z-index: 2; }';
				document.head.append(style);
				await flush();
				expect(panel.dataset.layer).toBe('top');
				stop();
			});

			it('checks again for a change to an ancestor outside the card, such as a transform', async () => {
				hasSupport(true);
				const panel = panelInGlass();
				const outer = document.createElement('div');
				document.body.append(outer);
				outer.append(panel.closest('.glass-surface')!);
				const stop = floating(panel);
				outer.append(document.createElement('i'));
				await flush();
				expect(panel.dataset.layer).toBe('page');
				outer.style.transform = 'scale(1)';
				await flush();
				expect(panel.dataset.layer).toBe('top');
				stop();
			});

			it('stops observing once the panel has left the page', async () => {
				hasSupport(true);
				const panel = panelInGlass();
				const stop = floating(panel);
				const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
				panel.remove();
				await flush();
				expect(disconnect).toHaveBeenCalled();
				stop();
			});

			it('leaves the layer alone where the panel cannot be shown in the top layer', async () => {
				hasSupport(true);
				const panel = panelInGlass();
				const stop = floating(panel);
				Reflect.deleteProperty(HTMLElement.prototype, 'showPopover');
				besidePanel(panel, 'position: absolute; z-index: -1');
				await flush();
				expect(panel.dataset.layer).toBe('page');
				stop();
			});
		});

		it('keeps the panel in place, as the card stops isolating while it is open', () => {
			hasSupport(true);
			expect(needsTopLayer(panelInGlass())).toBe(false);
		});

		it('still lifts it where the engine has no :has(), so the card stays isolated', () => {
			hasSupport(false);
			expect(needsTopLayer(panelInGlass())).toBe(true);
			vi.stubGlobal('CSS', undefined);
			expect(needsTopLayer(panelInGlass())).toBe(true);
		});

		it('still lifts it from glass markup without the rim element, whose content stays isolated', () => {
			hasSupport(true);
			expect(needsTopLayer(panelInGlass('glass-surface'))).toBe(true);
		});

		it('lets only the Glass surface and its own content go, not any isolated wrapper', () => {
			hasSupport(true);
			const panel = panelInGlass();
			const wrapper = document.createElement('div');
			wrapper.className = 'glass-content';
			wrapper.setAttribute('style', 'isolation: isolate');
			panel.parentElement!.appendChild(wrapper);
			wrapper.appendChild(panel);
			expect(needsTopLayer(panel)).toBe(true);
		});

		/** Adds a child with the given style to the card content around the panel, beside it. */
		function besidePanel(panel: HTMLElement, style: string, inside = ''): HTMLElement {
			const content = panel.closest('.glass-content')!;
			const child = document.createElement('div');
			child.setAttribute('style', style);
			content.insertBefore(child, content.firstChild);
			if (!inside) return child;
			const inner = document.createElement('div');
			inner.setAttribute('style', inside);
			child.appendChild(inner);
			return inner;
		}

		it.each([
			['a negative z-index, which would drop behind the card', 'position: absolute; z-index: -1'],
			['a positive z-index, which would stack against the page', 'position: relative; z-index: 1'],
			['a blend mode, which would blend with the glass and the page', 'mix-blend-mode: difference']
		])('still lifts it where the content holds %s', (_name, style) => {
			hasSupport(true);
			const panel = panelInGlass();
			besidePanel(panel, style);
			expect(needsTopLayer(panel)).toBe(true);
		});

		it('looks for them however deep they are, past wrappers that do not stack', () => {
			hasSupport(true);
			const panel = panelInGlass();
			besidePanel(panel, 'padding: 4px', 'position: absolute; z-index: -1');
			expect(needsTopLayer(panel)).toBe(true);
		});

		it('counts a z-index on an unpositioned flex or grid item, and not on an unpositioned block', () => {
			hasSupport(true);
			let panel = panelInGlass();
			besidePanel(panel, 'display: flex', 'z-index: 2');
			expect(needsTopLayer(panel)).toBe(true);
			document.body.innerHTML = '';
			panel = panelInGlass();
			besidePanel(panel, 'display: block', 'z-index: 2');
			expect(needsTopLayer(panel)).toBe(false);
		});

		it('keeps it in place where those sit inside a stacking context of their own, or are at z-index 0', () => {
			hasSupport(true);
			const panel = panelInGlass();
			besidePanel(panel, 'isolation: isolate', 'position: absolute; z-index: -1');
			besidePanel(panel, 'opacity: 0.5', 'mix-blend-mode: multiply');
			besidePanel(panel, 'position: relative; z-index: 0');
			expect(needsTopLayer(panel)).toBe(false);
		});

		it('does not count what is inside the panel itself', () => {
			hasSupport(true);
			const panel = panelInGlass();
			const item = document.createElement('div');
			item.setAttribute('style', 'position: relative; z-index: 1; mix-blend-mode: multiply');
			panel.appendChild(item);
			expect(needsTopLayer(panel)).toBe(false);
		});

		it('still lifts it from an interactive card, which scales on hover and would then hold the panel', () => {
			hasSupport(true);
			expect(needsTopLayer(panelInGlass('glass-surface has-rim is-interactive'))).toBe(true);
		});

		it('still counts whatever else the card does: a z-index, a transform', () => {
			hasSupport(true);
			expect(needsTopLayer(panelInGlass(undefined, 'position: relative; isolation: isolate; z-index: 1'))).toBe(true);
			expect(needsTopLayer(panelInGlass(undefined, 'position: relative; isolation: isolate; transform: scale(1.01)'))).toBe(true);
		});
	});
});
