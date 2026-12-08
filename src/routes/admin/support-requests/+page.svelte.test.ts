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
vi.mock("#lib/remote/support.remote.js", () => ({
	setSupportStatus: fakeRemoteForm(),
	deleteSupportRequest: fakeRemoteForm(),
}));

const { default: Page } = await import("./+page.svelte");

const request = (
	email: string,
	over: Partial<{
		status: "open" | "closed";
		verifiedBy: "signed-in" | "challenge";
		message: string;
		createdAt: Date;
		sender: { name: string } | null;
		account: { name: string; slug: string } | null;
	}> = {},
) => ({
	id: email,
	email,
	message: "Help",
	status: "open" as const,
	verifiedBy: "signed-in" as const,
	userAgent: "",
	ipAddress: null,
	createdAt: new Date(0),
	sender: null,
	account: null,
	...over,
});
const requests = [
	request("ann@example.com", {
		createdAt: new Date(2000),
		message: "The tuner is flat",
		sender: { name: "Ann" },
		account: { name: "The Monsters", slug: "monsters" },
	}),
	request("bo@example.com", { createdAt: new Date(3000), verifiedBy: "challenge" }),
	request("cy@example.com", { createdAt: new Date(1000), status: "closed" }),
];
const show = (query = "") => {
	h.page.url = new URL(`https://example.test/admin/support-requests${query}`);
	render(Page, { props: { data: { requests } } as never });
};
/** Who wrote, in the order listed. */
const listed = () =>
	[...document.querySelectorAll('ul > li a[href^="mailto:"]')].map((a) => a.textContent);
const choose = (group: string, name: string) =>
	fireEvent.click(within(screen.getByRole("group", { name: group })).getByRole("button", { name }));
const sortBy = (value: string) =>
	fireEvent.change(screen.getByRole("combobox", { name: "Sort" }), { target: { value } });
const search = (value: string) =>
	fireEvent.input(screen.getByRole("searchbox"), { target: { value } });

beforeEach(() => {
	h.replaceState.mockReset();
});

describe("the admin's Support requests page", () => {
	test("lists the requests as the server sends them, open ones first", () => {
		show();
		expect(listed()).toEqual(["ann@example.com", "bo@example.com", "cy@example.com"]);
	});

	test("searches the address, the sender, the account and the message", async () => {
		show();
		await search("monsters");
		expect(listed()).toEqual(["ann@example.com"]);
		await search("tuner flat");
		expect(listed()).toEqual(["ann@example.com"]);
		await search("bo@");
		expect(listed()).toEqual(["bo@example.com"]);
	});

	test("sorts newest or oldest first", async () => {
		show();
		await sortBy("newest");
		expect(listed()).toEqual(["bo@example.com", "ann@example.com", "cy@example.com"]);
		await sortBy("oldest");
		expect(listed()).toEqual(["cy@example.com", "ann@example.com", "bo@example.com"]);
	});

	test("filters by status and by who wrote, a member or a visitor", async () => {
		show("?status=open");
		expect(listed()).toEqual(["ann@example.com", "bo@example.com"]);
		await choose("From", "Visitors");
		expect(listed()).toEqual(["bo@example.com"]);
		await choose("From", "Members");
		expect(listed()).toEqual(["ann@example.com"]);
		await choose("Status", "Closed");
		expect(listed()).toEqual(["cy@example.com"]);
	});
});
