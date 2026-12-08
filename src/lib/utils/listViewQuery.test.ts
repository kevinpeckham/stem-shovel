import { describe, expect, it } from "vite-plus/test";
import type { ListViewConfig } from "./applyListView";
import { listViewFromParams } from "./listViewFromParams";
import { listViewQuery } from "./listViewQuery";

const config: ListViewConfig<{ name: string }> = {
	text: (r) => [r.name],
	sorts: [
		{ id: "name", label: "Name" },
		{ id: "newest", label: "Newest" },
	],
	filters: [
		{
			id: "status",
			label: "Status",
			options: [{ value: "open", label: "Open" }],
			test: () => true,
		},
	],
};

describe("listViewQuery", () => {
	it("is empty for the view a list opens in", () => {
		expect(listViewQuery({ search: "  ", sort: "name", filters: { status: "" } }, config)).toBe("");
	});

	it("carries only what differs from that view", () => {
		expect(listViewQuery({ search: "mary", sort: "name", filters: {} }, config)).toBe("q=mary");
		expect(
			listViewQuery({ search: "a&b c", sort: "newest", filters: { status: "open" } }, config),
		).toBe("q=a%26b+c&sort=newest&status=open");
	});

	it("leaves out what the list does not offer", () => {
		expect(
			listViewQuery(
				{ search: "", sort: "size", filters: { status: "pending", plan: "free" } },
				config,
			),
		).toBe("");
	});

	it("reads back as the view it was written from", () => {
		const state = { search: "mary shelley", sort: "newest", filters: { status: "open" } };
		expect(listViewFromParams(new URLSearchParams(listViewQuery(state, config)), config)).toEqual(
			state,
		);
	});
});
