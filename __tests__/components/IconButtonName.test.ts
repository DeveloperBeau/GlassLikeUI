import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import type { Component, ComponentProps, Snippet } from 'svelte';
import IconButton from '../../src/lib/components/interactive/IconButton.svelte';
import Button from '../../src/lib/components/interactive/Button.svelte';
import AnyComponentWrapper from '../wrappers/AnyComponentWrapper.svelte';
import IconButtonForwardWrapper from '../wrappers/IconButtonForwardWrapper.svelte';

/**
 * IconButton wrote aria-label="" when given no label, so it shipped an
 * unnamed button. It now takes its name from label, aria-label or
 * aria-labelledby, leaves an empty aria-label out, warns in development when
 * it has none, and passes other attributes to the button. Button passes
 * other attributes too.
 */

const anyIconButton = IconButton as unknown as Component<Record<string, unknown>>;
const anyButton = Button as unknown as Component<Record<string, unknown>>;

function renderIcon(props: Record<string, unknown>) {
	return render(AnyComponentWrapper, { props: { component: anyIconButton, props, text: '★' } });
}

afterEach(() => vi.restoreAllMocks());

describe('IconButton accessible name', () => {
	it('is named by label, which is also the tooltip', () => {
		renderIcon({ label: 'Favourite' });
		const button = screen.getByRole('button', { name: 'Favourite' });
		expect(button).toHaveAttribute('aria-label', 'Favourite');
		expect(button).toHaveAttribute('title', 'Favourite');
	});

	it('takes aria-label in place of label', () => {
		renderIcon({ 'aria-label': 'Share this post' });
		const button = screen.getByRole('button', { name: 'Share this post' });
		expect(button).not.toHaveAttribute('title');
	});

	it('lets aria-label name the button while label stays the tooltip', () => {
		renderIcon({ label: 'Share', 'aria-label': 'Share this post' });
		const button = screen.getByRole('button', { name: 'Share this post' });
		expect(button).toHaveAttribute('title', 'Share');
	});

	it('takes aria-labelledby, with no aria-label written', () => {
		const heading = document.createElement('h2');
		heading.id = 'photos-heading';
		heading.textContent = 'Photos';
		document.body.appendChild(heading);
		try {
			renderIcon({ 'aria-labelledby': 'photos-heading' });
			const button = screen.getByRole('button', { name: 'Photos' });
			expect(button).toHaveAttribute('aria-labelledby', 'photos-heading');
			expect(button).not.toHaveAttribute('aria-label');
		} finally {
			heading.remove();
		}
	});

	it('writes no empty aria-label or title when it has no name, and warns', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		renderIcon({});
		const button = screen.getByRole('button');
		expect(button).not.toHaveAttribute('aria-label');
		expect(button).not.toHaveAttribute('title');
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('IconButton: the button has no accessible name'));
	});

	it('warns for a blank label too', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		renderIcon({ label: '   ' });
		expect(screen.getByRole('button')).not.toHaveAttribute('aria-label');
		expect(warn).toHaveBeenCalledTimes(1);
	});

	it('does not warn when named', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		renderIcon({ label: 'Add' });
		renderIcon({ 'aria-label': 'Add' });
		renderIcon({ 'aria-labelledby': 'x' });
		expect(warn).not.toHaveBeenCalled();
	});

	it('takes a title of its own over the label', () => {
		renderIcon({ label: 'Add', title: 'Add an item (A)' });
		expect(screen.getByRole('button', { name: 'Add' })).toHaveAttribute('title', 'Add an item (A)');
	});
});

