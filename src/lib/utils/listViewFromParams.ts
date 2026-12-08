import type { ListViewConfig, ListViewState } from "./applyListView.js";

/**
 * A list's view as the page's address says it (`?q=…&sort=…&<filter id>=…`,
 * written by utils/listViewQuery.ts): the first sort and nothing searched
 * or filtered where the address says nothing, or names a sort or a value
 * the list does not offer.
 */
export function listViewFromParams<T>(
	params: Pick<URLSearchParams, "get">,
	config: ListViewConfig<T>,
): ListViewState {
	const sort = params.get("sort");
	return {
		search: params.get("q") ?? "",
		sort: config.sorts.some((s) => s.id === sort) ? sort! : (config.sorts[0]?.id ?? ""),
		filters: Object.fromEntries(
			config.filters.map((filter) => {
				const value = params.get(filter.id);
				return [filter.id, filter.options.some((o) => o.value === value) ? value! : ""];
			}),
		),
	};
}
