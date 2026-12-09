import { describe, it, expect, afterEach, vi } from 'vitest';
import {
	WALK_LIMIT,
	WALK_MS,
	freed,
	freedProperties,
	layoutParent,
	leavesGroup,
	leavingStyle,
	needsOwnGroup,
	plainSelector,
	riskyStyle,
	splitList,
	type CardReader
} from '../../src/lib/actions/cardIsolation';

/** A declaration block with the given authored values. */
function declared(values: Record<string, string>): CSSStyleDeclaration {
	return { getPropertyValue: (property: string) => values[property] ?? '' } as CSSStyleDeclaration;
}

/** A reader over jsdom's computed style, holding at isolation, opacity under 1 or a transform. */
function reader(clock: () => number = () => 0): CardReader {
	return {
		view: window,
		parentOf: (el) => el.assignedSlot ?? el.parentElement ?? ((el.parentNode as ShadowRoot | null)?.host ?? null),
		holds: (style) => style.isolation === 'isolate' || Number.parseFloat(style.opacity) < 1 || (!!style.transform && style.transform !== 'none'),
		now: clock
	};
}

/** A card content with a panel inside, and the given markup beside the panel. */
function card(markup = ''): { content: HTMLElement; panel: HTMLElement } {
	const content = document.createElement('div');
	content.className = 'glass-content';
	content.innerHTML = `${markup}<div class="menu"><div class="panel"></div></div>`;
	document.body.append(content);
	return { content, panel: content.querySelector<HTMLElement>('.panel')! };
}

function rule(css: string) {
	const style = document.createElement('style');
	style.textContent = css;
	document.head.append(style);
}

afterEach(() => {
	document.body.innerHTML = '';
	document.head.innerHTML = '';
	vi.restoreAllMocks();
});

describe('plainSelector', () => {
	it.each([
		['.a .b', '.a .b', false, false],
		['.a:hover', '.a:is(*)', true, false],
		['.a:HOVER > .b', '.a:is(*) > .b', true, false],
		['.a:focus-visible .b:active', '.a:is(*) .b:is(*)', true, false],
		['.a:state(open)', '.a:is(*)', true, false],
		['.a::after', '.a', false, true],
		['.a:hover::before', '.a:is(*)', true, true],
		['.a:after', '.a', false, true],
		['.a::part(x):hover', '.a:is(*)', true, true],
		['.a:not(.b)', '.a:not(.b)', false, false],
		['.a:not(:hover)', '.a:is(*)', true, false],
		['.a:not(.b, :focus)', '.a:is(*)', true, false],
		['.a:is(.b:hover)', '.a:is(.b:is(*))', true, false],
		['.a:has(> :checked)', '.a:has(> :is(*))', true, false],
		['.a:where(::before)', '.a:where(*)', true, false],
		['.a:nth-child(2n + 1):first-child', '.a:nth-child(2n + 1):first-child', false, false],
		['.a:lang(en):dir(rtl)', '.a:lang(en):dir(rtl)', false, false],
		['.hover\\:x:hover', '.hover\\:x:is(*)', true, false],
		['[title=":hover"]', '[title=":hover"]', false, false],
		["[title=':hover']:hover", "[title=':hover']:is(*)", true, false],
		['[title=":hover', '[title=":hover', false, false],
		['.a:hover(', '.a:is(*)', true, false],
		['.a:is(.b:not(.c)):hover', '.a:is(.b:not(.c)):is(*)', true, false],
		['.a:nth-child(2n of .b:hover)', '.a:nth-child(2n of .b:is(*))', true, false],
		['.a:nth-child()', '.a:nth-child(*)', true, false],
		['.a:not()', '.a:is(*)', true, false],
		['.a:first-line', '.a', false, true],
		['.a:first-letter', '.a', false, true],
		['.a:before', '.a', false, true]
	])('%s reads as %s', (selector, plain, stateful, pseudo) => {
		expect(plainSelector(selector)).toEqual({ selector: plain, stateful, pseudo });
	});

	it.each([
		'root',
		'first-child',
		'last-child',
		'only-child',
		'first-of-type',
		'last-of-type',
		'only-of-type',
		'empty',
		'scope',
		'host',
		'defined'
	])('keeps :%s, which holds whatever the state', (name) => {
		expect(plainSelector(`.a:${name}`)).toEqual({ selector: `.a:${name}`, stateful: false, pseudo: false });
	});

	it.each([
		'nth-child(2)',
		'nth-last-child(2)',
		'nth-of-type(2)',
		'nth-last-of-type(2)',
		'not(.b)',
		'is(.b)',
		'where(.b)',
		'has(.b)',
		'lang(en)',
		'dir(ltr)',
		'host(.b)',
		'host-context(.b)'
	])('keeps :%s, which holds whatever the state', (name) => {
		expect(plainSelector(`.a:${name}`)).toEqual({ selector: `.a:${name}`, stateful: false, pseudo: false });
	});

	it('gives null where nothing is left to match with', () => {
		expect(plainSelector('::after')).toBeNull();
		expect(plainSelector('  ')).toBeNull();
	});
});

