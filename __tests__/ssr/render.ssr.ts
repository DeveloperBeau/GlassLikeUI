import { describe, it, expect } from 'vitest';
import { render } from 'svelte/server';
import { createRawSnippet, type Component } from 'svelte';
import * as lib from '../../src/lib';
import { Picker, SearchField, Stepper, TextField } from '../../src/lib';

// Server rendering, as SvelteKit does it: plain Node, no window, no document.
// Effects and attachments do not run here, so this checks that a component's
// script and markup never touch the DOM and that the first HTML is complete.

const text = (value: string) => createRawSnippet(() => ({ render: () => `<span>${value}</span>` }));
const children = text('Body');

/** The props each component needs. Every export must have an entry. */
const PROPS: Record<string, Record<string, unknown>> = {
	VStack: { children },
	HStack: { children },
	ZStack: { children },
	Grid: { children },
	Spacer: {},
	Divider: {},
	ScrollView: { children },
	Glass: { children },
	GlassCard: { children },
	GlassSection: { title: 'Section', children },
	Sheet: { isOpen: true, title: 'Sheet', children },
	LensFilters: {},
	GlassDimLayer: {},
	GlassEffectContainer: { children },
	GlassMorph: { name: 'morph', children },
	Popover: { isOpen: true, title: 'Popover', label: text('Open'), children },
	Button: { children },
	IconButton: { label: 'Close', children },
	Badge: { label: 'New' },
	TabView: { tabs: [{ id: 'a', label: 'A' }], activeTab: 'a', label: 'Sections', children },
	Toggle: { label: 'Wi-Fi' },
	ProgressView: {},
	SegmentedControl: { label: 'Range', value: 'a', segments: [{ value: 'a', label: 'A' }] },
	Slider: { label: 'Volume', value: 40 },
	TextField: { label: 'Name' },
	SearchField: {},
	Stepper: { label: 'Guests' },
	Picker: { label: 'Size', options: [{ value: 's', label: 'Small' }] },
	NavigationBar: { title: 'Title' },
	NavigationLink: { href: '/x', children },
	Toolbar: { label: 'Tools', children },
	ToolbarItemGroup: { children },
	ToolbarSpacer: {},
	List: { children },
	ListRow: { children },
	DisclosureGroup: { title: 'Details', children },
	Text: { children },
	Label: { title: 'Label', icon: 'star' },
	SymbolImage: { name: 'star' },
	Menu: { label: text('Menu'), children },
	MenuItem: { children },
	MenuSection: { title: 'Section', children },
	MenuSubmenu: { label: 'More', children },
	Alert: { isOpen: true, title: 'Alert' },
	ActionSheet: { isOpen: true, title: 'Actions', actions: [{ label: 'Delete', role: 'destructive' }] }
};

/**
 * The components a module exports. A Svelte 5 component is a function, and
 * its export is PascalCase, not a SCREAMING_CASE constant. Read from the public barrel, so a component
 * exported from src/lib/index.ts alone is checked too.
 */
function componentExports(module: Readonly<Record<string, unknown>>): string[] {
	return Object.entries(module)
		.filter(([name, value]) => /^[A-Z]\w*[a-z]\w*$/.test(name) && typeof value === 'function')
		.map(([name]) => name)
		.sort();
}

/** Exported components with no entry in the props table, and entries for no export. */
function tableGaps(module: Readonly<Record<string, unknown>>): { missing: string[]; stale: string[] } {
	const exported = componentExports(module);
	return {
		missing: exported.filter((name) => !(name in PROPS)),
		stale: Object.keys(PROPS).filter((name) => !exported.includes(name))
	};
}

function html(component: unknown, props: Record<string, unknown>): string {
	return render(component as Component<Record<string, unknown>>, { props }).body;
}

/** The value of `attribute` on the first tag matching `tag`, or undefined. */
function attr(markup: string, tag: RegExp, attribute: string): string | undefined {
	const element = markup.match(tag)?.[0] ?? '';
	return new RegExp(`\\s${attribute}="([^"]*)"`).exec(element)?.[1];
}

