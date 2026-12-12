import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import "../../../tests/helpers/fakeServerModules";
import {
	asSignedOut,
	asUser,
	call,
	currentEvent,
	redirected,
} from "../../../tests/helpers/fakeRequestEvent";
import { resetRemoteMocks } from "../../../tests/helpers/fakeServerModules";

/** signOut ends the session behind the request's own cookies and lands on the front page, whatever Better Auth says. */
const remote = await import("./auth.remote");
const { auth } = await import("#lib/auth.js");

beforeEach(resetRemoteMocks);

describe("signOut", () => {
	it("signs the request's session out and redirects home", async () => {
		asUser();
		await expect(call(remote.signOut)).rejects.toMatchObject(redirected("/"));
		expect(auth.api.signOut).toHaveBeenCalledWith({ headers: currentEvent().request.headers });
	});
	it("still lands home when there was no session to end", async () => {
		asSignedOut();
		vi.mocked(auth.api.signOut).mockRejectedValue(new Error("no session"));
		await expect(call(remote.signOut)).rejects.toMatchObject(redirected("/"));
	});
});

/**
 * The Sign in button on an emailed link's landing page: the token comes from the cookie the landing set and the
 * browser is handed to Better Auth's own verify address with it, which signs in and goes on (or back to the sign-in
 * page, which says the link is spent). The cookie goes either way. Better Auth is not called here: on dev and
 * staging it has no fixed base address and takes it from the request it handles itself.
 */
describe("useSignInLink", () => {
	const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYzAbCdEf";
	const withCookie = (value?: string) => {
		asSignedOut();
		currentEvent().cookies.get.mockImplementation((name: string) =>
			name === "sign_in_link" ? value : undefined,
		);
	};
	it("hands the token to Better Auth's verify address, with where to go after and where a refusal lands", async () => {
		withCookie(JSON.stringify({ token: TOKEN, next: "/acct/projects?view=list" }));
		await expect(call(remote.useSignInLink)).rejects.toMatchObject(
			redirected(
				`/api/auth/magic-link/verify?token=${TOKEN}&callbackURL=%2Facct%2Fprojects%3Fview%3Dlist&errorCallbackURL=%2Fsign-in%3Flink%3Dexpired`,
			),
		);
		expect(currentEvent().cookies.delete).toHaveBeenCalledWith("sign_in_link", { path: "/" });
	});
	it("goes to the dashboard when the link named nowhere", async () => {
		withCookie(JSON.stringify({ token: TOKEN }));
		await expect(call(remote.useSignInLink)).rejects.toMatchObject(
			redirected(
				`/api/auth/magic-link/verify?token=${TOKEN}&callbackURL=%2Fdashboard&errorCallbackURL=%2Fsign-in%3Flink%3Dexpired`,
			),
		);
	});
	it("with no cookie, or one that holds no token, lands on the sign-in page saying the link is spent", async () => {
		withCookie(undefined);
		await expect(call(remote.useSignInLink)).rejects.toMatchObject(
			redirected("/sign-in?link=expired"),
		);
		withCookie("not a link");
		await expect(call(remote.useSignInLink)).rejects.toMatchObject(
			redirected("/sign-in?link=expired"),
		);
		expect(currentEvent().cookies.delete).toHaveBeenCalledWith("sign_in_link", { path: "/" });
	});
});
