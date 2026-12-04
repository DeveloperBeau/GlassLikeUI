import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import Wrapper from '../wrappers/ListRowSwipeEdgesWrapper.svelte';

/**
 * ListRow with swipe actions on both edges, mirroring SwiftUI's
 * `.swipeActions(edge: .leading)` and `.swipeActions(edge: .trailing)` on one
 * row. The geometry is mocked: jsdom has no layout.
 */

const ROW = 320;
const STRIP = 120;

beforeEach(() => {
	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
		let width = 0;
		if (this.classList.contains('swipe-content') || this.classList.contains('swipe-row')) width = ROW;
		else if (this.classList.contains('swipe-actions')) width = STRIP;
		return { width, height: 44, x: 0, y: 0, top: 0, left: 0, right: width, bottom: 44 } as DOMRect;
	});
});

afterEach(() => {
	vi.restoreAllMocks();
});

function fire(target: Element, type: string, clientX: number) {
	const ev = new Event(type, { bubbles: true, cancelable: true });
	Object.assign(ev, { pointerId: 1, button: 0, clientX, clientY: 10 });
	target.dispatchEvent(ev);
}

function drag(content: Element, from: number, to: number) {
	fire(content, 'pointerdown', from);
	fire(content, 'pointermove', (from + to) / 2);
	fire(content, 'pointermove', to);
	fire(content, 'pointerup', to);
}

const rows = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.swipe-row')];
const contentOf = (r: HTMLElement) => r.querySelector('.swipe-content')!;

describe('ListRow swipe actions on both edges', () => {
	it('renders a strip for each edge, around the row in reading order', () => {
		const { container } = render(Wrapper);
		const [r] = rows(container);
		const children = [...r!.children].map((el) => el.getAttribute('data-swipe-edge') ?? el.className.split(' ')[0]);
		expect(children).toEqual(['leading', 'swipe-content', 'trailing']);
	});

	it('renders only the edges given', () => {
		const { container } = render(Wrapper, { props: { withLeading: false } });
		expect(container.querySelector("[data-swipe-edge='leading']")).toBeNull();
		expect(container.querySelector("[data-swipe-edge='trailing']")).not.toBeNull();
	});

	it('adds no swipe wrapper with no actions on either edge', () => {
		const { container } = render(Wrapper, { props: { withLeading: false, withTrailing: false } });
		expect(container.querySelector('.swipe-row')).toBeNull();
	});

	it('opens leading on a drag right and trailing on a drag left', () => {
		const { container } = render(Wrapper);
		const [r] = rows(container);
		drag(contentOf(r!), 100, 220);
		expect(r).toHaveAttribute('data-swipe-open-edge', 'leading');
		drag(contentOf(r!), 220, 100);
		drag(contentOf(r!), 300, 180);
		expect(r).toHaveAttribute('data-swipe-open-edge', 'trailing');
	});

	it('swaps the edges under dir="rtl"', () => {
		const { container } = render(Wrapper, { props: { dir: 'rtl' } });
		const [r] = rows(container);
		drag(contentOf(r!), 100, 220);
		expect(r).toHaveAttribute('data-swipe-open-edge', 'trailing');
	});

	it('keeps only one row open at a time', () => {
		const { container } = render(Wrapper, { props: { rows: 2 } });
		const [a, b] = rows(container);
		drag(contentOf(a!), 300, 180);
		drag(contentOf(b!), 100, 220);
		expect(a).toHaveAttribute('data-swipe-state', 'closed');
		expect(b).toHaveAttribute('data-swipe-state', 'open');
	});
});

describe('ListRow full swipe', () => {
	it('runs the edge-most leading action, as SwiftUI runs the first', () => {
		const onPin = vi.fn();
		const onUnread = vi.fn();
		const { container } = render(Wrapper, { props: { onPin, onUnread } });
		drag(contentOf(rows(container)[0]!), 10, 310);
		expect(onPin).toHaveBeenCalledTimes(1);
		expect(onUnread).not.toHaveBeenCalled();
	});

	it('runs the edge-most trailing action', () => {
		const onDelete = vi.fn();
		const onArchive = vi.fn();
		const { container } = render(Wrapper, { props: { onDelete, onArchive } });
		drag(contentOf(rows(container)[0]!), 310, 10);
		expect(onDelete).toHaveBeenCalledTimes(1);
		expect(onArchive).not.toHaveBeenCalled();
	});

	it('runs the edge callback instead of the action when one is given', () => {
		const onDelete = vi.fn();
		const onTrailingFullSwipe = vi.fn();
		const { container } = render(Wrapper, { props: { onDelete, onTrailingFullSwipe } });
		drag(contentOf(rows(container)[0]!), 310, 10);
		expect(onTrailingFullSwipe).toHaveBeenCalledTimes(1);
		expect(onDelete).not.toHaveBeenCalled();
	});

	it('runs nothing on an edge whose full swipe is off', () => {
		const onPin = vi.fn();
		const onLeadingFullSwipe = vi.fn();
		const { container } = render(Wrapper, {
			props: { onPin, onLeadingFullSwipe, leadingAllowsFullSwipe: false }
		});
		const [r] = rows(container);
		drag(contentOf(r!), 10, 310);
		expect(r).toHaveAttribute('data-swipe-state', 'open');
		expect(onPin).not.toHaveBeenCalled();
		expect(onLeadingFullSwipe).not.toHaveBeenCalled();
	});

	it('allows a full swipe on both edges by default, as SwiftUI does', () => {
		const onLeadingFullSwipe = vi.fn();
		const onTrailingFullSwipe = vi.fn();
		const { container } = render(Wrapper, { props: { onLeadingFullSwipe, onTrailingFullSwipe } });
		const [r] = rows(container);
		drag(contentOf(r!), 10, 310);
		drag(contentOf(r!), 310, -400);
		expect(onLeadingFullSwipe).toHaveBeenCalledTimes(1);
		expect(onTrailingFullSwipe).toHaveBeenCalledTimes(1);
	});
});

