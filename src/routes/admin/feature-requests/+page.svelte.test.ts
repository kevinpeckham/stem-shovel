import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { fakeRemoteForm } from "../../../../tests/helpers/fakeRemoteForm";

const h = vi.hoisted(() => ({
	page: { url: new URL("https://example.test/admin"), state: {}, data: {} },
	replaceState: vi.fn(),
}));
vi.mock("$app/state", () => ({ page: h.page }));
vi.mock("$app/navigation", () => ({ replaceState: h.replaceState }));
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify: vi.fn() }));
vi.mock("#lib/remote/bugs.remote.js", () => ({
	approveBug: fakeRemoteForm(),
	deleteBug: fakeRemoteForm(),
	respondToBug: fakeRemoteForm(),
	setBugPriority: fakeRemoteForm(),
	setBugStatus: fakeRemoteForm(),
}));

const { default: FeatureRequests } = await import("./+page.svelte");
const { default: BugReports } = await import("../bug-reports/+page.svelte");

const report = (
	title: string,
	over: Partial<{
		status: "open" | "complete" | "closed";
		priority: "high" | "medium" | "low" | null;
		score: number;
		approvedAt: Date | null;
		createdAt: Date;
		body: string;
	}> = {},
) => ({
	id: title,
	kind: "feature",
	title,
	body: "",
	status: "open" as const,
	priority: null,
	response: "",
	pageUrl: "",
	userAgent: "",
	contactEmail: null,
	score: 0,
	approvedAt: null,
	flags: "",
	createdAt: new Date(0),
	reporter: null,
	...over,
});
const reports = [
	report("Loop a section", { score: 3, approvedAt: new Date(5), createdAt: new Date(100) }),
	report("Dark charts", { score: 7, priority: "high", createdAt: new Date(300) }),
	report("Export MIDI", { status: "complete", approvedAt: new Date(9), createdAt: new Date(200) }),
];
const show = (Page: typeof FeatureRequests, path: string, rows = reports) => {
	h.page.url = new URL(`https://example.test/admin/${path}`);
	render(Page, { props: { data: { reports: rows } } as never });
};
/** The titles listed, in order (a title's own text: its priority sits in the same span). */
const listed = () =>
	[...document.querySelectorAll("ul > li")].map((li) =>
		li.querySelector(".font-600")?.firstChild?.textContent?.trim(),
	);
const choose = (group: string, name: string) =>
	fireEvent.click(within(screen.getByRole("group", { name: group })).getByRole("button", { name }));

beforeEach(() => {
	h.replaceState.mockReset();
});

describe("the admin's Feature requests page", () => {
	test("lists the requests as the server sends them, then by votes, and filters by approval and status", async () => {
		show(FeatureRequests, "feature-requests");
		expect(listed()).toEqual(["Loop a section", "Dark charts", "Export MIDI"]);
		await fireEvent.change(screen.getByRole("combobox", { name: "Sort" }), {
			target: { value: "votes" },
		});
		expect(listed()).toEqual(["Dark charts", "Loop a section", "Export MIDI"]);
		await choose("Public page", "Waiting");
		expect(listed()).toEqual(["Dark charts"]);
		await choose("Public page", "All");
		await choose("Status", "Complete");
		expect(listed()).toEqual(["Export MIDI"]);
		expect(screen.getByRole("status")).toHaveTextContent("1 of 3 feature requests");
	});

	test("says nothing matches in place of the list, and None yet only for a list with nothing in it", async () => {
		show(FeatureRequests, "feature-requests?q=zebra");
		expect(listed()).toEqual([]);
		expect(screen.getByText("Nothing matches.")).toBeInTheDocument();
		expect(screen.queryByText("None yet.")).toBeNull();
	});
});

describe("the admin's Bug reports page", () => {
	test("searches and filters by status, with no votes, priority or approval to ask about", async () => {
		show(BugReports, "bug-reports");
		expect(screen.queryByRole("group", { name: "Public page" })).toBeNull();
		const sort = screen.getByRole("combobox", { name: "Sort" }) as HTMLSelectElement;
		expect([...sort.options].map((o) => o.textContent)).toEqual(["Open first", "Newest", "Oldest"]);
		await fireEvent.input(screen.getByRole("searchbox", { name: "Search bug reports" }), {
			target: { value: "midi" },
		});
		expect(listed()).toEqual(["Export MIDI"]);
		expect(screen.getByRole("status")).toHaveTextContent("1 of 3 bug reports");
	});

	test("an empty list has no controls, only None yet", () => {
		show(BugReports, "bug-reports", []);
		expect(screen.queryByRole("searchbox")).toBeNull();
		expect(screen.getByText("None yet.")).toBeInTheDocument();
	});
});
