import { describe, it, expect, afterEach } from 'vitest';
import fc from 'fast-check';
import { scaledTimeout } from '../helpers/fuzzBudget';
import { inertSiblings } from '../../src/lib/actions/inertSiblings';

const FUZZ_SEED = 20260701;

afterEach(() => {
	document.body.innerHTML = '';
});

function page(html: string): HTMLElement {
	document.body.innerHTML = html;
	return document.body;
}

const q = (selector: string) => document.querySelector(selector) as HTMLElement;
const inertIds = () =>
	[...document.body.querySelectorAll('[inert]')].map((e) => e.id).sort();

describe('inertSiblings', () => {
	it('makes the siblings at every level up to the body inert, and nothing else', () => {
		page(`
			<header id="head"></header>
			<div id="app">
				<nav id="nav"></nav>
				<main id="main">
					<section id="before"></section>
					<div id="holder"><div id="sheet"></div><p id="beside"></p></div>
					<section id="after"></section>
				</main>
				<footer id="foot"></footer>
			</div>
			<aside id="aside"></aside>`);
		inertSiblings(q('#sheet'));
		expect(inertIds()).toEqual(['aside', 'beside', 'after', 'before', 'foot', 'head', 'nav'].sort());
	});

	it('never makes the surface, an ancestor or the body inert', () => {
		page('<div id="a"><div id="b"><div id="sheet"></div><i id="x"></i></div><i id="y"></i></div>');
		inertSiblings(q('#sheet'));
		for (const id of ['sheet', 'b', 'a']) expect(q(`#${id}`).hasAttribute('inert')).toBe(false);
		expect(document.body.hasAttribute('inert')).toBe(false);
		expect(document.documentElement.hasAttribute('inert')).toBe(false);
	});

	it('sets a bare inert attribute and never touches the head', () => {
		page('<div id="sheet"></div><p id="p"></p>');
		inertSiblings(q('#sheet'));
		expect(q('#p').getAttribute('inert')).toBe('');
		expect(document.head.hasAttribute('inert')).toBe(false);
	});

	it('does not reach into the children of a sibling', () => {
		page('<div id="sheet"></div><div id="other"><button id="deep"></button></div>');
		inertSiblings(q('#sheet'));
		expect(inertIds()).toEqual(['other']);
		expect(q('#deep').hasAttribute('inert')).toBe(false);
	});

	it('handles a surface that is a direct child of the body', () => {
		page('<p id="one"></p><div id="sheet"></div><p id="two"></p>');
		inertSiblings(q('#sheet'));
		expect(inertIds()).toEqual(['one', 'two']);
	});

	it('does nothing for a surface with no parent', () => {
		const loose = document.createElement('div');
		const restore = inertSiblings(loose);
		expect(loose.hasAttribute('inert')).toBe(false);
		expect(() => restore()).not.toThrow();
	});

	it('leaves a host-set inert sibling alone, and in place after restore', () => {
		page('<div id="sheet"></div><p id="host" inert></p><p id="plain"></p>');
		const restore = inertSiblings(q('#sheet'));
		expect(inertIds()).toEqual(['host', 'plain']);
		restore();
		expect(inertIds()).toEqual(['host']);
	});

	it('keeps the value of a host-set inert attribute', () => {
		page('<div id="sheet"></div><p id="host" inert="until-found"></p>');
		const restore = inertSiblings(q('#sheet'));
		expect(q('#host').getAttribute('inert')).toBe('until-found');
		restore();
		expect(q('#host').getAttribute('inert')).toBe('until-found');
	});

	it('restores the DOM to exactly its prior state', () => {
		page('<div id="app"><p id="p" class="c" data-x="1"></p><div id="sheet"></div></div><p id="q" inert></p>');
		const before = document.body.innerHTML;
		const restore = inertSiblings(q('#sheet'));
		expect(document.body.innerHTML).not.toBe(before);
		restore();
		expect(document.body.innerHTML).toBe(before);
	});

	it('is idempotent: a second restore leaves an inert the host set meanwhile', () => {
		page('<div id="sheet"></div><p id="p"></p>');
		const restore = inertSiblings(q('#sheet'));
		restore();
		q('#p').setAttribute('inert', '');
		restore();
		expect(q('#p').hasAttribute('inert')).toBe(true);
	});

	it('works again after a restore', () => {
		page('<div id="sheet"></div><p id="p"></p>');
		inertSiblings(q('#sheet'))();
		inertSiblings(q('#sheet'));
		expect(inertIds()).toEqual(['p']);
	});

	it(`matches a hand-built model on random trees (seed ${FUZZ_SEED})`, () => {
		// Each level of the path from the body to the surface has some siblings,
		// each of which may already be inert and sits before or after the path node.
		const level = fc.array(fc.record({ pre: fc.boolean(), before: fc.boolean() }), { maxLength: 3 });
		fc.assert(
			fc.property(fc.array(level, { minLength: 1, maxLength: 5 }), (levels) => {
				document.body.innerHTML = '';
				const expectedInert: string[] = [];
				const expectedAdded: string[] = [];
				let parent: HTMLElement = document.body;
				levels.forEach((siblings, depth) => {
					const node = document.createElement('div');
					node.id = depth === levels.length - 1 ? 'sheet' : `path${depth}`;
					const made = siblings.map((s, i) => {
						const el = document.createElement('p');
						el.id = `s${depth}_${i}`;
						// A child that must never be touched.
						el.appendChild(document.createElement('b')).id = `c${depth}_${i}`;
						if (s.pre) {
							el.setAttribute('inert', '');
							expectedInert.push(el.id);
						} else expectedAdded.push(el.id);
						return { el, before: s.before };
					});
					for (const m of made) if (m.before) parent.appendChild(m.el);
					parent.appendChild(node);
					for (const m of made) if (!m.before) parent.appendChild(m.el);
					parent = node;
				});
				const prior = document.body.innerHTML;
				const restore = inertSiblings(q('#sheet'));
				expect(inertIds()).toEqual([...expectedInert, ...expectedAdded].sort());
				restore();
				expect(inertIds()).toEqual([...expectedInert].sort());
				expect(document.body.innerHTML).toBe(prior);
			}),
			{ seed: FUZZ_SEED, numRuns: 200 }
		);
	}, scaledTimeout(300));
	describe('two surfaces open at once', () => {
		function twoModals() {
			page(`
				<main id="main"></main>
				<div id="a"></div>
				<div id="b"></div>
				<aside id="host" inert></aside>
			`);
		}

		it('keeps the page inert behind the second surface when the first closes first', () => {
			twoModals();
			const releaseA = inertSiblings(q('#a'));
			const releaseB = inertSiblings(q('#b'));
			expect(inertIds()).toEqual(['a', 'b', 'host', 'main']);
			releaseA();
			// B is still open: everything but B stays inert. A's own holds are gone.
			expect(inertIds()).toEqual(['a', 'host', 'main']);
			releaseB();
			expect(inertIds()).toEqual(['host']);
		});

		it('restores in the usual order too', () => {
			twoModals();
			const releaseA = inertSiblings(q('#a'));
			const releaseB = inertSiblings(q('#b'));
			releaseB();
			expect(inertIds()).toEqual(['b', 'host', 'main']);
			releaseA();
			expect(inertIds()).toEqual(['host']);
		});

		it('never takes a host-set inert away, whatever the order', () => {
			twoModals();
			const releaseA = inertSiblings(q('#a'));
			const releaseB = inertSiblings(q('#b'));
			releaseA();
			releaseB();
			releaseA();
			expect(q('#host')).toHaveAttribute('inert');
			expect(inertIds()).toEqual(['host']);
		});

		it('lets go only once when a release runs twice, so the other surface keeps its hold', () => {
			twoModals();
			const releaseA = inertSiblings(q('#a'));
			inertSiblings(q('#b'));
			releaseA();
			releaseA();
			expect(q('#main')).toHaveAttribute('inert');
		});

		it('counts a third surface as well', () => {
			twoModals();
			const releases = [inertSiblings(q('#a')), inertSiblings(q('#b')), inertSiblings(q('#a'))];
			releases[0]!();
			releases[1]!();
			expect(q('#main')).toHaveAttribute('inert');
			releases[2]!();
			expect(inertIds()).toEqual(['host']);
		});
	});
});
