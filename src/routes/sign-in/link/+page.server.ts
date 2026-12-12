import {
	SIGN_IN_LINK_COOKIE,
	SIGN_IN_LINK_MINUTES,
	SIGN_IN_LINK_SPENT,
} from "#lib/constants/signInLink.js";
import { isSignInLinkToken, readSignInLink } from "#lib/utils/readSignInLink.js";
import { safeNext } from "#lib/utils/safeNext.js";
import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

/**
 * Where an emailed sign-in link lands (docs/auth.md, "Sign-in links"). The
 * first request carries the token in its address: it is moved into a
 * short-lived HttpOnly cookie and the request is sent back here without
 * it, so no page that runs scripts (Sentry, analytics) ever has the token
 * in its address. The page then shows one button, the `useSignInLink`
 * form, which spends the token. Nothing here signs anyone in, so a mail
 * scanner that opens the link leaves it good for the person.
 */
export const load: PageServerLoad = ({ url, locals, cookies }) => {
	const token = url.searchParams.get("token");
	const next = safeNext(url.searchParams.get("next"), "/dashboard");
	if (locals.user) redirect(303, next);
	if (token !== null) {
		if (!isSignInLinkToken(token)) redirect(303, SIGN_IN_LINK_SPENT);
		cookies.set(SIGN_IN_LINK_COOKIE, JSON.stringify({ token, next }), {
			path: "/",
			httpOnly: true,
			sameSite: "lax",
			maxAge: SIGN_IN_LINK_MINUTES * 60,
		});
		redirect(303, "/sign-in/link");
	}
	if (!readSignInLink(cookies.get(SIGN_IN_LINK_COOKIE))) redirect(303, SIGN_IN_LINK_SPENT);
	return {};
};
