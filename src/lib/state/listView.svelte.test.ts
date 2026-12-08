import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { ListViewConfig } from "#lib/utils/applyListView.js";
import { createListView } from "./listView.svelte";

interface Row {
	name: string;
	status: "open" | "closed";
}
const all: Row[] = [
	{ name: "Chart export", status: "closed" },
	{ name: "Bass buzz", status: "open" },
	{ name: "Amp presets", status: "open" },
];
const config: ListViewConfig<Row> = {
	text: (r) => [r.name],
	sorts: [
		{ id: "default", label: "As filed" },
		{ id: "name", label: "Name", value: (r) => r.name },
	],
	filters: [
		{
			id: "status",
			label: "Status",
			options: [
				{ value: "open", label: "Open" },
				{ value: "closed", label: "Closed" },
			],
			test: (r, v) => r.status === v,
		},
	],
};
const make = (query = "", rows: () => Row[] = () => all) => {
	const write = vi.fn();
	const view = createListView(() => config, rows, { params: new URLSearchParams(query), write });
	return { view, write };
};
const names = (rows: readonly Row[]) => rows.map((r) => r.name);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createListView", () => {
	it("opens on every row in the first sort, nothing asked", () => {
		const { view } = make();
		expect(view.rows).toEqual(all);
		expect(view.total).toBe(3);
		expect(view.search).toBe("");
		expect(view.sort).toBe("default");
		expect(view.filter("status")).toBe("");
		expect(view.active).toBe(false);
	});

	it("opens on the view the address names", () => {
		const { view } = make("q=a&sort=name&status=open");
		expect(names(view.rows)).toEqual(["Amp presets", "Bass buzz"]);
		expect(view.active).toBe(true);
	});

	it("narrows and orders the rows as the search, a filter and the sort change", () => {
		const { view } = make();
		view.search = "bass";
		expect(names(view.rows)).toEqual(["Bass buzz"]);
		view.search = "";
		view.setFilter("status", "open");
		expect(names(view.rows)).toEqual(["Bass buzz", "Amp presets"]);
		view.sort = "name";
		expect(names(view.rows)).toEqual(["Amp presets", "Bass buzz"]);
		expect(view.active).toBe(true);
	});

	it("shows the rows as they are now (a row closed, the list reloaded)", () => {
		let rows = $state(all);
		const { view } = make("status=open", () => rows);
		expect(view.rows).toHaveLength(2);
		rows = [all[0]!, { name: "Bass buzz", status: "closed" }, all[2]!];
		expect(names(view.rows)).toEqual(["Amp presets"]);
	});

	it("clears back to the view it opens in", () => {
		const { view } = make("q=a&sort=name&status=open");
		view.clear();
		expect(view.rows).toEqual(all);
		expect(view.active).toBe(false);
	});

	it("writes the view to the address once typing has paused, and a plain address when cleared", () => {
		const { view, write } = make();
		view.search = "b";
		view.search = "ba";
		view.search = "bas";
		expect(write).not.toHaveBeenCalled();
		vi.advanceTimersByTime(300);
		expect(write).toHaveBeenCalledTimes(1);
		expect(write).toHaveBeenLastCalledWith("q=bas");
		view.setFilter("status", "closed");
		vi.advanceTimersByTime(300);
		expect(write).toHaveBeenLastCalledWith("q=bas&status=closed");
		view.clear();
		vi.advanceTimersByTime(300);
		expect(write).toHaveBeenLastCalledWith("");
	});

	it("ignores a sort or a filter value the list does not offer", () => {
		const { view, write } = make();
		view.sort = "size";
		view.setFilter("status", "pending");
		view.setFilter("plan", "free");
		expect(view.sort).toBe("default");
		expect(view.filter("status")).toBe("");
		expect(view.active).toBe(false);
		vi.advanceTimersByTime(300);
		expect(write).not.toHaveBeenCalled();
	});
});
