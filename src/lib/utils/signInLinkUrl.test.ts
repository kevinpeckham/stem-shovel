import { describe, expect, test } from "vite-plus/test";
import { signInLinkUrl } from "./signInLinkUrl";

describe("signInLinkUrl: the address an emailed sign-in link opens", () => {
	test("the app's own landing page on the same origin, with the token and where to go after", () => {
		expect(
			signInLinkUrl(
				"https://www.stemshovel.com/api/auth/magic-link/verify?token=AbCdEf&callbackURL=%2Facct%2Fprojects%3Fview%3Dlist",
			),
		).toBe(
			"https://www.stemshovel.com/sign-in/link?token=AbCdEf&next=%2Facct%2Fprojects%3Fview%3Dlist",
		);
		expect(
			signInLinkUrl(
				"http://localhost:5173/api/auth/magic-link/verify?token=T&callbackURL=%2Fdashboard",
			),
		).toBe("http://localhost:5173/sign-in/link?token=T&next=%2Fdashboard");
	});
	test("a place to go that is not a path on this site is left out", () => {
		for (const callback of ["https://evil.example/x", "//evil.example", "/\\evil.example"]) {
			expect(
				signInLinkUrl(
					`https://www.stemshovel.com/api/auth/magic-link/verify?token=T&callbackURL=${encodeURIComponent(callback)}`,
				),
			).toBe("https://www.stemshovel.com/sign-in/link?token=T");
		}
		expect(signInLinkUrl("https://www.stemshovel.com/api/auth/magic-link/verify?token=T")).toBe(
			"https://www.stemshovel.com/sign-in/link?token=T",
		);
	});
	test("no token, or no address at all: nothing", () => {
		expect(signInLinkUrl("https://www.stemshovel.com/api/auth/magic-link/verify")).toBeNull();
		expect(signInLinkUrl("not a url")).toBeNull();
	});
});