describe('splitList', () => {
	it('splits at top level commas only', () => {
		expect(splitList('.a, .b:is(.c, .d), [x=","], .e\\,f, .g')).toEqual(['.a', '.b:is(.c, .d)', '[x=","]', '.e\\,f', '.g']);
		expect(splitList(" .a ,, [y=','] ")).toEqual(['.a', "[y=',']"]);
		expect(splitList(`[x="a,b"], .c`)).toEqual(['[x="a,b"]', '.c']);
		expect(splitList(`[x="a'"], [y='b"'], .c`)).toEqual([`[x="a'"]`, `[y='b"']`, '.c']);
	});
});

describe('the declarations a rule in a state sets', () => {
	it.each([
		[{ 'z-index': '2' }, true],
		[{ 'z-index': '-1' }, true],
		[{ 'z-index': 'var(--z)' }, true],
		[{ 'z-index': 'inherit' }, true],
		[{ 'z-index': '0' }, false],
		[{ 'z-index': 'auto' }, false],
		[{ 'mix-blend-mode': 'multiply' }, true],
		[{ 'mix-blend-mode': 'normal' }, false],
		[{ display: 'block' }, true],
		[{ display: 'none' }, false],
		[{ position: 'relative' }, true],
		[{ position: 'static' }, false],
		[{ content: "''" }, true],
		[{ content: 'none' }, false],
		[{ content: 'normal' }, false],
		[{ animation: 'var(--a)' }, true],
		[{ 'animation-name': 'unrelated' }, false],
		[{ color: 'red' }, false]
	])('%o takes something out of its group: %s', (values, expected) => {
		expect(leavingStyle(declared(values))).toBe(expected);
	});

	it('reads only the whole word as a CSS-wide keyword', () => {
		expect(leavingStyle(declared({ 'animation-name': 'my-inherit' }))).toBe(false);
		expect(leavingStyle(declared({ 'animation-name': 'inherit-x' }))).toBe(false);
		expect(leavingStyle(declared({ 'animation-name': 'revert-layer' }))).toBe(true);
		expect(leavingStyle(declared({ 'animation-name': 'unset' }))).toBe(true);
		expect(leavingStyle(declared({ 'animation-name': 'initial' }))).toBe(true);
	});

	it('counts an animation only of risky keyframes', () => {
		expect(leavingStyle(declared({ animation: '1s ease spin' }), new Set(['spin']))).toBe(true);
		expect(leavingStyle(declared({ 'animation-name': 'fade, spin' }), new Set(['spin']))).toBe(true);
		expect(leavingStyle(declared({ animation: '1s ease fade' }), new Set(['spin']))).toBe(false);
	});

	it('lists the stacking contexts a rule turns off, or may', () => {
		expect(freedProperties(declared({ isolation: 'auto', opacity: '1', transform: 'none', scale: 'var(--s)' }))).toEqual([
			'isolation',
			'opacity',
			'transform',
			'scale'
		]);
		expect(freedProperties(declared({ opacity: '1.5', 'will-change': 'auto', contain: 'none', 'container-type': 'normal', 'content-visibility': 'visible' }))).toEqual([
			'opacity',
			'will-change',
			'contain',
			'container-type',
			'content-visibility'
		]);
		expect(freedProperties(declared({ isolation: 'isolate', opacity: '0.5', transform: 'scale(2)', scale: '0.97', filter: 'blur(1px)' }))).toEqual([]);
	});

	it.each([
		['isolation', 'auto', 'isolate'],
		['opacity', '1', '0.5'],
		['will-change', 'auto', 'opacity'],
		['contain', 'none', 'paint'],
		['container-type', 'normal', 'size'],
		['content-visibility', 'visible', 'auto'],
		['transform', 'none', 'scale(2)'],
		['translate', 'none', '1px'],
		['rotate', 'none', '1deg'],
		['scale', 'none', '2'],
		['perspective', 'none', '10px'],
		['filter', 'none', 'blur(1px)'],
		['backdrop-filter', 'none', 'blur(1px)'],
		['-webkit-backdrop-filter', 'none', 'blur(1px)'],
		['clip-path', 'none', 'inset(0)'],
		['mask', 'none', 'url(#m)'],
		['mask-image', 'none', 'url(#m)'],
		['-webkit-mask-image', 'none', 'url(#m)']
	])('frees %s at %s, not at %s', (property, off, on) => {
		expect(freedProperties(declared({ [property]: off }))).toEqual([property]);
		expect(freedProperties(declared({ [property]: on }))).toEqual([]);
		expect(freed(declared({ [property]: on }), [property]).getPropertyValue(property)).toBe(off);
	});

	it('is risky for either', () => {
		expect(riskyStyle(declared({ isolation: 'auto' }))).toBe(true);
		expect(riskyStyle(declared({ 'z-index': '1' }))).toBe(true);
		expect(riskyStyle(declared({ color: 'red', scale: '0.97' }))).toBe(false);
	});
});

