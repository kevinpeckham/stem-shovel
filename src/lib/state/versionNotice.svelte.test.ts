import { beforeEach, describe, expect, test, vi } from "vite-plus/test";

/** SvelteKit's `updated`, as the version poll leaves it. */
const h = vi.hoisted(() => ({ updated: { current: false } }));
vi.mock("$app/state", () => ({ updated: h.updated }));

const { VersionNotice } = await import("./versionNotice.svelte");

describe("VersionNotice", () => {
	beforeEach(() => {
		h.updated.current = false;
	});

	test("shows only once a newer release is out", () => {
		const notice = new VersionNotice();
		expect(notice.showing).toBe(false);
		h.updated.current = true;
		expect(notice.showing).toBe(true);
	});

	test("dismissed, it hides until the tab is come back to", () => {
		h.updated.current = true;
		const notice = new VersionNotice();
		notice.dismiss();
		expect(notice.showing).toBe(false);
		notice.tabReturned();
		expect(notice.showing).toBe(true);
	});

	test("a failed import marks the notice and brings a dismissed one back", () => {
		h.updated.current = true;
		const notice = new VersionNotice();
		expect(notice.failedImport).toBe(false);
		notice.dismiss();
		notice.importFailed();
		expect(notice.failedImport).toBe(true);
		expect(notice.showing).toBe(true);
	});
});
