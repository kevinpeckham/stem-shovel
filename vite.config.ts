import { sentrySvelteKit } from "@sentry/sveltekit/vite";
import adapter from "@sveltejs/adapter-vercel";
import { sveltekit } from "@sveltejs/kit/vite";
import UnoCSS from "unocss/vite";
import { svelteTesting } from "@testing-library/svelte/vite";
import { defineConfig, type Plugin } from "vite-plus";
import { execSync } from "node:child_process";
import pkg from "./package.json" with { type: "json" };
import foldkitLint from "@foldkit/oxlint-plugin/recommended.json" with { type: "json" };

// One config for dev/build (Vite), lint (Oxlint) and format (Oxfmt).
/** Foldkit's recommended lint rules (its JSON gives each level as a plain string). */
const foldkitRules = Object.fromEntries(
	Object.entries(foldkitLint.rules).map(
		([rule, level]) => [rule, level === "off" ? "off" : "error"] as const,
	),
);
/** Where stems, renditions, mixes and demos are served from (any public Blob store). */
const BLOB_STORE = "https://*.public.blob.vercel-storage.com";
/** The private store, reached with presigned URLs (src/lib/server/blob.ts). */
const BLOB_PRIVATE_STORE = "https://*.private.blob.vercel-storage.com";
const production = process.env.NODE_ENV === "production";
/** Vercel Web Analytics' debug script, loaded in dev only (production is same-origin). */
const ANALYTICS_DEBUG_HOST = "https://va.vercel-scripts.com" as const;
/** Sentry's ingest host for this project (the DSN's host; src/hooks.client.ts). */
const SENTRY_INGEST = "https://o4505247956860928.ingest.us.sentry.io" as const;
/** The commit being built, for the footer: Vercel sets it; locally git answers; CI tarballs may have neither. */
function buildSha(): string {
	const fromVercel = process.env.VERCEL_GIT_COMMIT_SHA;
	if (fromVercel) return fromVercel.slice(0, 7);
	try {
		return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
			.toString()
			.trim();
	} catch {
		return "";
	}
}

// CI has no 1Password: it sets SKIP_VARLOCK=1 and runs lint, check and the tests
// (which mock the env) without the plugin. The plugin module reads .env.schema
// the moment it is imported (and complains without a token), so it is imported
// only when it is going to be used. Never set SKIP_VARLOCK for a build.
//
// The tests never get the plugin, on any machine (VITEST is Vitest's own
// flag, set before this file is read): it writes each non-sensitive ENV.X
// into the code as the stage's own value, so a test's mock of "varlock/env"
// could not set VERCEL_ENV or SHORT_LINK_ORIGIN and the hook tests failed
// wherever varlock resolved (FINDINGS.md). The sibling projects keep it out
// of their tests the same way, with a Vitest config of their own.
const varlockPlugins =
	process.env.SKIP_VARLOCK || process.env.VITEST
		? []
		: [
				(await import("@varlock/vite-integration")).varlockVitePlugin({
					ssrInjectMode: "resolved-env",
				}),
			];

// Foldkit's Vite plugin, for development only and only when asked (`FOLDKIT_DEV=1 bun run dev`):
// a machine's Model survives an edit of its own files (docs/foldkit-machines-design-2026-12-02.md).
// As shipped it would rewrite every module and turn every hot update into a full reload, so it is
// held to the machines' Foldkit files (not the bridge's Svelte half, not a first drawing, not a
// test), never runs in a build or under Vitest, and leaves out the devtools overlay, which
// SvelteKit cannot inject (no transformIndexHtml) and whose package is not installed. The MCP
// relay stays off. Unset, one small dev-only stand-in answers the runtime's question instead.
const isMachineFile = (id: string) => {
	const file = id.split("?")[0];
	return file.includes("/src/lib/machines/") && /(?<!\.svelte|\.test|\/snapshot)\.ts$/.test(file);
};
const foldkitDevPlugins =
	process.env.FOLDKIT_DEV && !process.env.VITEST
		? (await import("@foldkit/vite-plugin"))
				.foldkit({ devToolsMcpPort: false })
				.filter((plugin) => plugin.name !== "foldkit:devtools-overlay")
				.map((plugin): Plugin => {
					const { transform, handleHotUpdate } = plugin;
					return {
						...plugin,
						apply: "serve",
						transform:
							plugin.name === "foldkit:view-identity" && typeof transform === "function"
								? function (code, id, options) {
										return isMachineFile(id) ? transform.call(this, code, id, options) : null;
									}
								: transform,
						handleHotUpdate:
							typeof handleHotUpdate === "function"
								? function (context) {
										return context.modules.some(
											(module) => module.file && isMachineFile(module.file),
										)
											? handleHotUpdate.call(this, context)
											: undefined;
									}
								: handleHotUpdate,
					};
				})
		: process.env.VITEST
			? []
			: [
					// In development a Foldkit runtime asks the plugin for a preserved Model before it
					// boots, and with no answer waits 500 ms and warns in the console on every start.
					// Without the plugin this answers "nothing preserved" at once (Foldkit's own reply).
					{
						name: "foldkit:no-preserved-model",
						apply: "serve",
						configureServer(server) {
							server.ws.on("foldkit:request-model", (payload: { id?: unknown } | null, client) => {
								const id = payload?.id;
								if (typeof id === "string") client.send("foldkit:restore-model", { id });
							});
						},
					} satisfies Plugin,
				];

