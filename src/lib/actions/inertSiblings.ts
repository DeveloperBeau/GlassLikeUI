/**
 * Makes the rest of the page inert while a modal surface is on screen, so
 * assistive technology and the keyboard cannot reach what sits behind it.
 *
 * Only the siblings of the surface, and of each ancestor on the way up to
 * `body`, are made inert. Ancestors are never touched: a surface mounted inside
 * page content keeps that content, and so itself, interactive.
 */

/** Sets `inert` on the siblings of the surface and returns a function that undoes exactly that. */
export function inertSiblings(surface: Element): () => void {
	const { body, documentElement } = surface.ownerDocument;
	const added: Element[] = [];
	let node: Element = surface;
	// Walk up, inerting the siblings at each level. Stop once the node is the body.
	while (node !== body && node !== documentElement && node.parentElement) {
		const parent: Element = node.parentElement;
		for (const sibling of parent.children) {
			// A host-set inert is the host's: leave it, and leave it in place on restore.
			if (sibling === node || sibling.hasAttribute('inert')) continue;
			sibling.setAttribute('inert', '');
			added.push(sibling);
		}
		node = parent;
	}
	let restored = false;
	return () => {
		if (restored) return;
		restored = true;
		for (const element of added) element.removeAttribute('inert');
	};
}
