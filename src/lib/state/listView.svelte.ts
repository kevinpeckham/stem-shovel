import {
	applyListView,
	type ListViewConfig,
	type ListViewState,
} from "#lib/utils/applyListView.js";
import { listViewFromParams } from "#lib/utils/listViewFromParams.js";
import { listViewQuery } from "#lib/utils/listViewQuery.js";
import type { ListViewUrl } from "#lib/utils/pageQuery.js";

/** How long typing rests before the address is written (Safari refuses more than 100 history writes in 30 seconds). */
const WRITE_AFTER_MS = 250;

/**
 * A list's search, sort and filters, and the rows they leave
 * (utils/applyListView.ts): what components/ListControls.svelte edits and
 * the page draws. It opens on the view the address names and writes each
 * change back to it, so a reload, the Back button from a row's own page
 * and a link sent to someone keep the view. `config` and `rows` are
 * functions so both follow the page's data.
 */
export function createListView<T>(
	config: () => ListViewConfig<T>,
	rows: () => readonly T[],
	url: ListViewUrl,
) {
	const opened = listViewFromParams(url.params, config());
	let search = $state(opened.search);
	let sort = $state(opened.sort);
	let filters = $state<Record<string, string>>({ ...opened.filters });
	const state = $derived<ListViewState>({ search, sort, filters });
	const shown = $derived(applyListView(rows(), config(), state));
	const query = $derived(listViewQuery(state, config()));

	let timer: ReturnType<typeof setTimeout> | undefined;
	let written = listViewQuery(opened, config());
	function changed(): void {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (query === written) return;
			written = query;
			url.write(query);
		}, WRITE_AFTER_MS);
	}

	return {
		get config() {
			return config();
		},
		get search() {
			return search;
		},
		set search(value: string) {
			search = value;
			changed();
		},
		get sort() {
			return sort;
		},
		set sort(id: string) {
			if (!config().sorts.some((s) => s.id === id)) return;
			sort = id;
			changed();
		},
		/** The value chosen for a filter; "" is all of them. */
		filter: (id: string) => filters[id] ?? "",
		setFilter(id: string, value: string): void {
			const filter = config().filters.find((f) => f.id === id);
			if (!filter || (value && !filter.options.some((o) => o.value === value))) return;
			filters[id] = value;
			changed();
		},
		/** Back to the view the list opens in. */
		clear(): void {
			search = "";
			sort = config().sorts[0]?.id ?? "";
			filters = {};
			changed();
		},
		/** The rows to draw. */
		get rows() {
			return shown;
		},
		/** How many rows there are before the search and the filters. */
		get total() {
			return rows().length;
		},
		/** Whether anything is searched, filtered or sorted other than as the list opens. */
		get active() {
			return query !== "";
		},
	};
}

export type ListView<T> = ReturnType<typeof createListView<T>>;
