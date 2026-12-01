import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

/**
 * The client hook: a chunk the current build no longer has is what an open tab
 * meets after a deploy, not a fault, so only a failure with no new version
 * behind it reaches Sentry.
 */

// vi.mock factories are hoisted above imports, so their inputs must be hoisted too.
const h = vi.hoisted(() => ({
	report: vi.fn(),
	check: vi.fn(),
	updated: { current: false },
	breadcrumb: vi.fn(),
	navigating: { to: null as unknown },
	dev: false,
	options: undefined as unknown,
	page: { url: new URL("https://www.stemshovel.com/dashboard") },
}));
vi.mock("$app/env", () => ({
	get dev() {
		return h.dev;
	},
}));
vi.mock("$app/state", () => ({
	updated: {
		check: h.check,
		get current() {
			return h.updated.current;
		},
	},
	navigating: h.navigating,
	page: h.page,
}));
vi.mock("@sentry/sveltekit", () => ({
	init: (options: unknown) => void (h.options = options),
	replayIntegration: () => ({}),
	handleErrorWithSentry: () => h.report,
	addBreadcrumb: h.breadcrumb,
}));

// The hook reads location when it loads (Sentry's environment), so the browser globals go first.
const reload = vi.fn();
const store = new Map<string, string>();
vi.stubGlobal("location", { hostname: "localhost", reload });
vi.stubGlobal("sessionStorage", {
	getItem: (key: string) => store.get(key) ?? null,
	setItem: (key: string, value: string) => void store.set(key, value),
	removeItem: (key: string) => void store.delete(key),
});

// The hook listens for rejections nobody handled (a failed in-page import); the test calls its listener.
const listeners = new Map<string, (event: { reason: unknown }) => unknown>();
vi.stubGlobal(
	"addEventListener",
	(type: string, listener: (event: { reason: unknown }) => unknown) =>
		void listeners.set(type, listener),
);

const { handleError } = await import("./hooks.client");
const { versionNotice } = await import("#lib/state/versionNotice.svelte.js");

const event = {
	params: {},
	url: new URL("https://www.stemshovel.com/"),
	route: { id: "/" as const },
};
const caught = (error: unknown) => ({ kind: "unknown" as const, error, event });
const staleChunk = new TypeError(
	"Failed to fetch dynamically imported module: https://www.stemshovel.com/_app/immutable/nodes/59.D2zoqTsl.js",
);

beforeEach(() => {
	vi.clearAllMocks();
	h.navigating.to = null;
	h.dev = false;
	h.updated.current = false;
	store.clear();
	versionNotice.dismissed = false;
	versionNotice.failedImport = false;
});

describe("handleError", () => {
	it("keeps a chunk retired by a deploy out of Sentry", async () => {
		h.check.mockResolvedValue(true);
		await handleError(caught(staleChunk));
		expect(h.report).not.toHaveBeenCalled();
	});
	it("reloads for a dev-server module that would not load, as a breadcrumb", async () => {
		h.dev = true;
		const devChunk = new TypeError(
			"Failed to fetch dynamically imported module: https://stem-shovel.wr.lj.dev/.svelte-kit/generated/dev/client/nodes/19.js?t=1794087247278",
		);
		await handleError(caught(devChunk));
		expect(reload).toHaveBeenCalledOnce();
		expect(h.breadcrumb).toHaveBeenCalledOnce();
		expect(h.report).not.toHaveBeenCalled();
		expect(h.check).not.toHaveBeenCalled();
	});
	it("reports a dev-server module that still fails right after its reload", async () => {
		h.dev = true;
		h.check.mockResolvedValue(false);
		const devChunk = new TypeError(
			"Failed to fetch dynamically imported module: https://stem-shovel.wr.lj.dev/.svelte-kit/generated/dev/client/nodes/19.js?t=1",
		);
		await handleError(caught(devChunk));
		await handleError(caught(devChunk));
		expect(reload).toHaveBeenCalledOnce();
		expect(h.report).toHaveBeenCalledOnce();
	});
	it("does not reload outside dev", async () => {
		h.check.mockResolvedValue(false);
		await handleError(caught(staleChunk));
		expect(reload).not.toHaveBeenCalled();
		expect(h.report).toHaveBeenCalledOnce();
	});
	it("reports a chunk that failed with no new version out", async () => {
		h.check.mockResolvedValue(false);
		await handleError(caught(staleChunk));
		expect(h.report).toHaveBeenCalledOnce();
	});
	it("reports any other error without asking for the version", async () => {
		await handleError(caught(new Error("boom")));
		expect(h.check).not.toHaveBeenCalled();
		expect(h.report).toHaveBeenCalledOnce();
	});
	it("keeps a preload that got no response out of Sentry, as a breadcrumb", async () => {
		await handleError(caught(new TypeError("Failed to fetch")));
		expect(h.report).not.toHaveBeenCalled();
		expect(h.breadcrumb).toHaveBeenCalledOnce();
	});
	it("keeps a hover preload of another page out of Sentry (STEM-SHOVEL-71)", async () => {
		h.page.url = new URL("https://www.stemshovel.com/releases");
		const preload = {
			params: {},
			url: new URL("https://www.stemshovel.com/docs/copyright-policy"),
			route: { id: "/docs/[slug]" as const },
		};
		await handleError({
			kind: "unknown" as const,
			error: new TypeError("Failed to fetch"),
			event: preload,
		});
		expect(h.report).not.toHaveBeenCalled();
		expect(h.breadcrumb).toHaveBeenCalledWith(
			expect.objectContaining({
				category: "sveltekit.preload",
				message: "Preload of /docs/copyright-policy got no response",
			}),
		);
		h.page.url = new URL("https://www.stemshovel.com/dashboard");
	});
	it("reports a navigation that got no response", async () => {
		h.navigating.to = { url: event.url };
		await handleError(caught(new TypeError("Failed to fetch")));
		expect(h.report).toHaveBeenCalledOnce();
	});
	it("reports an invalidate of the current page that got no response", async () => {
		h.page.url = event.url;
		await handleError(caught(new TypeError("Load failed")));
		expect(h.report).toHaveBeenCalledOnce();
		h.page.url = new URL("https://www.stemshovel.com/dashboard");
	});
});