describe('freed', () => {
	it('reads the turned off properties as off, by name and through getPropertyValue, and the rest as they are', () => {
		const style = declared({ isolation: 'isolate', transform: 'scale(2)', color: 'red', '-webkit-backdrop-filter': 'blur(2px)' }) as CSSStyleDeclaration & Record<string, unknown>;
		Object.assign(style, { isolation: 'isolate', transform: 'scale(2)', webkitBackdropFilter: 'blur(2px)', color: 'red' });
		const off = freed(style, ['isolation', '-webkit-backdrop-filter']) as CSSStyleDeclaration & Record<string, unknown>;
		expect(off.isolation).toBe('auto');
		expect(off.webkitBackdropFilter).toBe('none');
		expect(off.getPropertyValue('isolation')).toBe('auto');
		expect(off.getPropertyValue('-webkit-backdrop-filter')).toBe('none');
		expect(off.transform).toBe('scale(2)');
		expect(off.getPropertyValue('color')).toBe('red');
		// A method of the style still runs against the style itself.
		const real = getComputedStyle(document.body);
		expect(freed(real, []).getPropertyValue('display')).toBe(real.getPropertyValue('display'));
		expect(typeof freed(real, ['isolation']).item).toBe('function');
		expect(freed(real, ['isolation']).item(0)).toBe(real.item(0));
		// A symbol key reads through.
		expect(Object.prototype.toString.call(freed(real, ['isolation']))).toBe(Object.prototype.toString.call(real));
	});

	it('maps a vendor property by its camelCase name', () => {
		const style = { webkitMaskImage: 'url(#m)', maskWebkit: 'x', getPropertyValue: () => '' } as unknown as CSSStyleDeclaration & Record<string, unknown>;
		const off = freed(style, ['-webkit-mask-image']) as CSSStyleDeclaration & Record<string, unknown>;
		expect(off.webkitMaskImage).toBe('none');
		// Only a leading webkit is the vendor prefix.
		expect(off.maskWebkit).toBe('x');
	});
});

