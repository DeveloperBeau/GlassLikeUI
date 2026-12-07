/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { componentRules } from '../helpers/componentCss';
import { parseRules } from '../helpers/cssCascade';

/**
 * The library leaves the writing direction to the page: no component rule and
 * no shipped stylesheet sets `direction`. The fuzz properties that read only
 * the direction run with the component styles taken out of jsdom, through
 * detachComponentStyles in __tests__/helpers/fuzzBudget.ts, which is the same
 * only while this holds.
 */
const COMPONENTS: Record<string, string> = import.meta.glob('/src/lib/**/*.svelte', {
	query: '?raw',
	import: 'default',
	eager: true
});
const STYLESHEETS: Record<string, string> = import.meta.glob('/src/lib/**/*.css', {
	query: '?raw',
	import: 'default',
	eager: true
});

const setsDirection = (declarations: Record<string, string>) => 'direction' in declarations;

describe('the writing direction', () => {
	it('reads every component and stylesheet', () => {
		expect(Object.keys(COMPONENTS).length).toBeGreaterThan(40);
		expect(Object.keys(STYLESHEETS)).toContain('/src/lib/styles/glasslikeui.css');
	});

	it('finds a direction declaration where there is one', () => {
		expect(parseRules('.row { direction: rtl; }').some((rule) => setsDirection(rule.declarations))).toBe(true);
		expect(parseRules('.row { flex-direction: row; }').some((rule) => setsDirection(rule.declarations))).toBe(false);
	});

	it('is set by no component rule', () => {
		const setting = Object.entries(COMPONENTS).flatMap(([path, source]) =>
			componentRules(source)
				.filter((rule) => setsDirection(rule.declarations))
				.map((rule) => `${path}: ${rule.selector}`)
		);
		expect(setting).toEqual([]);
	});

	it('is set by no shipped stylesheet', () => {
		const setting = Object.entries(STYLESHEETS).flatMap(([path, css]) =>
			parseRules(css)
				.filter((rule) => setsDirection(rule.declarations))
				.map((rule) => `${path}: ${rule.selector}`)
		);
		expect(setting).toEqual([]);
	});
});
