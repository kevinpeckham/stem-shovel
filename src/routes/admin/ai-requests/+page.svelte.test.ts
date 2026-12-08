import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";

const h = vi.hoisted(() => ({
	page: { url: new URL("https://example.test/admin"), state: {}, data: {} },
	replaceState: vi.fn(),
}));
vi.mock("$app/state", () => ({ page: h.page }));
vi.mock("$app/navigation", () => ({ replaceState: h.replaceState }));
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify: vi.fn() }));

const { default: Page } = await import("./+page.svelte");

const call = (
	id: string,
	over: Partial<{
		kind: string;
		model: string;
		prompt: string;
		response: string;
		error: string | null;
		durationMs: number;
		inputTokens: number | null;
		outputTokens: number | null;
		createdAt: Date;
		user: { name: string } | null;
		song: {
			title: string;
			slug: string;
			project: { slug: string; account: { slug: string } };
		} | null;
	}> = {},
) => ({
	id,
	kind: "chart",
	model: "model-a",
	prompt: "",
	response: "",
	parsed: null,
	error: null,
	durationMs: 1000,
	inputTokens: 10,
	outputTokens: 5,
	createdAt: new Date(0),
	user: null,
	song: null,
	...over,
});
const aiRequests = [
	call("one", {
		createdAt: new Date(3000),
		durationMs: 2000,
		inputTokens: 100,
		outputTokens: 50,
		user: { name: "Ann" },
		prompt: "Write the chords of the bridge",
	}),
	call("two", {
		createdAt: new Date(2000),
		kind: "beat",
		durationMs: 9000,
		inputTokens: null,
		outputTokens: null,
		error: "timed out",
	}),
	call("three", {
		createdAt: new Date(1000),
		kind: "key",
		durationMs: 500,
		inputTokens: 900,
		outputTokens: 0,
		song: { title: "Clocks", slug: "clocks", project: { slug: "p", account: { slug: "a" } } },
		response: "E minor",
	}),
];
const show = (query = "") => {
	h.page.url = new URL(`https://example.test/admin/ai-requests${query}`);
	render(Page, { props: { data: { aiRequests } } as never });
};
/** The kinds of the calls listed, in order (a row starts with its kind in bold). */
const listed = () =>
	[...document.querySelectorAll("ul > li")].map((li) => li.querySelector(".font-600")?.textContent);
const choose = (group: string, name: string) =>
	fireEvent.click(within(screen.getByRole("group", { name: group })).getByRole("button", { name }));
const sortBy = (value: string) =>
	fireEvent.change(screen.getByRole("combobox", { name: "Sort" }), { target: { value } });
const search = (value: string) =>
	fireEvent.input(screen.getByRole("searchbox"), { target: { value } });

beforeEach(() => {
	h.replaceState.mockReset();
});

describe("the admin's AI requests page", () => {
	test("lists the calls newest first, as the server sends them", () => {
		show();
		expect(listed()).toEqual(["chart", "beat", "key"]);
	});

	test("searches the kind, the song, the person, the error and the text sent and received", async () => {
		show();
		await search("clocks");
		expect(listed()).toEqual(["key"]);
		await search("ann bridge");
		expect(listed()).toEqual(["chart"]);
		await search("timed out");
		expect(listed()).toEqual(["beat"]);
		await search("e minor");
		expect(listed()).toEqual(["key"]);
		expect(screen.getByRole("status")).toHaveTextContent("1 of 3 calls");
	});

	test("offers the kinds among the calls as a filter, and answered or failed", async () => {
		show();
		const kind = screen.getByRole("group", { name: "Kind" });
		expect(
			within(kind)
				.getAllByRole("button")
				.map((b) => b.textContent),
		).toEqual(["All", "beat", "chart", "key"]);
		await choose("Kind", "key");
		expect(listed()).toEqual(["key"]);
		await choose("Kind", "All");
		await choose("Result", "Failed");
		expect(listed()).toEqual(["beat"]);
		await choose("Result", "Answered");
		expect(listed()).toEqual(["chart", "key"]);
	});

	test("sorts by age, by time taken and by tokens, a call with no count last", async () => {
		show();
		await sortBy("oldest");
		expect(listed()).toEqual(["key", "beat", "chart"]);
		await sortBy("slowest");
		expect(listed()).toEqual(["beat", "chart", "key"]);
		await sortBy("tokens");
		expect(listed()).toEqual(["key", "chart", "beat"]);
	});

	test("opens on the view its address names", () => {
		show("?kind=beat");
		expect(listed()).toEqual(["beat"]);
	});
});