describe('layoutParent and leavesGroup', () => {
	it('finds the box that lays an element out past display: contents and slots', () => {
		const host = document.createElement('div');
		host.setAttribute('style', 'display: flex');
		const contents = document.createElement('div');
		contents.setAttribute('style', 'display: contents');
		const item = document.createElement('span');
		contents.append(item);
		host.append(contents);
		document.body.append(host);
		expect(layoutParent(item, false, reader())).toBe(host);
		expect(layoutParent(contents, true, reader())).toBe(host);
		expect(layoutParent(host, true, reader())).toBe(host);
	});

	it('counts a z-index on an item of a flex or grid box, past display: contents, and when there is no box at all', () => {
		const flex = document.createElement('div');
		flex.setAttribute('style', 'display: grid');
		flex.innerHTML = '<div style="display: contents"><span style="z-index: 1"></span></div>';
		document.body.append(flex);
		const item = flex.querySelector('span')!;
		expect(leavesGroup(getComputedStyle(item), item, false, reader())).toBe(true);
		const lone = document.createElement('span');
		lone.setAttribute('style', 'z-index: 1');
		expect(leavesGroup(getComputedStyle(lone), lone, false, reader())).toBe(true);
		const block = document.createElement('div');
		block.innerHTML = '<span style="z-index: 1"></span>';
		document.body.append(block);
		const inBlock = block.querySelector('span')!;
		expect(leavesGroup(getComputedStyle(inBlock), inBlock, false, reader())).toBe(false);
	});

	it('does not count an element with display: contents, which has no box, but counts its pseudo-element', () => {
		const el = document.createElement('div');
		el.setAttribute('style', 'display: contents; position: relative; z-index: 1; mix-blend-mode: multiply');
		document.body.append(el);
		expect(leavesGroup(getComputedStyle(el), el, false, reader())).toBe(false);
		expect(leavesGroup(declared({}) as CSSStyleDeclaration, el, true, reader())).toBe(false);
		expect(leavesGroup({ mixBlendMode: 'screen', getPropertyValue: () => '' } as unknown as CSSStyleDeclaration, el, true, reader())).toBe(true);
	});

	it('counts z-index 0 and auto as staying in the group', () => {
		for (const z of ['0', 'auto', '']) {
			expect(leavesGroup({ zIndex: z, position: 'relative' } as unknown as CSSStyleDeclaration, document.body, false, reader())).toBe(false);
		}
		expect(leavesGroup({ zIndex: '-1', position: 'absolute' } as unknown as CSSStyleDeclaration, document.body, false, reader())).toBe(true);
	});
});

