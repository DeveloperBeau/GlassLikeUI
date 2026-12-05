// The mutation config has no Svelte plugin. From 5.4, @testing-library/svelte loads a .svelte
// wrapper when it is imported, so the shared test setup would fail there. No test under
// mutation renders a component, so there is nothing to clean up.
/** Stands in for the Testing Library cleanup in the mutation config. */
export function cleanup(): void {}