/**
 * STEM-SHOVEL-1A: a hot update Vite could not apply is left as a breadcrumb in
 * development only. STEM-SHOVEL-1C: an in-page import() of a chunk a deploy
 * retired never reaches handleError; it arrives here as an unhandled rejection.
 */
describe("beforeSend", () => {
	const beforeSend = async (event: object, hint: object = {}) =>
		(
			h.options as {
				beforeSend: (event: object, hint: object) => object | null | Promise<object | null>;
			}
		).beforeSend(event, hint);
	const hmrFailure = {
		exception: {
			values: [
				{
					type: "TypeError",
					value: "Cannot read properties of undefined (reading 'default')",
					stacktrace: {
						frames: [
							{ filename: "/@vite/client" },
							{ filename: "/src/routes/dashboard/+page.svelte" },
						],
					},
				},
			],
		},
	};
	it("drops a failed hot update in development, leaving a breadcrumb", async () => {
		h.dev = true;
		expect(await beforeSend(hmrFailure)).toBeNull();
		expect(h.breadcrumb).toHaveBeenCalledWith(
			expect.objectContaining({
				category: "sveltekit.dev-hmr",
				message: "Hot update of /src/routes/dashboard/+page.svelte failed",
			}),
		);
	});
	it("reports it outside development", async () => {
		expect(await beforeSend(hmrFailure)).toBe(hmrFailure);
		expect(h.breadcrumb).not.toHaveBeenCalled();
	});
	it("reports other errors in development", async () => {
		h.dev = true;
		const other = { exception: { values: [{ type: "Error", value: "boom" }] } };
		expect(await beforeSend(other)).toBe(other);
	});

	const safariChunk = new TypeError("Importing a module script failed.");
	const rejection = {
		exception: { values: [{ type: "TypeError", value: "Importing a module script failed." }] },
	};
	it("drops an in-page import a deploy retired", async () => {
		h.check.mockResolvedValue(true);
		expect(await beforeSend(rejection, { originalException: safariChunk })).toBeNull();
	});
	it("reports a failed import with no new version out", async () => {
		h.check.mockResolvedValue(false);
		expect(await beforeSend(rejection, { originalException: safariChunk })).toBe(rejection);
		expect(versionNotice.failedImport).toBe(false);
	});
	it("reports any other error without asking for the version", async () => {
		const other = { exception: { values: [{ type: "Error", value: "boom" }] } };
		expect(await beforeSend(other, { originalException: new Error("boom") })).toBe(other);
		expect(h.check).not.toHaveBeenCalled();
	});
});

/**
 * The notice is told by the hook's own listener, not by Sentry's beforeSend:
 * Sentry drops an error that repeats the one before it (its dedupe) before
 * beforeSend runs, and a second press of the same control is exactly that.
 */
describe("a rejection nobody handled", () => {
	const safariChunk = new TypeError("Importing a module script failed.");
	const rejected = (reason: unknown) => listeners.get("unhandledrejection")!({ reason });

	it("tells the notice when it is an import a deploy retired", async () => {
		h.check.mockResolvedValue(true);
		await rejected(safariChunk);
		expect(versionNotice.failedImport).toBe(true);
	});
	it("brings a dismissed notice back on a repeat, without asking for the version again", async () => {
		h.updated.current = true;
		versionNotice.dismissed = true;
		await rejected(safariChunk);
		expect(versionNotice.dismissed).toBe(false);
		expect(h.check).not.toHaveBeenCalled();
	});
	it("says nothing for a failed import with no new version out", async () => {
		h.check.mockResolvedValue(false);
		await rejected(safariChunk);
		expect(versionNotice.failedImport).toBe(false);
	});
	it("says nothing when the version cannot be asked for (offline): the import is then reported as it was", async () => {
		h.check.mockRejectedValue(new TypeError("Failed to fetch"));
		await rejected(safariChunk);
		expect(versionNotice.failedImport).toBe(false);
		const beforeSend = (
			h.options as { beforeSend: (e: object, hint: object) => Promise<object | null> }
		).beforeSend;
		const event = { exception: { values: [{ type: "TypeError", value: safariChunk.message }] } };
		expect(await beforeSend(event, { originalException: safariChunk })).toBe(event);
	});
	it("says nothing, and asks nothing, for any other rejection", async () => {
		await rejected(new Error("boom"));
		await rejected("a string");
		expect(versionNotice.failedImport).toBe(false);
		expect(h.check).not.toHaveBeenCalled();
	});
});
