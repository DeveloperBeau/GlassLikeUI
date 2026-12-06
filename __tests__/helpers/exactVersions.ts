// A full version with optional prerelease and build parts, and nothing before it.
const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** Whether a version spec names one exact version rather than a range. */
export function isExactVersion(spec: string): boolean {
	return EXACT_VERSION.test(spec);
}

/** Lists `name@spec` for every spec in a dependency map, nested overrides included, that is not exact. */
export function inexactVersions(specs: Readonly<Record<string, unknown>>, prefix = ''): string[] {
	return Object.entries(specs).flatMap(([name, spec]) => {
		const path = `${prefix}${name}`;
		if (typeof spec === 'string') return isExactVersion(spec) ? [] : [`${path}@${spec}`];
		if (spec !== null && typeof spec === 'object') {
			return inexactVersions(spec as Record<string, unknown>, `${path} > `);
		}
		return [`${path}@${String(spec)}`];
	});
}
