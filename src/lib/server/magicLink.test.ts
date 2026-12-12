import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { deliverSignInLink, type SignInLinkDeps } from "./magicLink";

const URL =
	"https://www.stemshovel.com/api/auth/magic-link/verify?token=AbCdEf&callbackURL=%2Fdashboard";
const LANDING = "https://www.stemshovel.com/sign-in/link?token=AbCdEf&next=%2Fdashboard";
const user = {
	id: "u1",
	name: "Ada",
	email: "ada@example.com",
	isActive: true,
	emailVerified: true,
	twoFactorEnabled: false,
};

let deps: { [K in keyof SignInLinkDeps]: ReturnType<typeof vi.fn> };
const run = (email = "ada@example.com") =>
	deliverSignInLink({ email, url: URL }, deps as unknown as SignInLinkDeps);

beforeEach(() => {
	deps = {
		userByEmail: vi.fn().mockResolvedValue(user),
		limited: vi.fn().mockResolvedValue(false),
		sendLink: vi.fn().mockResolvedValue(undefined),
		sendTwoFactorNote: vi.fn().mockResolvedValue(undefined),
		sendVerification: vi.fn().mockResolvedValue(undefined),
	};
});

describe("deliverSignInLink", () => {
	test("a user who may have one is sent the link, to the app's landing page and not the sign-in address itself", async () => {
		expect(await run()).toBe("link");
		expect(deps.sendLink).toHaveBeenCalledWith("ada@example.com", LANDING, "Ada");
		expect(deps.sendTwoFactorNote).not.toHaveBeenCalled();
		expect(deps.sendVerification).not.toHaveBeenCalled();
	});
	test("the address is looked up as typed, and mail goes to the address on the user", async () => {
		await run("Ada@Example.com");
		expect(deps.userByEmail).toHaveBeenCalledWith("Ada@Example.com");
		expect(deps.sendLink).toHaveBeenCalledWith("ada@example.com", LANDING, "Ada");
	});
	test("an address nobody has: no mail at all, and nothing counted", async () => {
		deps.userByEmail.mockResolvedValue(null);
		expect(await run("nobody@example.com")).toBe("none");
		expect(deps.limited).not.toHaveBeenCalled();
		expect(deps.sendLink).not.toHaveBeenCalled();
	});
	test("a suspended user: no mail", async () => {
		deps.userByEmail.mockResolvedValue({ ...user, isActive: false });
		expect(await run()).toBe("none");
		expect(deps.sendLink).not.toHaveBeenCalled();
	});
	test("an unverified user gets the verification link, never the sign-in link", async () => {
		const unverified = { ...user, emailVerified: false };
		deps.userByEmail.mockResolvedValue(unverified);
		expect(await run()).toBe("verify");
		expect(deps.sendVerification).toHaveBeenCalledWith(unverified);
		expect(deps.sendLink).not.toHaveBeenCalled();
	});
	test("a user with two-step sign-in gets the note with the way to the sign-in page, and no link", async () => {
		deps.userByEmail.mockResolvedValue({ ...user, twoFactorEnabled: true });
		expect(await run()).toBe("two-factor");
		expect(deps.sendTwoFactorNote).toHaveBeenCalledWith(
			"ada@example.com",
			"https://www.stemshovel.com/sign-in",
			"Ada",
		);
		expect(deps.sendLink).not.toHaveBeenCalled();
	});
	test("past the limit for one user, nothing is sent: an inbox cannot be flooded from many addresses", async () => {
		deps.limited.mockResolvedValue(true);
		expect(await run()).toBe("limited");
		expect(deps.limited).toHaveBeenCalledWith("sign-in-link:u1");
		expect(deps.sendLink).not.toHaveBeenCalled();
	});
	test("an address the plugin built that carries no token sends nothing", async () => {
		expect(
			await deliverSignInLink(
				{ email: "ada@example.com", url: "https://www.stemshovel.com/api/auth/magic-link/verify" },
				deps as unknown as SignInLinkDeps,
			),
		).toBe("none");
		expect(deps.sendLink).not.toHaveBeenCalled();
	});
});
