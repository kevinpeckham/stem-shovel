import { safeNext } from "#lib/utils/safeNext.js";
import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ locals, url }) => {
	const next = safeNext(url.searchParams.get("next"), "/dashboard");
	if (locals.user) redirect(303, next);
	// An emailed sign-in link that could not sign anyone in lands here saying so (docs/auth.md, "Sign-in links").
	return { next, linkSpent: url.searchParams.get("link") === "expired" };
};
