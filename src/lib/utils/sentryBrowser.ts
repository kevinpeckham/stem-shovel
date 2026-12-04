import { captureException, captureMessage } from "@sentry/sveltekit";

/**
 * The two calls the app makes to Sentry from the browser outside
 * hooks.client.ts. Code that also runs on the server or in tests reaches
 * them with a dynamic import of THIS module
 * (`await import("#lib/utils/sentryBrowser.js")`), never of the SDK: a
 * dynamic import of `@sentry/sveltekit` asks for the SDK's whole
 * namespace, so the bundler can drop nothing from it, and replay,
 * feedback, profiling and the rest stayed in the script every page loads
 * (docs/home-page-load.md). A test beside this file holds the rule.
 */
export { captureException, captureMessage };
