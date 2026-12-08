import { describe, expect, it } from "vite-plus/test";
import { applyListView } from "./applyListView";
import { reportListConfig } from "./reportListConfig";

const row = (over: Partial<Parameters<typeof make>[0]> = {}) => make(over);
function make(over: {
	title?: string;
	body?: string;
	status?: "open" | "complete" | "closed";
	priority?: "high" | "medium" | "low" | null;
	response?: string;
	pageUrl?: string;
	contactEmail?: string | null;
	score?: number;
	approvedAt?: Date | null;
	flags?: string;
	createdAt?: Date;
	reporter?: { name: string; email?: string } | null;
}) {
	return {
		title: "Untitled",
		body: "",
		status: "open" as const,
		priority: null,
		response: "",
		pageUrl: "",
		contactEmail: null,
		score: 0,
		approvedAt: null,
		flags: "",
		createdAt: new Date(0),
		reporter: null,
		...over,
	};
}
const rows = [
	row({
		title: "Loop a section",
		status: "open",
		score: 3,
		priority: "low",
		approvedAt: new Date(5),
		createdAt: new Date(100),
		reporter: { name: "Ann", email: "ann@example.com" },
	}),
	row({
		title: "Dark charts",
		status: "open",
		score: 7,
		priority: "high",
		createdAt: new Date(300),
		body: "The chart is too bright at night",
	}),
	row({
		title: "Export MIDI",
		status: "complete",
		score: 7,
		approvedAt: new Date(9),
		createdAt: new Date(200),
		response: "Shipped in the spring",
		contactEmail: "bo@example.com",
	}),
	row({
		title: "Tabs",
		status: "closed",
		score: -1,
		priority: "medium",
		createdAt: new Date(50),
		pageUrl: "https://example.test/band/songs",
	}),
];
const titles = (out: { title: string }[]) => out.map((r) => r.title);
const ask = (
	kind: "bug" | "feature",
	over: Partial<{ search: string; sort: string; filters: Record<string, string> }>,
) =>
	titles(
		applyListView(rows, reportListConfig(kind), {
			search: "",
			sort: "status",
			filters: {},
			...over,
		}),
	);

describe("reportListConfig", () => {
	it("opens in the order the reports came (open ones first)", () => {
		expect(reportListConfig("bug").sorts[0]).toEqual({ id: "status", label: "Open first" });
		expect(ask("bug", {})).toEqual(titles(rows));
	});

	it("searches the title, the report, our reply, the page, the reporter and their addresses", () => {
		expect(ask("bug", { search: "bright night" })).toEqual(["Dark charts"]);
		expect(ask("bug", { search: "spring" })).toEqual(["Export MIDI"]);
		expect(ask("bug", { search: "band/songs" })).toEqual(["Tabs"]);
		expect(ask("bug", { search: "ann@example" })).toEqual(["Loop a section"]);
		expect(ask("bug", { search: "bo@example" })).toEqual(["Export MIDI"]);
	});

	it("sorts newest or oldest first", () => {
		expect(ask("bug", { sort: "newest" })).toEqual([
			"Dark charts",
			"Export MIDI",
			"Loop a section",
			"Tabs",
		]);
		expect(ask("bug", { sort: "oldest" })).toEqual([
			"Tabs",
			"Loop a section",
			"Export MIDI",
			"Dark charts",
		]);
	});

	it("filters by status", () => {
		expect(ask("bug", { filters: { status: "open" } })).toEqual(["Loop a section", "Dark charts"]);
		expect(ask("bug", { filters: { status: "complete" } })).toEqual(["Export MIDI"]);
		expect(ask("bug", { filters: { status: "closed" } })).toEqual(["Tabs"]);
	});

	it("feature requests also sort by votes and by priority (none last), and filter by approval", () => {
		expect(ask("feature", { sort: "votes" })).toEqual([
			"Dark charts",
			"Export MIDI",
			"Loop a section",
			"Tabs",
		]);
		expect(ask("feature", { sort: "priority" })).toEqual([
			"Dark charts",
			"Tabs",
			"Loop a section",
			"Export MIDI",
		]);
		expect(ask("feature", { filters: { approval: "approved" } })).toEqual([
			"Loop a section",
			"Export MIDI",
		]);
		expect(ask("feature", { filters: { approval: "waiting" } })).toEqual(["Dark charts", "Tabs"]);
	});

	it("bug reports have no votes, priority or approval to ask about", () => {
		const bug = reportListConfig("bug");
		expect(bug.sorts.map((s) => s.id)).toEqual(["status", "newest", "oldest"]);
		expect(bug.filters.map((f) => f.id)).toEqual(["status"]);
		expect(ask("bug", { sort: "votes", filters: { approval: "approved" } })).toEqual(titles(rows));
	});
});
