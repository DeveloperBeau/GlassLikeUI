import type { Ring } from './Ring';

/**
 * One broken architecture rule: an import into an outer ring, a file in no ring, an import
 * that lands where no ring covers, an import whose target cannot be read from the source, or
 * a scan that found no source file at all.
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
