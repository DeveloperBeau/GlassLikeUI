/**
 * The attributes a screen reader speaks as an element's name, description or
 * hint. `placeholder` and `aria-placeholder` are read after the name: HTML-AAM
 * maps `placeholder` to the platform's placeholder property (section 3.6.106),
 * which VoiceOver, NVDA and JAWS all speak.
 */
const SPOKEN_ATTRIBUTES = ['aria-label', 'aria-description', 'placeholder', 'aria-placeholder', 'title', 'alt'] as const;

/** Whether the element, or one around it, is hidden from assistive technology. */
function isHidden(element: Element | null): boolean {
	for (let node = element; node; node = node.parentElement) {
		if (node.getAttribute('aria-hidden') === 'true' || node.hasAttribute('hidden') || node.hasAttribute('inert')) return true;
	}
	return false;
}

/** Text as a screen reader speaks it, for comparing. */
function normalise(text: string): string {
	return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Every place under `root` that exposes `text` to assistive technology: a
 * spoken attribute that reads as it, or a text node that reads as it and is
 * not hidden. Each entry says where, such as `input[placeholder]` or
 * `span#text`, so a failure shows what was read twice.
 */
export function spokenPlaces(root: Element, text: string): string[] {
	const wanted = normalise(text);
	const places: string[] = [];
	for (const element of [root, ...root.querySelectorAll('*')]) {
		if (isHidden(element)) continue;
		for (const attribute of SPOKEN_ATTRIBUTES) {
			const value = element.getAttribute(attribute);
			if (value !== null && normalise(value) === wanted) places.push(`${element.tagName.toLowerCase()}[${attribute}]`);
		}
		for (const child of element.childNodes) {
			if (child.nodeType === Node.TEXT_NODE && normalise(child.textContent ?? '') === wanted) {
				places.push(`${element.tagName.toLowerCase()}#text`);
			}
		}
	}
	return places;
}
