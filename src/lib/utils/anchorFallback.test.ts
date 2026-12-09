import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { PopoverSides } from "./popoverSides";

/** A stand-in for an element: its box, its content's height, and what was written to its style. */
function fakeElement(box: { top: number; height: number }, scrollHeight = box.height) {
	const style = new Map<string, string>();
	return {
		el: {
			getBoundingClientRect: () => ({
				left: 100,
				right: 360,
				width: 260,
				top: box.top,
				bottom: box.top + box.height,
				height: box.height,
			}),
			scrollHeight,
			clientHeight: box.height,
			style: { setProperty: (k: string, v: string) => style.set(k, v) },
		} as unknown as HTMLElement,
		style,
		box,
	};
}

describe("watchPopoverSides", () => {
	const listeners = new Map<string, () => void>();
	const win = {
		innerWidth: 1000,
		innerHeight: 500,
		addEventListener: (type: string, fn: () => void) => listeners.set(type, fn),
		removeEventListener: (type: string) => listeners.delete(type),
	};
	beforeEach(() => {
		win.innerHeight = 500;
		listeners.clear();
		vi.stubGlobal("window", win);
	});
	afterEach(() => vi.unstubAllGlobals());
	const watch = async () => (await import("./anchorFallback")).watchPopoverSides;
	const want = { block: "bottom", inline: "right" } as const;

	it("chooses by the popover's whole height once it is held shorter", async () => {
		const trigger = fakeElement({ top: 300, height: 20 });
		// Held to 170 px, which would fit below; its content is 400 px, which fits better above.
		const menu = fakeElement({ top: 0, height: 170 }, 400);
		const chosen: PopoverSides[] = [];
		(await watch())(menu.el, trigger.el, want, (s) => chosen.push(s));
		expect(chosen).toEqual([{ block: "top", inline: "right" }]);
	});

	it("chooses again as the window resizes, and tells only a change", async () => {
		const trigger = fakeElement({ top: 300, height: 20 });
		const menu = fakeElement({ top: 0, height: 400 });
		const chosen: PopoverSides[] = [];
		(await watch())(menu.el, trigger.el, want, (s) => chosen.push(s));
		expect(chosen).toEqual([{ block: "top", inline: "right" }]); // 176 px below, 296 above
		trigger.box.top = 200; // 276 below now, 196 above
		listeners.get("resize")?.();
		expect(chosen).toEqual([
			{ block: "top", inline: "right" },
			{ block: "bottom", inline: "right" },
		]);
		trigger.box.top = 210;
		listeners.get("resize")?.();
		expect(chosen).toHaveLength(2);
	});
});
