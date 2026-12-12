import { safeNext } from "./safeNext.js";

/**
 * The address an emailed sign-in link opens, from the one Better Auth's
 * magic-link plugin built (docs/auth.md, "Sign-in links"): the app's own
 * landing page on the same origin, carrying the token and, as `next`, the
 * path to go to afterwards when it is one on this site. The plugin's own
 * address signs in on a GET, which a mail scanner that opens every link
 * would spend before the person does. Null when there is no token.
 */
export function signInLinkUrl(verifyUrl: string): string | null {
	let from: URL;
	try {
		from = new URL(verifyUrl);
	} catch {
		return null;
	}
	const token = from.searchParams.get("token");
	if (!token) return null;
	const to = new URL("/sign-in/link", from.origin);
	to.searchParams.set("token", token);
	const next = safeNext(from.searchParams.get("callbackURL"), "");
	if (next) to.searchParams.set("next", next);
	return to.toString();
}
