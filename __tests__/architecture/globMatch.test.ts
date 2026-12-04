import { describe, it, expect } from 'vitest';
import { matchGlobs } from '../helpers/globMatch';

describe('matchGlobs', () => {
	it('matches * within one folder only', () => {
		expect(matchGlobs(['src/lib/actions/*.ts'], ['src/lib/actions/a.ts', 'src/lib/actions/deep/b.ts'])).toEqual([
			'src/lib/actions/a.ts'
		]);
	});

	it('matches ** across any number of folders, including none', () => {
		expect(
			matchGlobs(['src/lib/**/*.ts'], ['src/lib/a.ts', 'src/lib/x/a.ts', 'src/lib/x/y/a.ts', 'src/a.ts'])
		).toEqual(['src/lib/a.ts', 'src/lib/x/a.ts', 'src/lib/x/y/a.ts']);
	});

	it('drops a path that a ! pattern matches', () => {
		expect(
			matchGlobs(['src/lib/**/*.ts', '!src/lib/test-setup.ts'], ['src/lib/test-setup.ts', 'src/lib/a.ts'])
		).toEqual(['src/lib/a.ts']);
	});

	it('reads dots and other regex characters literally', () => {
		expect(matchGlobs(['src/lib/a.ts'], ['src/lib/a.ts', 'src/lib/abts', 'src/lib/a+ts'])).toEqual(['src/lib/a.ts']);
		expect(matchGlobs(['a+b.ts'], ['a+b.ts', 'aab.ts'])).toEqual(['a+b.ts']);
	});

	it('matches nothing without a positive pattern', () => {
		expect(matchGlobs(['!src/lib/a.ts'], ['src/lib/b.ts'])).toEqual([]);
		expect(matchGlobs([], ['src/lib/b.ts'])).toEqual([]);
	});
});
