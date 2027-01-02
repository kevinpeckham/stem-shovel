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
vi.mock("#lib/remote/admin.remote.js", () => ({
	manageAccount: fakeRemoteForm(),
	setStorageLimit: fakeRemoteForm(),
}));

const { default: Page } = await import("./+page.svelte");

const account = (
	name: string,
	over: Partial<{
		status: "active" | "suspended";
		isFounder: boolean;
		createdAt: Date;
		songs: number;
		bytes: number;
		members: { role: string; name: string; email: string }[];
	}> = {},
) => ({
	id: name.toLowerCase(),
	name,
	slug: name.toLowerCase(),
	status: "active" as const,
	createdAt: new Date(0),
	plan: "free" as const,
	lifetimeFree: false,
	isFounder: false,
	storageLimitBytes: null,
	songs: 0,
	bytes: 0,
	members: [],
	activity: "active" as const,
	lastActiveAt: null,
	canViewDashboard: false,
	...over,
});
const accounts = [
	account("Alpha", {
		createdAt: new Date(1000),
		songs: 2,
		bytes: 500,
		isFounder: true,
		members: [{ role: "owner", name: "Ann", email: "ann@example.com" }],
	}),
	account("Bravo", {
		createdAt: new Date(3000),
		songs: 9,
		bytes: 100,
		status: "suspended",
		members: [
			{ role: "owner", name: "Bo", email: "bo@example.com" },
			{ role: "member", name: "Cy", email: "cy@example.com" },
		],
	}),
	account("Charlie", { createdAt: new Date(2000), songs: 5, bytes: 900 }),
];
Object.assign(accounts[2], { activity: "dormant" });
const show = (query = "") => {
	h.page.url = new URL(`https://example.test/admin/accounts${query}`);
	render(Page, { props: { data: { accounts, me: "ann", superAdmin: false } } as never });
};
/** The accounts listed, in order (each row's first link is the account's projects). */
const listed = () =>
	[...document.querySelectorAll("ul > li")].map(
		(li) => li.querySelector('a[href$="/projects"]')?.textContent,
	);
const choose = (group: string, name: string) =>
	fireEvent.click(within(screen.getByRole("group", { name: group })).getByRole("button", { name }));
const sortBy = (value: string) =>
	fireEvent.change(screen.getByRole("combobox", { name: "Sort" }), { target: { value } });
const search = (value: string) =>
	fireEvent.input(screen.getByRole("searchbox"), { target: { value } });

beforeEach(() => {
	h.replaceState.mockReset();
});

describe("the admin's Accounts page", () => {
	test("lists every account by name, as the server sends them", () => {
		show();
		expect(listed()).toEqual(["Alpha", "Bravo", "Charlie"]);
	});

	test("searches the name and the members' names and addresses", async () => {
		show();
		await search("cy@example");
		expect(listed()).toEqual(["Bravo"]);
		await search("ann");
		expect(listed()).toEqual(["Alpha"]);
		expect(screen.getByRole("status")).toHaveTextContent("1 of 3 accounts");
	});

	test("sorts by age, storage, songs and members", async () => {
		show();
		await sortBy("newest");
		expect(listed()).toEqual(["Bravo", "Charlie", "Alpha"]);
		await sortBy("storage");
		expect(listed()).toEqual(["Charlie", "Alpha", "Bravo"]);
		await sortBy("songs");
		expect(listed()).toEqual(["Bravo", "Charlie", "Alpha"]);
		await sortBy("members");
		expect(listed()).toEqual(["Bravo", "Alpha", "Charlie"]);
	});

	test("counts the groups at the top and opens filtered to one", () => {
		show("?activity=dormant");
		expect(listed()).toEqual(["Charlie"]);
		expect(screen.getByText("3 accounts").parentElement).toHaveTextContent(
			"2 active · 0 new · 1 dormant · 0 never activated",
		);
	});
	test("filters by status and by founder, and opens on the view its address names", async () => {
		show("?founder=no&sort=storage");
		expect(listed()).toEqual(["Charlie", "Bravo"]);
		await choose("Access", "Suspended");
		expect(listed()).toEqual(["Bravo"]);
		await choose("Founder", "Founders");
		expect(listed()).toEqual([]);
		expect(screen.getByText("Nothing matches.")).toBeInTheDocument();
	});
});
