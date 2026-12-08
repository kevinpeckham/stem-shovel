import { describe, expect, it } from "vite-plus/test";
import { applyListView, type ListViewConfig } from "./applyListView";

interface Row {
	name: string;
	email: string | null;
	status: "open" | "closed";
	votes: number;
	at: Date | null;
}
const rows: Row[] = [
	{ name: "Bass buzz", email: "ann@example.com", status: "open", votes: 2, at: new Date(3000) },
	{ name: "Chart export", email: null, status: "closed", votes: 9, at: new Date(1000) },
	{ name: "bass tuner", email: "bo@example.com", status: "closed", votes: 5, at: null },
	{ name: "Amp presets", email: "ann@example.com", status: "open", votes: 5, at: new Date(2000) },
];
const config: ListViewConfig<Row> = {
	text: (r) => [r.name, r.email],
	sorts: [
		{ id: "default", label: "Status" },
		{ id: "newest", label: "Newest", value: (r) => r.at, dir: "desc" },
		{ id: "votes", label: "Most votes", value: (r) => r.votes, dir: "desc" },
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
		{
			id: "contact",
			label: "Contact",
			options: [{ value: "yes", label: "Left an address" }],
			test: (r) => r.email !== null,
		},
	],
};
const names = (out: Row[]) => out.map((r) => r.name);
const state = (
	over: Partial<{ search: string; sort: string; filters: Record<string, string> }>,
) => ({
	search: "",
	sort: "default",
	filters: {},
	...over,
});

describe("applyListView", () => {
	it("keeps every row in the order it came with nothing asked", () => {
		expect(applyListView(rows, config, state({}))).toEqual(rows);
	});

	it("keeps the rows whose text holds every word of the search", () => {
		expect(names(applyListView(rows, config, state({ search: "BASS" })))).toEqual([
			"Bass buzz",
			"bass tuner",
		]);
		expect(names(applyListView(rows, config, state({ search: "bass ann@" })))).toEqual([
			"Bass buzz",
		]);
	});

	it("keeps the rows every chosen filter passes, with the search", () => {
		expect(names(applyListView(rows, config, state({ filters: { status: "closed" } })))).toEqual([
			"Chart export",
			"bass tuner",
		]);
		expect(
			names(
				applyListView(
					rows,
					config,
					state({ search: "bass", filters: { status: "closed", contact: "yes" } }),
				),
			),
		).toEqual(["bass tuner"]);
	});

	it("leaves out a filter set to nothing, to a value it does not offer, or that the list does not have", () => {
		const out = applyListView(
			rows,
			config,
			state({ filters: { status: "", contact: "maybe", plan: "free" } }),
		);
		expect(out).toEqual(rows);
	});

	it("sorts by the chosen sort in its direction, ties in the order they came, missing values last", () => {
		expect(names(applyListView(rows, config, state({ sort: "votes" })))).toEqual([
			"Chart export",
			"bass tuner",
			"Amp presets",
			"Bass buzz",
		]);
		expect(names(applyListView(rows, config, state({ sort: "newest" })))).toEqual([
			"Bass buzz",
			"Amp presets",
			"Chart export",
			"bass tuner",
		]);
		expect(names(applyListView(rows, config, state({ sort: "name" })))).toEqual([
			"Amp presets",
			"Bass buzz",
			"bass tuner",
			"Chart export",
		]);
	});

	it("keeps the order the rows came in for a sort it does not know", () => {
		expect(applyListView(rows, config, state({ sort: "size" }))).toEqual(rows);
	});
});