export default defineConfig({
	// The build version shown in the footer (src/lib/components/GlobalFooter.svelte).
	define: {
		__APP_VERSION__: JSON.stringify(pkg.version),
		__BUILD_SHA__: JSON.stringify(buildSha()),
	},
	// Loaded on demand by the chord detector; pre-bundling them at start-up
	// spares the dev server a mid-session re-optimisation (a 504 on first use).
	// Svelte is never pre-bundled and always resolves to one copy: two copies of its
	// server runtime in the dev SSR graph each keep their own `ssr_context`, so a
	// component's onDestroy read a null context the renderer never set (STEM-SHOVEL-7B),
	// and SvelteKit's `page` getters (getContext) threw state_read_outside_render
	// while reading `page.url` in +layout.svelte's <svelte:head> (STEM-SHOVEL-49).
	optimizeDeps: {
		include: ["@spotify/basic-pitch", "@tensorflow/tfjs"],
		exclude: ["svelte"],
	},
	resolve: { dedupe: ["svelte"] },
	// Workers as ES modules (every worker here is created with `type: "module"`),
	// so the score worker's fallback copy of Verovio (7 MB) is a chunk of its
	// own, fetched only if the self-hosted engraver fails (static/engraver), not
	// inlined into the worker every reader downloads.
	worker: { format: "es" },
	// Oxlint. It has no Svelte template linting yet, so .svelte files are only
	// covered by svelte-check (`npm run check`); Oxlint covers .ts/.js/.svelte.ts.
	lint: {
		jsPlugins: [
			{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
			{ name: "foldkit", specifier: "@foldkit/oxlint-plugin" },
		],
		rules: { "vite-plus/prefer-vite-plus-imports": "error" },
		// Foldkit's own rules over the machines (docs/foldkit-machines-design-2026-12-02.md), as
		// its recommended set has them: their tests and the bridge's Svelte half are not Foldkit code.
		overrides: [
			{
				files: ["src/lib/machines/**/*.ts"],
				excludeFiles: ["src/lib/machines/**/*.test.ts", "src/lib/machines/**/*.svelte.ts"],
				rules: foldkitRules,
			},
		],
		options: { typeAware: true, typeCheck: true },
		// Swamp behavior types run on swamp's own Deno (`Deno`, `npm:` specifiers):
		// `~/.swamp/deno/deno check extensions/behaviors/<file>.ts` checks them.
		ignorePatterns: ["extensions/**", ".swamp/**", "static/engraver/**"],
	},
	// Oxfmt. Formats .svelte end to end (script AND template) via the bundled
	// prettier-plugin-svelte — the part Biome couldn't do.
	fmt: {
		useTabs: true, // match the SvelteKit scaffold
		printWidth: 100,
		svelte: true, // needs the `svelte` package present, which SvelteKit provides
		// generated: varlock types, drizzle-kit migrations, the engraver copy (its digest must hold); chart texts: fixtures and the migration's output are charts, not markdown to reflow
		ignorePatterns: [
			"src/env.d.ts",
			"drizzle/**",
			"static/engraver/**",
			"tests/fixtures/charts/**",
			"scripts/chart-migration/**",
		],
	},
	// better-auth is pure ESM but Vercel's file tracer (@vercel/nft) resolves
	// its package to package.json alone and never copies dist/, so the function
	// would fail with "Cannot find module 'better-auth'". Bundling it into the
	// server chunk sidesteps the tracer; its dependencies trace fine. effect
	// is bundled for speed: loaded file by file from node_modules it costs
	// about 0.2 s at a cold start, bundled about 18 kB (docs/effect-adoption.md).
	ssr: { noExternal: [/^better-auth(\/|$)/, /^effect(\/|$)/] },
	// Playwright writes its traces and screenshots under .screenshots/ (playwright.config.ts
	// outputDir); the dev server watching them reloaded the page under test (FINDINGS, 2026-10-28).
	// The Sentry triage keeps its records and worktrees (with node_modules) under .sentry-triage/,
	// the report triage its own under .report-triage/.
	server: {
		watch: { ignored: ["**/.screenshots/**", "**/.sentry-triage/**", "**/.report-triage/**"] },
	},
	plugins: [
		// Sentry (docs/environment.md): instruments load functions and, on Vercel
		// builds only, uploads source maps with SENTRY_AUTH_TOKEN. Before SvelteKit.
		sentrySvelteKit({
			org: "lightning-jar",
			project: "stem-shovel",
			authToken: process.env.SENTRY_AUTH_TOKEN,
			autoUploadSourceMaps: !!process.env.VERCEL && !!process.env.SENTRY_AUTH_TOKEN,
			// No load wrappers: they import @sentry/sveltekit's server entry into every
			// route, which carries the Vite plugin (src/instrumentation.server.ts).
			autoInstrument: false,
		}),
		// varlock replaces Vite's .env loading with .env.schema (validated, typed,
		// secrets pulled from 1Password). Must come before the SvelteKit plugin.
		// `resolved-env` bakes the resolved values into the SSR bundle at build
		// time, encrypted in preview/production (see @encryptInjectedEnv in
		// .env.schema), so Vercel functions need no Blob env vars of their own.
		...varlockPlugins,
		// UnoCSS must come before the SvelteKit plugin so `virtual:uno.css` resolves
		UnoCSS(),
		...foldkitDevPlugins,
		sveltekit({
			compilerOptions: {
				// Runes mode everywhere except node_modules (removable in Svelte 6)
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes("node_modules") ? undefined : true,
				// `await` in components, required by remote functions
				experimental: { async: true },
			},
			// Server mutations/queries are remote functions (*.remote.ts), not form actions;
			// src/instrumentation.server.ts (Sentry) runs before the app on its own since SvelteKit 3.
			experimental: { remoteFunctions: true },
			// Content Security Policy (docs/environment.md). SvelteKit adds a nonce
			// for its own inline script; inline styles stay allowed because
			// `style:` attributes and transitions need them. Audio and uploads
			// talk to Vercel Blob: files come from the public store, client
			// uploads go to Blob's API on vercel.com.
			csp: {
				mode: "auto",
				directives: {
					"default-src": ["self"],
					// Vercel Web Analytics is same-origin in production; dev loads its debug script from Vercel.
					// 'wasm-unsafe-eval' lets the notation worker compile Verovio's WebAssembly (no JavaScript eval).
					"script-src": ["self", "wasm-unsafe-eval", ...(production ? [] : [ANALYTICS_DEBUG_HOST])],
					"style-src": ["self", "unsafe-inline"],
					// Pictures of accounts, artists and songs live in the Blob stores too.
					"img-src": ["self", "data:", "blob:", BLOB_STORE, BLOB_PRIVATE_STORE],
					"font-src": ["self", "data:"],
					"media-src": ["self", "blob:", BLOB_STORE, BLOB_PRIVATE_STORE],
					"connect-src": [
						"self",
						BLOB_STORE,
						BLOB_PRIVATE_STORE,
						"https://vercel.com/api/blob/",
						SENTRY_INGEST,
					],
					// A song's PDFs open in the browser's own reader, framed from the stores (the Docs panel's viewer).
					"frame-src": ["self", BLOB_STORE, BLOB_PRIVATE_STORE],
					"worker-src": ["self", "blob:"],
					"object-src": ["none"],
					"base-uri": ["self"],
					"form-action": ["self"],
					"frame-ancestors": ["none"],
					...(production ? { "upgrade-insecure-requests": true } : {}),
				},
			},
			// A deploy retires the previous build's hashed assets, so a page loaded before it
			// would fetch a missing stylesheet or chunk on its next client-side navigation
			// (unstyled, dark-on-dark). The client polls for a new version and the root layout
			// turns the next navigation into a full page load (docs/environment.md).
			version: {
				name: process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now()),
				pollInterval: 60_000,
			},
			// Vercel runs SvelteKit on Node; Bun is only used locally for install/scripts
			adapter: adapter(),
		}),
	],
	// Vitest (bundled with Vite+, `bun run test`). Two projects, as in
	// replicator: unit tests run in Node; component tests in jsdom with
	// @testing-library/svelte. Naming: `*.test.ts` and `*.svelte.test.ts`,
	// co-located with what they test (helpers in tests/ for the mocks).
	test: {
		// `bun run test:coverage`: V8 coverage over the app's own code (not the tests, the helpers, the
		// generated types or the static worklets), summarised in the terminal and browsable in coverage/.
		coverage: {
			provider: "v8",
			include: ["src/**/*.{ts,svelte}"],
			exclude: ["src/**/*.test.ts", "src/**/*.d.ts", "src/app.d.ts", "src/lib/types/**"],
			reporter: ["text-summary", "html", "json-summary"],
			reportsDirectory: "coverage",
		},
		projects: [
			{
				extends: true,
				test: {
					name: "unit",
					environment: "node",
					include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
					exclude: ["src/**/*.svelte.test.ts"],
				},
			},
			{
				extends: true,
				plugins: [svelteTesting()],
				test: {
					name: "components",
					environment: "jsdom",
					include: ["src/**/*.svelte.test.ts"],
					setupFiles: ["tests/setup-components.ts"],
				},
			},
		],
	},
});
