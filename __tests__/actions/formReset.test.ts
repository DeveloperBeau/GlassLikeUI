import { describe, it, expect, vi, afterEach } from 'vitest';
import { onFormReset } from '../../src/lib/actions/formReset';

afterEach(() => {
	vi.useRealTimers();
	document.body.innerHTML = '';
});

function formWith(html: string): HTMLFormElement {
	const form = document.createElement('form');
	form.innerHTML = html;
	document.body.append(form);
	return form;
}

describe('onFormReset', () => {
	it('restores after the form has reset its controls', () => {
		vi.useFakeTimers();
		const form = formWith('<input value="a" />');
		const input = form.querySelector('input')!;
		const seen: string[] = [];
		onFormReset(input, () => seen.push(input.value));
		input.value = 'typed';

		form.reset();
		expect(seen).toEqual([]);
		vi.advanceTimersByTime(0);

		expect(seen).toEqual(['a']);
	});

	it('finds the form around an element that is not a control', () => {
		vi.useFakeTimers();
		const form = formWith('<div class="inner"></div>');
		const restore = vi.fn();
		onFormReset(form.querySelector('.inner')!, restore);

		form.reset();
		vi.advanceTimersByTime(0);

		expect(restore).toHaveBeenCalledTimes(1);
	});

	it('follows a control that names its form with the form attribute', () => {
		vi.useFakeTimers();
		const form = formWith('');
		form.id = 'elsewhere';
		const input = document.createElement('input');
		input.setAttribute('form', 'elsewhere');
		document.body.append(input);
		const restore = vi.fn();
		onFormReset(input, restore);

		form.reset();
		vi.advanceTimersByTime(0);

		expect(restore).toHaveBeenCalledTimes(1);
	});

	it('restores once for two resets in the same task', () => {
		vi.useFakeTimers();
		const form = formWith('<input />');
		const restore = vi.fn();
		onFormReset(form.querySelector('input')!, restore);

		form.reset();
		form.reset();
		vi.advanceTimersByTime(0);

		expect(restore).toHaveBeenCalledTimes(1);
	});

	it('does nothing when the reset is cancelled', () => {
		vi.useFakeTimers();
		const form = formWith('<input />');
		form.addEventListener('reset', (event) => event.preventDefault());
		const restore = vi.fn();
		onFormReset(form.querySelector('input')!, restore);

		form.reset();
		vi.advanceTimersByTime(0);

		expect(restore).not.toHaveBeenCalled();
	});

	it('does nothing outside a form, and its cleanup is safe', () => {
		const div = document.createElement('div');
		document.body.append(div);
		const cleanup = onFormReset(div, vi.fn());
		expect(() => cleanup()).not.toThrow();
	});

	it('stops listening, and drops a pending restore, on cleanup', () => {
		vi.useFakeTimers();
		const form = formWith('<input />');
		const restore = vi.fn();
		const cleanup = onFormReset(form.querySelector('input')!, restore);

		form.reset();
		cleanup();
		vi.advanceTimersByTime(0);
		form.reset();
		vi.advanceTimersByTime(0);

		expect(restore).not.toHaveBeenCalled();
	});

	describe('pending', () => {
		it('is set in the reset event, before the form resets its controls, and cleared before restore', () => {
			vi.useFakeTimers();
			const form = formWith('<input value="a" />');
			const input = form.querySelector('input')!;
			const seen: string[] = [];
			onFormReset(
				input,
				() => seen.push(`restore ${input.value}`),
				(isPending) => seen.push(`pending ${isPending} ${input.value}`)
			);
			input.value = 'typed';

			form.reset();
			expect(seen).toEqual(['pending true typed']);
			vi.advanceTimersByTime(0);

			expect(seen).toEqual(['pending true typed', 'pending false a', 'restore a']);
		});

		it('is cleared after a cancelled reset, with no restore', () => {
			vi.useFakeTimers();
			const form = formWith('<input value="a" />');
			const restore = vi.fn();
			const pending = vi.fn();
			onFormReset(form.querySelector('input')!, restore, pending);
			form.addEventListener('reset', (event) => event.preventDefault());

			form.reset();
			vi.advanceTimersByTime(0);

			expect(pending.mock.calls).toEqual([[true], [false]]);
			expect(restore).not.toHaveBeenCalled();
		});

		it('is cleared by a cleanup that drops a waiting restore, and not otherwise', () => {
			vi.useFakeTimers();
			const form = formWith('<input value="a" />');
			const pending = vi.fn();
			const cleanup = onFormReset(form.querySelector('input')!, vi.fn(), pending);

			form.reset();
			cleanup();
			expect(pending.mock.calls).toEqual([[true], [false]]);

			const idle = vi.fn();
			onFormReset(form.querySelector('input')!, vi.fn(), idle)();
			expect(idle).not.toHaveBeenCalled();
		});

		it('is optional, and a cleanup without it drops the waiting restore', () => {
			vi.useFakeTimers();
			const form = formWith('<input value="a" />');
			const restore = vi.fn();
			const cleanup = onFormReset(form.querySelector('input')!, restore);

			form.reset();
			cleanup();
			form.reset();
			vi.advanceTimersByTime(0);
			expect(restore).not.toHaveBeenCalled();
		});
	});
});
