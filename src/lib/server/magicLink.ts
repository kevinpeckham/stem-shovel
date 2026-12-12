import { magicLinkPlan, type MagicLinkPlan } from "#lib/utils/magicLinkPlan.js";
import { signInLinkUrl } from "#lib/utils/signInLinkUrl.js";

/** The user as the delivery needs them. */
export interface SignInLinkUser {
	id: string;
	name: string;
	email: string;
	isActive: boolean;
	emailVerified: boolean;
	twoFactorEnabled?: boolean | null;
}

/** What the delivery reaches for, passed in so the rule is testable without a database or a mailer (src/lib/auth.ts supplies them). */
export interface SignInLinkDeps<U extends SignInLinkUser = SignInLinkUser> {
	userByEmail: (email: string) => Promise<U | null | undefined>;
	/** Counts one send for the key and says whether it is over the limit. */
	limited: (key: string) => Promise<boolean>;
	sendLink: (to: string, url: string, name: string) => Promise<void>;
	sendTwoFactorNote: (to: string, signInUrl: string, name: string) => Promise<void>;
	sendVerification: (user: U) => Promise<void>;
}

/**
 * What a request for an emailed sign-in link sends (docs/auth.md, "Sign-in
 * links"), called from the magic-link plugin's `sendMagicLink` with the
 * address typed and the address the plugin built. The request itself is
 * answered the same way whatever happens here, so the form never tells
 * who has an account. `magicLinkPlan` decides who gets what; a user's
 * mail is limited by user, since the plugin's own limit counts by client
 * address only; the link goes to the app's landing page (`signInLinkUrl`).
 * Returns what was done, for the tests.
 */
export async function deliverSignInLink<U extends SignInLinkUser>(
	request: { email: string; url: string },
	deps: SignInLinkDeps<U>,
): Promise<MagicLinkPlan | "limited"> {
	const landing = signInLinkUrl(request.url);
	if (!landing) return "none";
	const user = await deps.userByEmail(request.email);
	const plan = magicLinkPlan(user);
	if (!user || plan === "none") return "none";
	if (await deps.limited(`sign-in-link:${user.id}`)) return "limited";
	if (plan === "verify") await deps.sendVerification(user);
	else if (plan === "two-factor")
		await deps.sendTwoFactorNote(user.email, new URL("/sign-in", landing).toString(), user.name);
	else await deps.sendLink(user.email, landing, user.name);
	return plan;
}
