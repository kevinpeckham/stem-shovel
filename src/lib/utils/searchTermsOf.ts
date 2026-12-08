/** What was typed in a search box as its words, lowercase (a list's search: every word must be found, utils/matchesEveryTerm.ts). */
export function searchTermsOf(search: string): string[] {
	return search.toLowerCase().split(/\s+/).filter(Boolean);
}