describe('needsOwnGroup', () => {
	it('lets a card with nothing that needs the group go', () => {
		const { content, panel } = card('<p>Text</p><div style="position: relative">Box</div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it.each([
		['a negative z-index', '<div style="position: absolute; z-index: -1"></div>'],
		['a positive z-index, nested deep', '<div><div><span style="position: relative; z-index: 2"></span></div></div>'],
		['a blend mode', '<div style="mix-blend-mode: difference"></div>'],
		['a custom element with no open shadow root', '<x-part></x-part>']
	])('keeps the group for %s', (_name, markup) => {
		const { content, panel } = card(markup);
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('skips what a stacking context holds, what is inside the panel, and a display: none subtree', () => {
		const { content, panel } = card(
			'<div style="isolation: isolate"><span style="position: relative; z-index: 2"></span></div>' +
				'<div style="display: none"><span style="position: relative; z-index: 2"></span></div>'
		);
		panel.innerHTML = '<span style="position: relative; z-index: 2; mix-blend-mode: multiply"></span>';
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it('walks into a holder on the way to the panel', () => {
		const { content, panel } = card();
		const menu = panel.parentElement!;
		menu.setAttribute('style', 'isolation: isolate');
		menu.insertAdjacentHTML('afterbegin', '<span style="position: relative; z-index: 2"></span>');
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('reads an open shadow root, and keeps the group for what is in it', () => {
		const { content, panel } = card('<div class="host"></div>');
		const shadow = content.querySelector('.host')!.attachShadow({ mode: 'open' });
		Object.defineProperty(shadow, 'styleSheets', { value: [] });
		shadow.innerHTML = '<span style="position: absolute; z-index: -1"></span>';
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
		shadow.innerHTML = '<span></span>';
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it('keeps the group where the sheets of an open shadow root cannot be listed', () => {
		const { content, panel } = card('<div class="host"></div>');
		content.querySelector('.host')!.attachShadow({ mode: 'open' });
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('reads ::before and ::after that draw', () => {
		const { content, panel } = card('<div class="x"></div>');
		const x = content.querySelector('.x')!;
		const real = window.getComputedStyle.bind(window);
		vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
			if (el === x && pseudo === '::after') return { content: '""', zIndex: '-1', position: 'absolute', display: 'block', animationName: 'none' } as unknown as CSSStyleDeclaration;
			if (el === x && pseudo === '::before') return { content: 'none', zIndex: '-1', position: 'absolute', display: 'block', animationName: 'none' } as unknown as CSSStyleDeclaration;
			return real(el, pseudo);
		});
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	/** Mocks the ::before and ::after of an element with the given computed styles. */
	function pseudos(el: Element, before: Record<string, string>, after: Record<string, string>) {
		const real = window.getComputedStyle.bind(window);
		const base = { content: 'none', zIndex: 'auto', position: 'static', display: 'block', mixBlendMode: 'normal', animationName: 'none' };
		vi.spyOn(window, 'getComputedStyle').mockImplementation((target, pseudo) => {
			if (target === el && pseudo === '::before') return { ...base, ...before } as unknown as CSSStyleDeclaration;
			if (target === el && pseudo === '::after') return { ...base, ...after } as unknown as CSSStyleDeclaration;
			return real(target, pseudo);
		});
	}

	it('reads ::before on its own', () => {
		const { content, panel } = card('<div class="x"></div>');
		pseudos(content.querySelector('.x')!, { content: '""', zIndex: '1', position: 'relative' }, {});
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('lets go for a pseudo-element that draws but stays in the group', () => {
		const { content, panel } = card('<div class="x"></div>');
		pseudos(content.querySelector('.x')!, { content: '""', position: 'absolute' }, { content: '""', zIndex: '0', position: 'absolute' });
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it('lays a pseudo-element out in its own element: a z-index counts in a flex element, not in a block one', () => {
		const { content, panel } = card('<div class="x" style="display: flex"></div><div class="y"></div>');
		const x = content.querySelector('.x')!;
		pseudos(x, { content: '""', zIndex: '2' }, {});
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
		vi.restoreAllMocks();
		content.setAttribute('style', 'display: flex');
		pseudos(content.querySelector('.y')!, { content: '""', zIndex: '2' }, {});
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it('reads the animations of a pseudo-element, every name in the list', () => {
		rule('@keyframes rise { from { z-index: 1; } }');
		const { content, panel } = card('<div class="x"></div>');
		pseudos(content.querySelector('.x')!, {}, { content: '""', animationName: 'fade, rise' });
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('does not read the pseudo-elements of a stacking context, which holds them', () => {
		const { content, panel } = card('<div class="x" style="isolation: isolate"></div>');
		pseudos(content.querySelector('.x')!, { content: '""', zIndex: '-1', position: 'absolute' }, {});
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it('does not count a pseudo-element that draws nothing', () => {
		const { content, panel } = card('<div class="x"></div>');
		const x = content.querySelector('.x')!;
		const real = window.getComputedStyle.bind(window);
		vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
			if (el === x && pseudo) return { content: pseudo === '::before' ? 'none' : 'normal', zIndex: '-1', position: 'absolute', display: 'block' } as unknown as CSSStyleDeclaration;
			return real(el, pseudo);
		});
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it(`keeps the group past ${WALK_LIMIT} elements`, () => {
		const { content, panel } = card(`<div>${'<i></i>'.repeat(WALK_LIMIT - 3)}</div>`);
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
		content.firstElementChild!.insertAdjacentHTML('beforeend', '<i></i><i></i>');
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it(`keeps the group once the walk runs past ${WALK_MS}ms`, () => {
		const { content, panel } = card('<i></i><i></i><i></i>');
		expect(needsOwnGroup(content, panel, reader(() => 0))).toBe(false);
		let t = 0;
		// The first read starts the clock; every read after it is past the limit.
		const late = () => (t++ === 0 ? 0 : WALK_MS + 0.01);
		expect(needsOwnGroup(content, panel, reader(late))).toBe(true);
		t = 0;
		const justIn = () => (t++ === 0 ? 0 : WALK_MS);
		expect(needsOwnGroup(content, panel, reader(justIn))).toBe(false);
	});
});

describe('needsOwnGroup reads the rules that apply in a state', () => {
	it('keeps the group for a :hover rule that gives an element in the card a z-index', () => {
		rule('.hot:hover { position: relative; z-index: 3; }');
		const { content, panel } = card('<div class="hot"></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('lets go where the rule reaches nothing in the card, only the panel, or something held', () => {
		rule('.hot:hover { position: relative; z-index: 3; } .cold { z-index: 3; position: relative; }');
		const { content, panel } = card('<div style="isolation: isolate"><div class="hot"></div></div><span class="cold-not"></span>');
		panel.innerHTML = '<div class="hot"></div>';
		const outside = document.createElement('div');
		outside.className = 'hot';
		document.body.append(outside);
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it('keeps the group for a rule in a state on a pseudo-element of an element in the card, unless that element holds it', () => {
		rule('.x:hover::after { content: ""; position: absolute; z-index: -1; }');
		const { content, panel } = card('<div class="x"></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
		content.querySelector<HTMLElement>('.x')!.style.isolation = 'isolate';
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it('keeps the group for a rule in a state that turns off the stacking context holding a z-index', () => {
		rule('.holder:focus-within { isolation: auto; }');
		const { content, panel } = card('<div class="holder" style="isolation: isolate"></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('lets go where that element still holds for another reason, or one around it does', () => {
		rule('.holder:focus-within { isolation: auto; }');
		const { content, panel } = card('<div class="holder" style="isolation: isolate; opacity: 0.5"></div><div style="isolation: isolate"><div class="holder"></div></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it('counts the parts of a selector list on their own, and only those with a state', () => {
		// Unpositioned, a z-index on a block does nothing, so the walk lets .plain be.
		rule('.plain, .hot:hover { z-index: 3; }');
		const { content, panel } = card('<div class="plain"></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
		content.insertAdjacentHTML('afterbegin', '<div style="display: flex"><div class="hot"></div></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('ignores rules that set nothing risky, and rules with no state', () => {
		rule('.x:hover { color: red; scale: 0.97; } .x { z-index: 3; }');
		const { content, panel } = card('<div class="x"></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it('does not search the page for a rule that sets nothing risky', () => {
		rule('.x:hover { color: red; } @font-face { font-family: f; src: local(f); }');
		const { content, panel } = card('<div class="x"></div>');
		const search = vi.spyOn(document, 'querySelectorAll');
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
		expect(search).not.toHaveBeenCalled();
	});

	it('frees what a rule in a state turns off only on the element itself, not on a pseudo-element', () => {
		rule('.x:hover::after { isolation: auto; }');
		const { content, panel } = card('<div class="x"></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it('reads a stacking context around the element as it is, not with what the rule turns off', () => {
		rule('.x:hover { position: relative; z-index: 2; isolation: auto; }');
		const { content, panel } = card('<div style="isolation: isolate"><div class="x"></div></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});

	it('reads keyframes inside @media, and only those whose frames set something risky', () => {
		rule('@media (min-width: 1px) { @keyframes rise { from { color: red; } to { z-index: 2; } } } @keyframes calm { from { color: red; } to { color: blue; } }');
		const { content, panel } = card('<div style="animation-name: calm"></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
		content.firstElementChild!.setAttribute('style', 'animation-name: rise');
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('keeps the group for a nested rule that sets something risky, and not for one that does not', () => {
		const { content, panel } = card();
		const sheet = (style: Record<string, string>) => ({
			cssRules: [{ type: 1, selectorText: '.y', style: declared({}), cssRules: [{ type: 1, selectorText: '&:hover', style: declared(style) }] }]
		});
		try {
			Object.defineProperty(document, 'adoptedStyleSheets', { value: [sheet({ color: 'red' })], configurable: true });
			expect(needsOwnGroup(content, panel, reader())).toBe(false);
			Object.defineProperty(document, 'adoptedStyleSheets', { value: [sheet({ 'z-index': '4' })], configurable: true });
			expect(needsOwnGroup(content, panel, reader())).toBe(true);
		} finally {
			Reflect.deleteProperty(document, 'adoptedStyleSheets');
		}
	});

	it('reads rules inside @media and other groups, and in imported sheets', () => {
		rule('@media (min-width: 1px) { @supports (display: grid) { .hot:hover { mix-blend-mode: multiply; } } }');
		const { content, panel } = card('<div class="hot"></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('keeps the group for a selector the engine cannot parse once plain', () => {
		const { content, panel } = card('<div class="x"></div>');
		vi.spyOn(Element.prototype, 'querySelectorAll').mockImplementation(() => {
			throw new SyntaxError('unknown');
		});
		rule('.x:hover { z-index: 3; position: relative; }');
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('keeps the group for a rule in a state that is only a pseudo-element', () => {
		const { content, panel } = card();
		const sheet = { cssRules: [{ type: 1, selectorText: '::after', style: declared({ 'z-index': '2' }) }] };
		Object.defineProperty(document, 'adoptedStyleSheets', { value: [sheet], configurable: true });
		try {
			expect(needsOwnGroup(content, panel, reader())).toBe(true);
		} finally {
			Reflect.deleteProperty(document, 'adoptedStyleSheets');
		}
	});

	it('keeps the group where a sheet cannot be read, such as one from another origin', () => {
		const { content, panel } = card();
		const sheet = {
			get cssRules(): never {
				throw new DOMException('cross origin', 'SecurityError');
			}
		};
		Object.defineProperty(document, 'adoptedStyleSheets', { value: [sheet], configurable: true });
		try {
			expect(needsOwnGroup(content, panel, reader())).toBe(true);
		} finally {
			Reflect.deleteProperty(document, 'adoptedStyleSheets');
		}
	});

	it('keeps the group where an imported sheet cannot be read, and reads one that can be', () => {
		const { content, panel } = card('<div class="hot"></div>');
		const inner = { cssRules: [{ type: 1, selectorText: '.hot:hover', style: declared({ 'mix-blend-mode': 'screen' }) }] };
		const imports = (styleSheet: unknown) => ({ cssRules: [{ type: 3, styleSheet }] });
		Object.defineProperty(document, 'adoptedStyleSheets', { value: [imports(inner)], configurable: true });
		try {
			expect(needsOwnGroup(content, panel, reader())).toBe(true);
			Object.defineProperty(document, 'adoptedStyleSheets', { value: [imports(null)], configurable: true });
			expect(needsOwnGroup(content, panel, reader())).toBe(true);
			Object.defineProperty(document, 'adoptedStyleSheets', { value: [imports({ cssRules: [] })], configurable: true });
			expect(needsOwnGroup(content, panel, reader())).toBe(false);
		} finally {
			Reflect.deleteProperty(document, 'adoptedStyleSheets');
		}
	});

	it('keeps the group for a nested rule that sets something risky, whose selector it does not read', () => {
		const { content, panel } = card();
		const sheet = { cssRules: [{ type: 1, selectorText: '.y', style: declared({}), cssRules: [{ type: 1, selectorText: '&:hover', style: declared({ 'z-index': '4' }) }] }] };
		Object.defineProperty(document, 'adoptedStyleSheets', { value: [sheet], configurable: true });
		try {
			expect(needsOwnGroup(content, panel, reader())).toBe(true);
		} finally {
			Reflect.deleteProperty(document, 'adoptedStyleSheets');
		}
	});

	it('keeps the group for an element in the card running keyframes that change a z-index', () => {
		rule('@keyframes rise { from { z-index: 1; } to { z-index: 2; } } @keyframes fade { from { opacity: 0.5; } }');
		const { content, panel } = card('<div style="animation-name: fade"></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
		content.firstElementChild!.setAttribute('style', 'animation-name: rise');
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('keeps the group for a rule in a state that starts such keyframes', () => {
		rule('@keyframes rise { from { z-index: 1; } } .x:hover { animation-name: rise; }');
		const { content, panel } = card('<div class="x"></div>');
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
	});

	it('reads the rules of an open shadow root against its own tree', () => {
		const { content, panel } = card('<div class="host"></div>');
		const shadow = content.querySelector('.host')!.attachShadow({ mode: 'open' });
		const sheet = { cssRules: [{ type: 1, selectorText: '.inner:hover', style: declared({ position: 'relative', 'z-index': '5' }) }] };
		Object.defineProperty(shadow, 'styleSheets', { value: [sheet] });
		shadow.innerHTML = '<div class="inner"></div>';
		expect(needsOwnGroup(content, panel, reader())).toBe(true);
		shadow.innerHTML = '<div style="isolation: isolate"><div class="inner"></div></div>';
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
		// The document's rules do not reach into it.
		rule('.inner:hover { position: relative; z-index: 5; }');
		shadow.innerHTML = '<div style="isolation: isolate"><div class="inner"></div></div>';
		expect(needsOwnGroup(content, panel, reader())).toBe(false);
	});
});
