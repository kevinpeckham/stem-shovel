/** How long an emailed sign-in link works, in minutes: the plugin's expiry, the cookie's life and what the email and the page say. */
export const SIGN_IN_LINK_MINUTES = 15;

/**
 * The cookie that carries an emailed link's token from its first request to
 * the Sign in button (docs/auth.md, "Sign-in links"), so the token is never
 * in the address of a page that runs scripts.
 */
export const SIGN_IN_LINK_COOKIE = "sign_in_link";

/** Where a link that cannot sign anyone in lands: the sign-in page, saying so. */
export const SIGN_IN_LINK_SPENT = "/sign-in?link=expired";
