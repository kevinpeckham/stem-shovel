// Client-side Better Auth. No baseURL: it defaults to window.location.origin,
// which is right in dev (several origins) and in production.
import { passkeyClient } from "@better-auth/passkey/client";
import { magicLinkClient, twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/svelte";

export const authClient = createAuthClient({
	plugins: [
		passkeyClient(),
		// An emailed sign-in link: `authClient.signIn.magicLink` (docs/auth.md, "Sign-in links").
		magicLinkClient(),
		twoFactorClient({
			// The sign-in page handles the redirect itself (keeping ?next); this is the fallback.
			onTwoFactorRedirect() {
				window.location.href = "/verify-2fa";
			},
		}),
	],
});
