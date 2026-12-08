import { matchesEveryTerm } from "./matchesEveryTerm.js";
import { searchTermsOf } from "./searchTermsOf.js";
import { sortRows, type SortDir } from "./sortRows.js";

type Sortable = string | number | Date | null | undefined;

/** One way to order a list. Without `value` it is the order the rows came in (the server's). */
export interface ListSort<T> {
	id: string;
	label: string;
	value?: (row: T) => Sortable;
	/** Ascending unless said. */
	dir?: SortDir;
}

/** One filter over a list: a few named values, one chosen at a time ("" is all of them). */
export interface ListFilter<T> {
	id: string;
	label: string;
	options: readonly { value: string; label: string }[];
	test: (row: T, value: string) => boolean;
}

/** What a list can be searched, sorted and filtered by (components/ListControls.svelte draws it). The first sort is the one it opens in. */
export interface ListViewConfig<T> {
	/** The row's text the search looks through. */
	text: (row: T) => readonly (string | null | undefined)[];
	sorts: readonly ListSort<T>[];
	filters: readonly ListFilter<T>[];
}

/** What was asked of a list: the search as typed, a sort's id, and a value per filter id ("" or absent is all). */
export interface ListViewState {
	search: string;
	sort: string;
	filters: Readonly<Record<string, string>>;
}

/**
 * The rows a list shows: those every chosen filter passes and whose text
 * holds every word of the search, in the chosen sort (missing values last,
 * ties in the order they came). A filter value or a sort the list does
 * not offer is left out, so an old link still shows the list.
 */
export function applyListView<T>(
	rows: readonly T[],
	config: ListViewConfig<T>,
	state: ListViewState,
): T[] {
	const chosen = config.filters
		.map((filter) => ({ filter, value: state.filters[filter.id] ?? "" }))
		.filter(({ filter, value }) => value && filter.options.some((o) => o.value === value));
	const terms = searchTermsOf(state.search);
	const kept = rows.filter(
		(row) =>
			chosen.every(({ filter, value }) => filter.test(row, value)) &&
			matchesEveryTerm(config.text(row), terms),
	);
	const sort = config.sorts.find((s) => s.id === state.sort);
	const value = sort?.value;
	if (!value) return kept;
	return sortRows(
		kept.map((row) => ({ row, by: value(row) })),
		"by",
		sort.dir ?? "asc",
	).map(({ row }) => row);
}
