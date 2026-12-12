import { describe, expect, test } from "vite-plus/test";
import { readSignInLink } from "./readSignInLink";

const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYzAbCdEf";

describe("readSignInLink: the sign-in link cookie's value", () => {
	test("the token and where to go after", () => {
		expect(readSignInLink(JSON.stringify({ token: TOKEN, next: "/acct/projects" }))).toEqual({
			token: TOKEN,
			next: "/acct/projects",
		});
	});
	test("no place to go, or one off this site: the dashboard", () => {
		expect(readSignInLink(JSON.stringify({ token: TOKEN }))?.next).toBe("/dashboard");
		expect(readSignInLink(JSON.stringify({ token: TOKEN, next: "//evil.example" }))?.next).toBe(
			"/dashboard",
		);
		expect(readSignInLink(JSON.stringify({ token: TOKEN, next: 7 }))?.next).toBe("/dashboard");
	});
	test("anything that is not a token is nothing", () => {
		expect(readSignInLink(undefined)).toBeNull();
		expect(readSignInLink("")).toBeNull();
		expect(readSignInLink("not json")).toBeNull();
		expect(readSignInLink(JSON.stringify({ next: "/x" }))).toBeNull();
		expect(readSignInLink(JSON.stringify({ token: "short" }))).toBeNull();
		expect(
			readSignInLink(JSON.stringify({ token: `${TOKEN}&callbackURL=//evil.example` })),
		).toBeNull();
		expect(readSignInLink(JSON.stringify([TOKEN]))).toBeNull();
	});
});
