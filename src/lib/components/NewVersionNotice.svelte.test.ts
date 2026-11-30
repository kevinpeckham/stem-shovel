import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

/**
 * The notice a tab shows once it knows a newer release is out. SvelteKit's
 * `updated` is a stand-in: `current` is what the version poll found.
 */
const h = vi.hoisted(() => ({ updated: { current: false } }));
vi.mock("$app/state", () => ({ updated: h.updated }));

const { default: NewVersionNotice } = await import("./NewVersionNotice.svelte");

const reload = vi.fn();
/** The tab goes to the background or comes back, as the browser reports it. */
async function tabBecomes(state: "hidden" | "visible") {
	Object.defineProperty(document, "visibilityState", { configurable: true, value: state });
	await fireEvent(document, new Event("visibilitychange"));
}

beforeEach(() => {
	vi.clearAllMocks();
	h.updated.current = false;
	vi.stubGlobal("location", { reload });
});
afterEach(() => {
	vi.unstubAllGlobals();
	Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
});

describe("NewVersionNotice", () => {
	test("says nothing while the tab runs the current release", () => {
		render(NewVersionNotice);
		expect(screen.queryByRole("status")).toBeNull();
	});

	test("once a newer release is out: says so, and Reload loads the page afresh", async () => {
		h.updated.current = true;
		const user = userEvent.setup();
		render(NewVersionNotice);
		expect(screen.getByRole("status")).toHaveTextContent("A new version of Stem Shovel is ready.");
		await user.click(screen.getByRole("button", { name: "Reload" }));
		expect(reload).toHaveBeenCalledTimes(1);
	});

	test("dismissed, it stays away while the tab is in use and returns when the tab is come back to", async () => {
		h.updated.current = true;
		const user = userEvent.setup();
		render(NewVersionNotice);
		await user.click(screen.getByRole("button", { name: "Dismiss" }));
		expect(screen.queryByRole("status")).toBeNull();
		await tabBecomes("hidden");
		expect(screen.queryByRole("status")).toBeNull();
		await tabBecomes("visible");
		expect(screen.getByRole("status")).toBeInTheDocument();
	});
});
