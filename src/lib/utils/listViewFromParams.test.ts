import { describe, expect, it } from "vite-plus/test";
import type { ListViewConfig } from "./applyListView";
import { listViewFromParams } from "./listViewFromParams";

const config: ListViewConfig<{ name: string }> = {
	text: (r) => [r.name],
	sorts: [
		{ id: "name", label: "Name", value: (r) => r.name },
		{ id: "newest", label: "Newest" },
	],
	filters: [
		{
			id: "status",
			label: "Status",
			options: [
				{ value: "open", label: "Open" },
				{ value: "closed", label: "Closed" },
			],
			test: () => true,
		},
		{ id: "plan", label: "Plan", options: [{ value: "free", label: "Free" }], test: () => true },
	],
};
const from = (query: string) => listViewFromParams(new URLSearchParams(query), config);

describe("listViewFromParams", () => {
	it("opens in the first sort with nothing searched or filtered", () => {
		expect(from("")).toEqual({ search: "", sort: "name", filters: { status: "", plan: "" } });
	});

	it("reads the search, the sort and each filter from the address", () => {
		expect(from("q=mary+shelley&sort=newest&status=closed&plan=free")).toEqual({
			search: "mary shelley",
			sort: "newest",
			filters: { status: "closed", plan: "free" },
		});
	});

	it("falls back for a sort or a filter value the list does not offer", () => {
		expect(from("sort=size&status=pending&tab=2")).toEqual({
			search: "",
			sort: "name",
			filters: { status: "", plan: "" },
		});
	});
});
