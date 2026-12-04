// Supports only `*`, `**` and `!`: no braces, `?` or `[...]`, which the configs do not use.
/** Turns one glob (`*` within a folder, `**` across folders) into an anchored pattern. */
function globToRegExp(glob: string): RegExp {
	let source = '';
	for (let i = 0; i < glob.length; i++) {
		const char = glob[i] as string;
		if (char === '*' && glob[i + 1] === '*') {
			source += '.*';
			i++;
			if (glob[i + 1] === '/') i++;
		} else if (char === '*') source += '[^/]*';
		else source += char.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
	}
	return new RegExp(`^${source}$`);
}

/** Keeps the paths that match a positive pattern and no `!` pattern, as Stryker does. */
export function matchGlobs(patterns: readonly string[], paths: readonly string[]): string[] {
	const included = patterns.filter((pattern) => !pattern.startsWith('!')).map(globToRegExp);
	const excluded = patterns
		.filter((pattern) => pattern.startsWith('!'))
		.map((pattern) => globToRegExp(pattern.slice(1)));
	return paths.filter(
		(path) =>
			included.some((pattern) => pattern.test(path)) &&
			!excluded.some((pattern) => pattern.test(path))
	);
}
