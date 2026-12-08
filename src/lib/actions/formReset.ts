/**
 * Keeps a control that renders its value one way in step with a form reset,
 * as Svelte's own `bind:value` does. Internal: the form components import it
 * directly and the barrel does not export it.
 */

/**
 * Calls `restore` once the form holding `element` has reset its controls,
 * unless the reset was cancelled. The form is the control's own `form`, which
 * follows a `form` attribute, else the nearest form around it. Returns the
 * cleanup.
 *
 * `pending` is called with `true` as the reset starts, in the reset event,
 * and with `false` just before `restore` would run, cancelled or not. The
 * browser can paint the reset controls in between, so anything drawn from
 * the control's value can follow the reset at once.
 */
export function onFormReset(element: Element, restore: () => void, pending?: (isPending: boolean) => void): () => void {
	const form = (element as Partial<HTMLInputElement>).form ?? element.closest('form');
	if (!form) return () => {};
	let timer: ReturnType<typeof setTimeout> | undefined;
	// The reset event fires before the form resets its controls, so the
	// restore waits a task, or it would be undone.
	const handle = (event: Event) => {
		clearTimeout(timer);
		pending?.(true);
		timer = setTimeout(() => {
			timer = undefined;
			pending?.(false);
			if (!event.defaultPrevented) restore();
		}, 0);
	};
	form.addEventListener('reset', handle);
	return () => {
		form.removeEventListener('reset', handle);
		if (timer !== undefined) pending?.(false);
		clearTimeout(timer);
	};
}
