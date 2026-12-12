/** What a request for an emailed sign-in link gets: the link, the verification link in its place, a note, or nothing. */
export type MagicLinkPlan = "link" | "verify" | "two-factor" | "none";

/**
 * Who may have an emailed sign-in link (docs/auth.md, "Sign-in links").
 * Only a user who exists and is not suspended gets mail at all. An
 * unverified user gets the verification link instead: Better Auth treats
 * a sign-in link opened by an unverified user as the first proof of the
 * inbox and deletes the password set before it. A user with two-step
 * sign-in gets a note and no link: the link would make a session without
 * the second step.
 */
export function magicLinkPlan(
	user:
		| { isActive: boolean; emailVerified: boolean; twoFactorEnabled?: boolean | null }
		| null
		| undefined,
): MagicLinkPlan {
	if (!user || !user.isActive) return "none";
	if (!user.emailVerified) return "verify";
	if (user.twoFactorEnabled) return "two-factor";
	return "link";
}