describe('server rendering', () => {
	it('runs with no window or document', () => {
		expect(typeof window).toBe('undefined');
		expect(typeof document).toBe('undefined');
	});

	it('has props for every component the public barrel exports, and no stale entries', () => {
		expect(componentExports(lib).length).toBeGreaterThan(40);
		expect(tableGaps(lib)).toEqual({ missing: [], stale: [] });
	});

	it('would catch a component exported from the public barrel alone, or one taken away', () => {
		const planted = { ...lib, Planted: function Planted() {} };
		expect(tableGaps(planted).missing).toEqual(['Planted']);
		const { Picker: _removed, ...without } = lib;
		expect(tableGaps(without).stale).toEqual(['Picker']);
		expect(componentExports({ helper: () => 1, CONSTANT: 2, MAKE_IT: () => 3, Shape: { a: 1 }, VStack: () => 4 })).toEqual(['VStack']);
	});

	it.each(Object.keys(PROPS))('renders %s without throwing', (name) => {
		const markup = html((lib as Record<string, unknown>)[name], PROPS[name]!);
		expect(markup.length).toBeGreaterThan(0);
		expect(markup).not.toMatch(/\b(undefined|null|NaN)\b/);
	});
});

describe('server rendering of the form controls', () => {
	it('TextField: a label tied to its input, the error then help description, and the live region', () => {
		const markup = html(TextField, { label: 'Email', value: 'a', help: 'Hint', error: 'Bad', clearable: true, name: 'email' });
		const id = attr(markup, /<input[^>]*>/, 'id');
		expect(id).toBeTruthy();
		expect(attr(markup, /<label[^>]*>/, 'for')).toBe(id);
		expect(markup).toMatch(/<label[^>]*>Email<\/label>/);
		expect(attr(markup, /<input[^>]*>/, 'value')).toBe('a');
		expect(attr(markup, /<input[^>]*>/, 'name')).toBe('email');
		expect(attr(markup, /<input[^>]*>/, 'aria-invalid')).toBe('true');
		const [errorId, helpId] = attr(markup, /<input[^>]*>/, 'aria-describedby')!.split(' ');
		expect(markup).toContain(`id="${errorId}"`);
		expect(markup).toContain(`id="${helpId}"`);
		expect(markup).toMatch(/aria-live="polite"/);
		expect(attr(markup, /<button[^>]*>/, 'aria-label')).toBe('Clear');
		expect(attr(markup, /<button[^>]*>/, 'tabindex')).toBe('0');
	});

	it('TextField: no clear button and no description for an empty, plain field', () => {
		const markup = html(TextField, { label: 'Name', clearable: true });
		expect(markup).not.toContain('<button');
		expect(attr(markup, /<input[^>]*>/, 'aria-describedby')).toBeUndefined();
	});

	it('SearchField: an unnamed search landmark around a named search input, on glass when asked', () => {
		const markup = html(SearchField, { label: 'Search mail', value: 'q', variant: 'glass' });
		expect(markup).toMatch(/<div[^>]*role="search"[^>]*>/);
		expect(attr(markup, /<div[^>]*role="search"[^>]*>/, 'aria-label')).toBeUndefined();
		expect(attr(markup, /<input[^>]*>/, 'type')).toBe('search');
		expect(attr(markup, /<input[^>]*>/, 'aria-label')).toBe('Search mail');
		expect(markup).toContain('glass-surface');
		expect(markup).toMatch(/<button[^>]*aria-label="Clear"/);
		expect(markup).not.toContain('search-field-hint');
	});

	it('SearchField: the label drawn as a hidden hint in the first HTML, never as the placeholder', () => {
		const markup = html(SearchField, { label: 'Search mail', landmarkLabel: 'Mail' });
		expect(attr(markup, /<div[^>]*role="search"[^>]*>/, 'aria-label')).toBe('Mail');
		expect(attr(markup, /<input[^>]*>/, 'placeholder')).toBeUndefined();
		expect(markup).toMatch(/<span[^>]*class="search-field-hint[^"]*"[^>]*aria-hidden="true"[^>]*>/);
		expect(markup.match(/Search mail/g)).toHaveLength(2);
	});

	it('Stepper: a spin button labelled by its label, its values, the hidden input and a disabled minus at min', () => {
		const markup = html(Stepper, { label: 'Guests', value: 1, min: 1, max: 4, name: 'guests', valueText: (n: number) => `${n} guests` });
		const labelId = attr(markup, /<span[^>]*class="stepper-label[^"]*"[^>]*>/, 'id');
		const spin = /<span[^>]*role="spinbutton"[^>]*>/;
		expect(attr(markup, spin, 'aria-labelledby')).toBe(labelId);
		expect(attr(markup, spin, 'aria-valuenow')).toBe('1');
		expect(attr(markup, spin, 'aria-valuemin')).toBe('1');
		expect(attr(markup, spin, 'aria-valuemax')).toBe('4');
		expect(attr(markup, spin, 'aria-valuetext')).toBe('1 guests');
		expect(attr(markup, spin, 'tabindex')).toBe('0');
		expect(markup).toMatch(/<input type="hidden"[^>]*name="guests"[^>]*value="1"|<input[^>]*value="1"[^>]*name="guests"/);
		expect(markup).toMatch(/<button[^>]*aria-label="Decrease"[^>]*disabled/);
		expect(markup).not.toMatch(/<button[^>]*aria-label="Increase"[^>]*disabled/);
	});

	it('Picker: a label tied to its select, the chosen option, and the placeholder when nothing matches', () => {
		const options = [
			{ value: 'a', label: 'A' },
			{ value: 'b', label: 'B', disabled: true }
		];
		const chosen = html(Picker, { label: 'Size', value: 'a', options, name: 'size' });
		const id = attr(chosen, /<select[^>]*>/, 'id');
		expect(id).toBeTruthy();
		expect(attr(chosen, /<label[^>]*>/, 'for')).toBe(id);
		expect(chosen).toMatch(/<option[^>]*value="a"[^>]*selected/);
		expect(chosen).toMatch(/<option[^>]*value="b"[^>]*disabled/);
		const none = html(Picker, { label: 'Size', value: 'zz', options, placeholder: 'Choose' });
		expect(none).toMatch(/<option value=""[^>]*disabled[^>]*>Choose<\/option>/);
		expect(none).not.toMatch(/<option[^>]*value="a"[^>]*selected/);
	});
});

