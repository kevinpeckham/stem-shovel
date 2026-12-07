import { describe, expect, it, vi } from "vite-plus/test";
import { followLink } from "./followLink";

describe("followLink", () => {
	it("goes within the app when the address is one of its pages", async () => {
		const go = vi.fn(async () => {});
		const leave = vi.fn();
		await followLink("/acct/projects/lp/song?open=chat", go, leave);
		expect(go).toHaveBeenCalledWith("/acct/projects/lp/song?open=chat");
		expect(leave).not.toHaveBeenCalled();
	});

	it("loads the address when the app has no page for it (a file's link, an address a redirect serves)", async () => {
		// What SvelteKit's goto does with `/f/<code>`: it rejects, and the click did nothing (STEM-SHOVEL-89).
		const go = vi.fn(async () => {
			throw new Error("https://svelte.dev/e/kit/navigation_route_missing");
		});
		const leave = vi.fn();
		await expect(followLink("/f/abc123", go, leave)).resolves.toBeUndefined();
		expect(leave).toHaveBeenCalledTimes(1);
		expect(leave).toHaveBeenCalledWith("/f/abc123");
	});
});
