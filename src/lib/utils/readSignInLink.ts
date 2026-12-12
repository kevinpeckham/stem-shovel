import { safeNext } from "./safeNext.js";

/** A sign-in link's token as the plugin makes them (letters; room for another alphabet), and nothing that could carry a second parameter. */
const TOKEN = /^[A-Za-z0-9_-]{16,128}$/;

/** Whether a string could be a sign-in link's token. */
export const isSignInLinkToken = (token: unknown): token is string =>
	typeof token === "string" && TOKEN.test(token);

/**
 * The sign-in link cookie's value (docs/auth.md, "Sign-in links"): the
 * token and the path to go to afterwards, the dashboard when the cookie
 * names none on this site. Null for anything that is not a token.
 */
export function readSignInLink(
	value: string | null | undefined,
): { token: string; next: string } | null {
	if (!value) return null;
	let parsed: unknown;
	try {
		parsed = JSON.parse(value);
	} catch {
		return null;
	}
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
	const { token, next } = parsed as { token?: unknown; next?: unknown };
	if (!isSignInLinkToken(token)) return null;
	return { token, next: safeNext(typeof next === "string" ? next : null, "/dashboard") };
}
