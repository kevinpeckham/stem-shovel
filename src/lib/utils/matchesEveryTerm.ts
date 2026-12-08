/**
 * Whether every term (lowercase, utils/searchTermsOf.ts) is somewhere in the
 * parts, whatever the case: a row's name, address, message and so on, with
 * the missing ones left out. No terms match everything. (The listing pages
 * of the Lightning Jar site search the same way.)
 */
export function matchesEveryTerm(
	parts: readonly (string | null | undefined)[],
	terms: readonly string[],
): boolean {
	if (terms.length === 0) return true;
	const haystack = parts
		.filter((p) => p)
		.join("\n")
		.toLowerCase();
	return terms.every((term) => haystack.includes(term));
}