describe('server rendering of DisclosureGroup', () => {
	const content = text('Release notes');

	it('closed: a details element with no open attribute, so the content waits for a click with no script', () => {
		const markup = html(lib.DisclosureGroup, { title: 'Version 2', subtitle: 'May', children: content });
		expect(markup).toMatch(/<details[^>]*class="disclosure-group[^"]*"/);
		expect(markup).not.toMatch(/<details[^>]*\sopen/);
		expect(markup).toMatch(/<summary[^>]*class="disclosure-header[^"]*"[^>]*>[\s\S]*Version 2[\s\S]*May[\s\S]*<\/summary>/);
		expect(markup).toMatch(/<svg[^>]*class="disclosure-chevron[^"]*"[^>]*aria-hidden="true"/);
		// The content is in the first HTML, so find in page can reach it.
		expect(markup).toMatch(/<\/summary>[\s\S]*Release notes[\s\S]*<\/details>/);
	});

	it('open: the open attribute is in the first HTML, and the name with it', () => {
		const markup = html(lib.DisclosureGroup, { title: 'Version 2', open: true, name: 'releases', children: content });
		expect(markup).toMatch(/<details[^>]*\sopen/);
		expect(attr(markup, /<details[^>]*>/, 'name')).toBe('releases');
	});

	it('bound open: the first HTML is open and the page reads the bound value as true', async () => {
		const { default: Wrapper } = await import('../wrappers/DisclosureGroupWrapper.svelte');
		const markup = html(Wrapper, { title: 'Version 2', open: true, name: 'releases' });
		expect(markup).toMatch(/<details[^>]*\sopen/);
		expect(markup).toMatch(/<output data-testid="bound-open">true<\/output>/);
		const closed = html(Wrapper, { title: 'Version 2', open: false });
		expect(closed).not.toMatch(/<details[^>]*\sopen/);
		expect(closed).toMatch(/<output data-testid="bound-open">false<\/output>/);
	});

	it('a label snippet with a heading sits in the summary, with its id', () => {
		const label = createRawSnippet(() => ({ render: () => '<h2 id="v2">Version 2</h2>' }));
		const markup = html(lib.DisclosureGroup, { label, children: content });
		expect(markup).toMatch(/<summary[^>]*>[\s\S]*<h2 id="v2">Version 2<\/h2>[\s\S]*<\/summary>/);
	});
});