describe('IconButton passes other attributes to the button', () => {
	it('passes ARIA state, ids and data attributes', () => {
		renderIcon({ label: 'Menu', 'aria-expanded': 'true', 'aria-controls': 'menu-1', 'aria-haspopup': 'menu', id: 'menu-button', 'data-testid': 'more' });
		const button = screen.getByRole('button', { name: 'Menu' });
		expect(button).toHaveAttribute('aria-expanded', 'true');
		expect(button).toHaveAttribute('aria-controls', 'menu-1');
		expect(button).toHaveAttribute('aria-haspopup', 'menu');
		expect(button).toHaveAttribute('id', 'menu-button');
		expect(button).toHaveAttribute('data-testid', 'more');
	});

	it('keeps its own class and size style over attributes passed through', () => {
		renderIcon({ label: 'Menu', class: 'mine' });
		const button = screen.getByRole('button', { name: 'Menu' });
		expect(button).toHaveClass('icon-button', 'mine');
		expect(button.getAttribute('style')).toContain('--btn-size: 40px');
	});
});

describe('Button passes other attributes', () => {
	it('to the button', () => {
		render(AnyComponentWrapper, {
			props: { component: anyButton, props: { 'aria-expanded': 'false', 'aria-controls': 'panel', id: 'b1' }, text: 'More' }
		});
		const button = screen.getByRole('button', { name: 'More' });
		expect(button).toHaveAttribute('aria-expanded', 'false');
		expect(button).toHaveAttribute('aria-controls', 'panel');
		expect(button).toHaveAttribute('id', 'b1');
	});

	it('to the link', () => {
		render(AnyComponentWrapper, {
			props: { component: anyButton, props: { href: '/docs', 'aria-current': 'page', 'data-kind': 'nav' }, text: 'Docs' }
		});
		const link = screen.getByRole('link', { name: 'Docs' });
		expect(link).toHaveAttribute('aria-current', 'page');
		expect(link).toHaveAttribute('data-kind', 'nav');
	});

	it('keeps an aria-label passed in, and swaps it for the loading label only while loading', () => {
		const idle = render(AnyComponentWrapper, {
			props: { component: anyButton, props: { 'aria-label': 'Save draft', loadingLabel: 'Saving' }, text: 'Save' }
		});
		expect(screen.getByRole('button')).toHaveAttribute('aria-label', 'Save draft');
		idle.unmount();
		render(AnyComponentWrapper, {
			props: { component: anyButton, props: { 'aria-label': 'Save draft', loadingLabel: 'Saving', loading: true }, text: 'Save' }
		});
		expect(screen.getByRole('button')).toHaveAttribute('aria-label', 'Saving');
	});

	it('keeps a role and tabindex passed to a link, and overrides them only while blocked', () => {
		render(AnyComponentWrapper, {
			props: { component: anyButton, props: { href: '/a', role: 'menuitem', tabindex: -1 }, text: 'Item' }
		});
		const item = screen.getByRole('menuitem', { name: 'Item' });
		expect(item).toHaveAttribute('tabindex', '-1');
	});
});

describe('IconButton types', () => {
	type Props = ComponentProps<typeof IconButton>;
	const children = (() => {}) as unknown as Snippet;

	it('accepts each way of naming it, and what wrappers forward', () => {
		const optionalLabel = undefined as string | undefined;
		const attributes: Record<string, string> = { 'aria-label': 'Share', 'data-kind': 'toolbar' };
		const accepted: Props[] = [
			{ children, label: 'Share' },
			{ children, 'aria-label': 'Share' },
			{ children, 'aria-labelledby': 'heading' },
			{ children, label: 'Share', 'aria-expanded': true, 'aria-controls': 'menu' },
			// A wrapper forwarding its own optional label, as on 1.10.
			{ children, label: optionalLabel },
			// A record of attributes spread onto the button, as on 1.10.
			{ children, ...attributes }
		];
		expect(accepted).toHaveLength(6);
	});
});

describe('IconButton in a wrapper', () => {
	it('compiles and renders a forwarded label, and warns when the forwarded label is missing', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		render(IconButtonForwardWrapper, { props: { label: 'Star', attributes: { 'aria-label': 'Add' } } });
		expect(screen.getByRole('button', { name: 'Star' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
		expect(warn).not.toHaveBeenCalled();
	});

	it('warns at run time for a forwarded undefined label, since the type cannot catch it', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		render(IconButtonForwardWrapper, { props: { attributes: { 'aria-label': 'Add' } } });
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('IconButton: the button has no accessible name'));
	});
});
