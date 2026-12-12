import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import "../../../../tests/helpers/fakeServerModules";
import { resetRemoteMocks } from "../../../../tests/helpers/fakeServerModules";

/**
 * Where an emailed sign-in link lands (docs/auth.md, "Sign-in links"): the
 * first request moves the token out of the address into a cookie and comes
 * back clean; the page then shows the button; nothing here signs anyone in.
 */
const { load } = await import("./+page.server");

const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYzAbCdEf";
const event = (search: string, opts: { user?: object | null; cookie?: string } = {}) => {
	const cookies = { get: vi.fn(() => opts.cookie), set: vi.fn(), delete: vi.fn() };
	return {
		url: new URL(`https://www.stemshovel.com/sign-in/link${search}`),
		locals: { user: opts.user ?? null },
		cookies,
	};
};
// The loader is synchronous and throws its redirects; async here so a test can await either outcome.
const run = async (e: ReturnType<typeof event>) => load(e as never);

beforeEach(() => resetRemoteMocks());

describe("/sign-in/link", () => {
	it("moves an arriving token into a short-lived cookie the page's scripts cannot read, and comes back without it", async () => {
		const e = event(`?token=${TOKEN}&next=%2Facct%2Fprojects`);
		await expect(run(e)).rejects.toMatchObject({ status: 303, location: "/sign-in/link" });
		expect(e.cookies.set).toHaveBeenCalledWith(
			"sign_in_link",
			JSON.stringify({ token: TOKEN, next: "/acct/projects" }),
			expect.objectContaining({ path: "/", httpOnly: true, sameSite: "lax", maxAge: 15 * 60 }),
		);
	});
	it("shows the button while the cookie holds a token", async () => {
		const e = event("", { cookie: JSON.stringify({ token: TOKEN, next: "/dashboard" }) });
		expect(await run(e)).toEqual({});
		expect(e.cookies.set).not.toHaveBeenCalled();
	});
	it("with no token anywhere, the sign-in page says the link is spent", async () => {
		await expect(run(event(""))).rejects.toMatchObject({
			status: 303,
			location: "/sign-in?link=expired",
		});
		await expect(run(event("?token=nope"))).rejects.toMatchObject({
			status: 303,
			location: "/sign-in?link=expired",
		});
	});
	it("someone already signed in goes where the link was going, and the token is left unused", async () => {
		const e = event(`?token=${TOKEN}&next=%2Facct%2Fprojects`, { user: { id: "u1" } });
		await expect(run(e)).rejects.toMatchObject({ status: 303, location: "/acct/projects" });
		expect(e.cookies.set).not.toHaveBeenCalled();
		await expect(run(event("", { user: { id: "u1" } }))).rejects.toMatchObject({
			status: 303,
			location: "/dashboard",
		});
	});
});
