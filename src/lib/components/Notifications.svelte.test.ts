import { notifications } from "#lib/state/notifications.svelte.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";

/** SvelteKit's `updated`, as the version poll leaves it. */
const h = vi.hoisted(() => ({ updated: { current: false } }));
vi.mock("$app/state", () => ({ updated: h.updated }));

const { default: Notifications } = await import("./Notifications.svelte");
const { versionNotice } = await import("#lib/state/versionNotice.svelte.js");

describe("Notifications", () => {
	beforeEach(() => {
		h.updated.current = false;
		versionNotice.dismissed = false;
		versionNotice.failedImport = false;
		// Snapshot the ids first: dismiss() replaces the list while we iterate.
		for (const id of notifications.items.map((n) => n.id)) notifications.dismiss(id);
	});
	test("renders each notice with its tone and dismisses on click", async () => {
		const user = userEvent.setup();
		render(Notifications);
		notifications.notify("Song settings saved", { timeout: null });
		notifications.notify("Upload failed", { kind: "error" });
		expect(await screen.findByRole("status")).toHaveTextContent("Song settings saved");
		expect(screen.getByRole("alert")).toHaveTextContent("Upload failed");
		await user.click(screen.getAllByRole("button", { name: "Dismiss" })[0]);
		expect(screen.queryByRole("status")).toBeNull();
		expect(screen.getByRole("alert")).toBeInTheDocument();
	});
	test("a newer release out: its notice heads the stack, with Reload", () => {
		h.updated.current = true;
		render(Notifications);
		notifications.notify("Song settings saved", { timeout: null });
		const [first] = screen.getAllByRole("status");
		expect(first).toHaveTextContent("A new version of Stem Shovel is ready.");
		expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
	});
	test("the notice dismissed: the stack holds only the other notices", async () => {
		h.updated.current = true;
		const user = userEvent.setup();
		render(Notifications);
		await user.click(screen.getByRole("button", { name: "Dismiss" }));
		expect(versionNotice.showing).toBe(false);
		expect(screen.queryByRole("status")).toBeNull();
	});
});