describe('ListRow full swipe springs back', () => {
	it('closes the row after running the edge-most action', () => {
		const onPin = vi.fn();
		const { container } = render(Wrapper, { props: { onPin } });
		const [r] = rows(container);
		drag(contentOf(r!), 10, 310);
		expect(onPin).toHaveBeenCalledTimes(1);
		expect(r).toHaveAttribute('data-swipe-state', 'closed');
		expect(r!.style.getPropertyValue('--swipe-x')).toBe('0px');
	});

	it('stays swiped away when the edge callback returns true', () => {
		const { container } = render(Wrapper, { props: { onTrailingFullSwipe: () => true } });
		const [r] = rows(container);
		drag(contentOf(r!), 310, 10);
		expect(r).toHaveAttribute('data-swipe-state', 'fullSwipe');
	});

	it('does not also click the row', () => {
		const onRow = vi.fn();
		const onPin = vi.fn();
		const { container } = render(Wrapper, { props: { onRow, onPin } });
		const [r] = rows(container);
		const button = r!.querySelector('.list-row') as HTMLElement;
		drag(contentOf(r!), 10, 310);
		// The browser's click after the release.
		button.click();
		expect(onPin).toHaveBeenCalledTimes(1);
		expect(onRow).not.toHaveBeenCalled();
	});

	it('closes an open row on a tap instead of clicking it', () => {
		const onRow = vi.fn();
		const { container } = render(Wrapper, { props: { onRow } });
		const [r] = rows(container);
		const button = r!.querySelector('.list-row') as HTMLElement;
		drag(contentOf(r!), 300, 180);
		button.click();
		expect(r).toHaveAttribute('data-swipe-state', 'open');
		fire(contentOf(r!), 'pointerdown', 100);
		fire(contentOf(r!), 'pointerup', 100);
		button.click();
		expect(r).toHaveAttribute('data-swipe-state', 'closed');
		expect(onRow).not.toHaveBeenCalled();
	});

	it('clicks a closed row as usual', () => {
		const onRow = vi.fn();
		const { container } = render(Wrapper, { props: { onRow } });
		(rows(container)[0]!.querySelector('.list-row') as HTMLElement).click();
		expect(onRow).toHaveBeenCalledTimes(1);
	});
});

describe('ListRow swipe actions without a swipe', () => {
	it('opens an edge when an action takes focus, and closes when focus leaves', async () => {
		const { container } = render(Wrapper);
		const [r] = rows(container);
		screen.getByTestId('delete').focus();
		await tick();
		expect(r).toHaveAttribute('data-swipe-open-edge', 'trailing');
		screen.getByTestId('pin').focus();
		await tick();
		expect(r).toHaveAttribute('data-swipe-open-edge', 'leading');
		screen.getByTestId('pin').blur();
		await tick();
		expect(r).toHaveAttribute('data-swipe-state', 'closed');
	});

	it('leaves every action exposed to assistive technology', () => {
		const { container } = render(Wrapper);
		for (const s of container.querySelectorAll('.swipe-actions')) {
			expect(s).not.toHaveAttribute('aria-hidden');
		}
		expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
			'Pin',
			'Unread',
			'Archive',
			'Delete'
		]);
	});

	it('runs an action on click, with no swipe', () => {
		const onArchive = vi.fn();
		render(Wrapper, { props: { onArchive } });
		screen.getByTestId('archive').click();
		expect(onArchive).toHaveBeenCalledTimes(1);
	});
});

describe('ListRow deprecated swipeActions', () => {
	it('fills its edge when that edge has no snippet of its own', () => {
		const { container } = render(Wrapper, { props: { withLeading: false, legacyEdge: 'leading' } });
		const lead = container.querySelector("[data-swipe-edge='leading']")!;
		expect(lead.querySelector('[data-testid="legacy"]')).not.toBeNull();
	});

	it('gives way to the edge snippet', () => {
		const { container } = render(Wrapper, { props: { legacyEdge: 'trailing' } });
		expect(container.querySelector('[data-testid="legacy"]')).toBeNull();
		expect(container.querySelector('[data-testid="delete"]')).not.toBeNull();
	});

	it('keeps its full swipe off and never clicks for you', () => {
		const onLegacy = vi.fn();
		const { container } = render(Wrapper, {
			props: { withTrailing: false, legacyEdge: 'trailing', onLegacy }
		});
		const [r] = rows(container);
		drag(contentOf(r!), 310, 10);
		expect(r).toHaveAttribute('data-swipe-state', 'open');
		expect(onLegacy).not.toHaveBeenCalled();
	});

	// REGRESSION: the deprecated full swipe stays swiped away, as on release,
	// so a caller that removes the row on onFullSwipe never sees it spring back.
	it('stays swiped away after the deprecated onFullSwipe', () => {
		const onLegacy = vi.fn();
		const onLegacyFullSwipe = vi.fn();
		const { container } = render(Wrapper, {
			props: {
				withTrailing: false,
				legacyEdge: 'trailing',
				legacyAllowsFullSwipe: true,
				onLegacyFullSwipe,
				onLegacy
			}
		});
		const [r] = rows(container);
		drag(contentOf(r!), 310, 10);
		expect(onLegacyFullSwipe).toHaveBeenCalledTimes(1);
		expect(onLegacy).not.toHaveBeenCalled();
		expect(r).toHaveAttribute('data-swipe-state', 'fullSwipe');
	});
});
