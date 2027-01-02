import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { fakeRemoteForm } from "../../../../tests/helpers/fakeRemoteForm";

const h = vi.hoisted(() => ({
	page: { url: new URL("https://example.test/admin/users"), state: {}, data: {} },
	replaceState: vi.fn(),
}));
vi.mock("$app/state", () => ({ page: h.page }));
vi.mock("$app/navigation", () => ({ replaceState: h.replaceState }));
vi.mock("#lib/remote/admin.remote.js", () => ({ manageUser: fakeRemoteForm() }));
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify: vi.fn() }));

const { default: Page } = await import("./+page.svelte");

const user = (
	name: string,
	over: Partial<{
		email: string;
		emailVerified: boolean;
		isActive: boolean;
		isSystemAdmin: boolean;
		createdAt: Date;
		lastSignInAt: Date | null;
		memberships: { account: string; slug: string; role: string; isFounder: boolean }[];
	}> = {},
) => ({
	id: name.toLowerCase(),
	name,
	email: `${name.toLowerCase()}@example.com`,
	emailVerified: true,
	isActive: true,
	isSystemAdmin: false,
	isSuperAdmin: false,
	twoFactorEnabled: false,
	createdAt: new Date(0),
	lastSignInAt: null,
	activity: "active" as const,
	lastActiveAt: null,
	memberships: [],
	...over,
});
const users = [
	user("Ann", {
		isSystemAdmin: true,
		createdAt: new Date(1000),
		lastSignInAt: new Date(9000),
		memberships: [{ account: "The Monsters", slug: "monsters", role: "owner", isFounder: false }],
	}),
	user("Bo", {
		isActive: false,
		createdAt: new Date(3000),
		lastSignInAt: new Date(5000),
		memberships: [{ account: "The Monsters", slug: "monsters", role: "member", isFounder: false }],
	}),
	user("Cy", { emailVerified: false, createdAt: new Date(2000) }),
];
const show = (query = "") => {
	h.page.url = new URL(`https://example.test/admin/users${query}`);
	render(Page, { props: { data: { users, me: "ann", superAdmin: false } } as never });
};
/** The names listed, in order (each row's first link is the user's own page). */
const listed = () =>
	[...document.querySelectorAll('ul a[href^="/admin/users/"]')].map((a) => a.textContent);
const choose = (group: string, name: string) =>
	fireEvent.click(within(screen.getByRole("group", { name: group })).getByRole("button", { name }));

beforeEach(() => {
	h.replaceState.mockReset();
});

describe("the admin's Users page", () => {
	test("lists everyone by name, as the server sends them", () => {
		show();
		expect(listed()).toEqual(["Ann", "Bo", "Cy"]);
	});

	test("searches the name, the address and the accounts a user is in", async () => {
		show();
		const box = screen.getByRole("searchbox", { name: "Search users" });
		await fireEvent.input(box, { target: { value: "monsters" } });
		expect(listed()).toEqual(["Ann", "Bo"]);
		await fireEvent.input(box, { target: { value: "cy@example" } });
		expect(listed()).toEqual(["Cy"]);
		expect(screen.getByRole("status")).toHaveTextContent("1 of 3 users");
	});

	test("filters by status, by a verified address and by role", async () => {
		show();
		await choose("Access", "Suspended");
		expect(listed()).toEqual(["Bo"]);
		await choose("Access", "All");
		await choose("Email", "Unverified");
		expect(listed()).toEqual(["Cy"]);
		await choose("Email", "All");
		await choose("Role", "Admins");
		expect(listed()).toEqual(["Ann"]);
		await choose("Role", "Owners");
		expect(listed()).toEqual(["Ann"]);
		await choose("Role", "No account");
		expect(listed()).toEqual(["Cy"]);
	});

	test("sorts by when they joined and by their last sign-in, never signed in last", async () => {
		show();
		const sort = screen.getByRole("combobox", { name: "Sort" });
		await fireEvent.change(sort, { target: { value: "newest" } });
		expect(listed()).toEqual(["Bo", "Cy", "Ann"]);
		await fireEvent.change(sort, { target: { value: "sign-in" } });
		expect(listed()).toEqual(["Ann", "Bo", "Cy"]);
	});

	test("opens on the view its address names, and says when nothing matches", async () => {
		show("?q=monsters&status=suspended");
		expect(listed()).toEqual(["Bo"]);
		await fireEvent.input(screen.getByRole("searchbox"), { target: { value: "zebra" } });
		expect(listed()).toEqual([]);
		expect(screen.getByText("Nothing matches.")).toBeInTheDocument();
	});
});
