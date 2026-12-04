/**
 * Makes the rest of the page inert while a modal surface is on screen, so
 * assistive technology and the keyboard cannot reach what sits behind it.
 *
 * Only the siblings of the surface, and of each ancestor on the way up to
 * `body`, are made inert. Ancestors are never touched: a surface mounted inside
 * page content keeps that content, and so itself, interactive.
 */

/**
 * How many open surfaces hold each element inert. Two modals can be open at
 * once and close in either order: an element stays inert until the last
 * surface that made it inert lets go. An element counted here was made inert
 * by this module, so it is not mistaken for a host-set one.
 */
const holds = new WeakMap<Element, number>();

/** Sets `inert` on the siblings of the surface and returns a function that undoes exactly that. */
export function inertSiblings(surface: Element): () => void {
	const { body } = surface.ownerDocument;
	const added: Element[] = [];
	// Walk up, inerting the siblings at each level. Stop once the node is the body.
	for (
		let node: Element = surface;
		node !== body && node.parentElement;
		node = node.parentElement
	) {
		const parent: Element = node.parentElement;
		for (const sibling of parent.children) {
			if (sibling === node) continue;
			const count = holds.get(sibling) ?? 0;
			// A host-set inert is the host's: leave it, and leave it in place on restore.
			if (count === 0 && sibling.hasAttribute('inert')) continue;
			holds.set(sibling, count + 1);
			sibling.setAttribute('inert', '');
			added.push(sibling);
		}
	}
	let restored = false;
	return () => {
		if (restored) return;
		restored = true;
		for (const element of added) {
			// A count of 0 reads the same as no entry, so it can stay in the map.
			const left = holds.get(element)! - 1;
			holds.set(element, left);
			if (left === 0) element.removeAttribute('inert');
		}
	};
}
