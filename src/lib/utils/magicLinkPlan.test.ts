import { describe, expect, test } from "vite-plus/test";
import { magicLinkPlan } from "./magicLinkPlan";

const user = { isActive: true, emailVerified: true, twoFactorEnabled: false };

describe("magicLinkPlan: what an emailed sign-in link request gets", () => {
	test("a verified, active user with one-step sign-in gets the link", () => {
		expect(magicLinkPlan(user)).toBe("link");
		expect(magicLinkPlan({ ...user, twoFactorEnabled: null })).toBe("link");
	});
	test("an address nobody has gets nothing, and so does a suspended user", () => {
		expect(magicLinkPlan(null)).toBe("none");
		expect(magicLinkPlan(undefined)).toBe("none");
		expect(magicLinkPlan({ ...user, isActive: false })).toBe("none");
	});
	test("an unverified user gets the verification link instead: a sign-in link would cost them their password", () => {
		expect(magicLinkPlan({ ...user, emailVerified: false })).toBe("verify");
	});
	test("a user with two-step sign-in gets no link, only a note: the link would skip the second step", () => {
		expect(magicLinkPlan({ ...user, twoFactorEnabled: true })).toBe("two-factor");
	});
});
