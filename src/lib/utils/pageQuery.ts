import { replaceState } from "$app/navigation";
import { page } from "$app/state";

/** Where a list's view is kept between visits (state/listView.svelte.ts): the query it opens with, and a way to write it back. */
export interface ListViewUrl {
	/** The address's query when the list opens. */
	params: Pick<URLSearchParams, "get">;
	/** Writes the view's query (no "?"; empty for the view the list opens in). */
	write: (query: string) => void;
}

/**
 * The current page's query, to read once and to write back onto its own
 * address without a navigation: no load runs again, the hash and the
 * page's state stay, and no navigation hook runs (the root layout counts
 * a page view in one). A reload, the Back button and a copied link then
 * carry what was written. A refused write is let go: the address is a
 * convenience, and Safari refuses a burst of them.
 *
 * SvelteKit 3 marks `replaceState` deprecated for
 * `goto(url, { state, shallow: true, replace: true })`, which does run the
 * navigation hooks on every write; this stays on `replaceState` until that
 * is gone (FINDINGS.md).
 */
export function pageQuery(): ListViewUrl {
	return {
		params: page.url.searchParams,
		write(query) {
			const url = `${page.url.pathname}${query ? `?${query}` : ""}${page.url.hash}`;
			try {
				// It answers with a promise, and can throw before the router has started.
				void Promise.resolve(replaceState(url, page.state)).catch(() => {});
			} catch {
				// kept on the page; only the address goes without
			}
		},
	};
}
