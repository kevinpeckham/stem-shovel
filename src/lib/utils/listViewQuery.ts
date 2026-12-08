import type { ListViewConfig, ListViewState } from "./applyListView.js";

/**
 * A list's view as a query string (no "?"), for the page's address: the
 * search as `q`, the sort unless it is the first, and each chosen filter
 * under its id. Empty for the view the list opens in, so a plain address
 * stays plain. Read back by utils/listViewFromParams.ts.
 */
export function listViewQuery<T>(state: ListViewState, config: ListViewConfig<T>): string {
	const params = new URLSearchParams();
	if (state.search.trim()) params.set("q", state.search);
	if (state.sort !== config.sorts[0]?.id && config.sorts.some((s) => s.id === state.sort))
		params.set("sort", state.sort);
	for (const filter of config.filters) {
		const value = state.filters[filter.id];
		if (value && filter.options.some((o) => o.value === value)) params.set(filter.id, value);
	}
	return params.toString();
}
