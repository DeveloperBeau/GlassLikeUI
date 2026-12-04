import type { Ring } from './Ring';

/**
 * One broken architecture rule: an import into an outer ring, a file in no ring, a test file
 * inside the package source, a file of a kind the package is not built from, an import that
 * lands where no ring covers, an import whose target cannot be read from the source, or a scan
 * that found no file at all.
 */
export type LayerViolation =
	| {
			kind: 'outward-import';
			file: string;
			specifier: string;
			target: string;
			fromRing: Ring;
			toRing: Ring;
	  }
	| {
			kind: 'unclassified-file';
			file: string;
	  }
	| {
			kind: 'test-file';
			file: string;
	  }
	| {
			kind: 'unknown-extension';
			file: string;
	  }
	| {
			kind: 'unclassified-import';
			file: string;
			specifier: string;
			target: string;
	  }
	| {
			kind: 'non-literal-import';
			file: string;
			line: number;
			call: string;
	  }
	| {
			kind: 'empty-scan';
	  };
