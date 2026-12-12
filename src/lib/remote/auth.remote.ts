import { form, getRequestEvent } from "$app/server";
import { auth } from "#lib/auth.js";
import { SIGN_IN_LINK_COOKIE, SIGN_IN_LINK_SPENT } from "#lib/constants/signInLink.js";
import { readSignInLink } from "#lib/utils/readSignInLink.js";
import { redirect } from "@sveltejs/kit";

/**
 * Signing out is a POST. It used to be a page whose load ended the session,
 * and with `data-sveltekit-preload-data="hover"` on the body, hovering the
 * nav link was enough to sign the user out.
 */
export const signOut = form(async () => {
	const { request } = getRequestEvent();
	try {
		await auth.api.signOut({ headers: request.headers });
	} catch {
		// No session to end (already signed out elsewhere) — still land on the home page.
	}
	redirect(303, "/");
});

/**
 * The Sign in button on an emailed link's landing page (/sign-in/link;
 * docs/auth.md, "Sign-in links"). The token is in the cookie the landing
 * set; the browser is handed to Better Auth's own verify address with it,
 * a server address no page script sees, which spends the token, sets the
 * session and goes on to where the link was going. A token that is spent,
 * expired or made up comes back to the sign-in page, which says so. The
 * link's cookie goes either way.
 *
 * Not `auth.api.magicLinkVerify` from here: on dev and staging Better Auth
 * has no fixed base address and reads it from the request it handles, so a
 * direct call fails building its redirect ("Invalid URL", 2026-12-12).
 */
export const useSignInLink = form(async () => {
	const { cookies } = getRequestEvent();
	const link = readSignInLink(cookies.get(SIGN_IN_LINK_COOKIE));
	cookies.delete(SIGN_IN_LINK_COOKIE, { path: "/" });
	if (!link) redirect(303, SIGN_IN_LINK_SPENT);
	const verify = new URLSearchParams({
		token: link.token,
		callbackURL: link.next,
		errorCallbackURL: SIGN_IN_LINK_SPENT,
	});
	redirect(303, `/api/auth/magic-link/verify?${verify}`);
});
