import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const h = vi.hoisted(() => ({
	page: { url: new URL("https://example.test/admin/users?q=mary#top"), state: { panel: 1 } },
	replaceState: vi.fn(),
}));
vi.mock("$app/state", () => ({ page: h.page }));
vi.mock("$app/navigation", () => ({ replaceState: h.replaceState }));

import { pageQuery } from "./pageQuery";

// Braces: a function returned from beforeEach is run as the test's cleanup, and mockReset returns the mock.
beforeEach(() => {
	h.replaceState.mockReset();
});

describe("pageQuery", () => {
	it("reads the query the page opened with", () => {
		expect(pageQuery().params.get("q")).toBe("mary");
	});

	it("writes a query onto the page's own address, keeping its hash and state, without a navigation", () => {
		pageQuery().write("q=shelley&sort=newest");
		expect(h.replaceState).toHaveBeenCalledWith("/admin/users?q=shelley&sort=newest#top", {
			panel: 1,
		});
	});

	it("writes a plain address for an empty query", () => {
		pageQuery().write("");
		expect(h.replaceState).toHaveBeenCalledWith("/admin/users#top", { panel: 1 });
	});

	it("lets a refused write go, thrown or rejected (the address is a convenience)", async () => {
		h.replaceState.mockImplementation(() => {
			throw new Error("SecurityError");
		});
		expect(() => pageQuery().write("q=a")).not.toThrow();
		// SvelteKit's own answers with a promise: a rejection must not go unhandled (the runner fails the test on one).
		h.replaceState.mockImplementation(() => Promise.reject(new Error("SecurityError")));
		expect(() => pageQuery().write("q=b")).not.toThrow();
		await new Promise((done) => setTimeout(done, 0));
		expect(h.replaceState).toHaveBeenCalledTimes(2);
	});
});
