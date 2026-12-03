/**
 * Button sizes, shapes and roles, mirroring SwiftUI's `controlSize`,
 * `buttonBorderShape` and `ButtonRole`.
 */

import { CORNER_RADIUS } from './sizes';

/** Control sizes. `xl` is iOS 26's extra large control size. */
export const BUTTON_SIZES = ['sm', 'md', 'lg', 'xl'] as const;

export type ButtonSize = (typeof BUTTON_SIZES)[number];

export const DEFAULT_BUTTON_SIZE: ButtonSize = 'md';

export interface ButtonSizeStyle {
	/** Block (vertical) padding. */
	paddingBlock: string;
	/** Inline (horizontal) padding. */
	paddingInline: string;
	fontSize: string;
}

export const BUTTON_SIZE_STYLES: Record<ButtonSize, ButtonSizeStyle> = {
	sm: { paddingBlock: '8px', paddingInline: '16px', fontSize: '0.875rem' },
	md: { paddingBlock: '12px', paddingInline: '24px', fontSize: '1rem' },
	lg: { paddingBlock: '16px', paddingInline: '32px', fontSize: '1.0625rem' },
	xl: { paddingBlock: '20px', paddingInline: '40px', fontSize: '1.1875rem' }
};

/** Border shapes, as SwiftUI's `buttonBorderShape`. */
export const BUTTON_SHAPES = ['capsule', 'circle', 'roundedRect'] as const;

export type ButtonShape = (typeof BUTTON_SHAPES)[number];

export const DEFAULT_BUTTON_SHAPE: ButtonShape = 'capsule';

/** Roles, as SwiftUI's `ButtonRole` (`.cancel`, `.destructive`, `.confirm`). */
export const BUTTON_ROLES = ['cancel', 'destructive', 'confirm'] as const;

export type ButtonRole = (typeof BUTTON_ROLES)[number];

/** Accepted aliases, resolved to a role. `primary` is the audit's name for `confirm`. */
export const BUTTON_ROLE_ALIASES = { primary: 'confirm' } as const satisfies Record<string, ButtonRole>;

/** What the `buttonRole` prop takes: a role or an alias. */
export type ButtonRoleInput = ButtonRole | keyof typeof BUTTON_ROLE_ALIASES;

export interface ButtonBoxStyle {
	/** CSS padding shorthand. */
	padding: string;
	fontSize: string;
	/** CSS border-radius value. */
	radius: string;
	/** CSS aspect-ratio, or null to leave the box unconstrained. */
	aspectRatio: string | null;
}

function own<T extends object>(table: T, key: string): key is Extract<keyof T, string> {
	// hasOwnProperty, not `in`: 'toString' would otherwise pass.
	return Object.prototype.hasOwnProperty.call(table, key);
}

/** The box a size and shape give a Button. Unknown values fall back to md and capsule. */
export function buttonBoxStyle(size: ButtonSize, shape: ButtonShape): ButtonBoxStyle {
	const s = BUTTON_SIZE_STYLES[own(BUTTON_SIZE_STYLES, size) ? size : DEFAULT_BUTTON_SIZE];
	// A circle is as wide as it is tall, so it takes the block padding all round.
	if (shape === 'circle') {
		return { padding: s.paddingBlock, fontSize: s.fontSize, radius: '50%', aspectRatio: '1 / 1' };
	}
	return {
		padding: `${s.paddingBlock} ${s.paddingInline}`,
		fontSize: s.fontSize,
		radius: shape === 'roundedRect' ? CORNER_RADIUS.sm : CORNER_RADIUS.full,
		aspectRatio: null
	};
}

/** The role a `buttonRole` value means, with aliases resolved; anything else is no role. */
export function resolveButtonRole(role: unknown): ButtonRole | undefined {
	if ((BUTTON_ROLES as readonly unknown[]).includes(role)) return role as ButtonRole;
	return own(BUTTON_ROLE_ALIASES, role as string) ? BUTTON_ROLE_ALIASES[role as 'primary'] : undefined;
}

/**
 * Whether activation is blocked. A loading button stays focusable (so focus is
 * not lost mid-action) but does nothing, as a disabled one does.
 */
export function buttonBlocked(disabled: boolean, loading: boolean): boolean {
	return disabled || loading;
}
