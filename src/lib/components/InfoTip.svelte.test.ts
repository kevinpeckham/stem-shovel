import { render, screen } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vite-plus/test";

// jsdom answers yes to `CSS.supports("anchor-name: --a")` and lays nothing out, so the tests run as a
// browser without CSS anchor positioning does: placed by script (the answer is read when the module loads).
vi.spyOn(CSS, "supports").mockReturnValue(false);
const { default: InfoTip } = await import("./InfoTip.svelte");

/** A `toggle` event as the popover API fires it (jsdom has no popover API, nor ToggleEvent). */
const toggled = (newState: "open" | "closed") => Object.assign(new Event("toggle"), { newState });
const rect = (left: number, top: number, width: number, height: number) =>
	({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;

// jsdom has no popover API: the tests cover the wiring and the scripted placement, a browser the opening.
describe("InfoTip", () => {
	test("a named button targets a popover holding the text", () => {
		render(InfoTip, { text: "Takes are numbered within the idea.", label: "About takes" });
		const button = screen.getByRole("button", { name: "About takes" });
		const target = button.getAttribute("popovertarget");
		expect(target).toMatch(/^info-tip-/);
		const tip = document.getElementById(target ?? "");
		expect(tip).not.toBeNull();
		expect(tip).toHaveAttribute("popover", "auto");
		expect(tip).toHaveTextContent("Takes are numbered within the idea.");
	});

	test("without CSS anchoring the open tip sits under its button and follows it as the page scrolls, until it closes", () => {
		render(InfoTip, { text: "Takes are numbered within the idea.", label: "About takes" });
		const button = screen.getByRole("button", { name: "About takes" });
		const tip = document.getElementById(button.getAttribute("popovertarget") ?? "") as HTMLElement;
		tip.getBoundingClientRect = () => rect(0, 0, 288, 100);
		button.getBoundingClientRect = () => rect(200, 300, 18, 18);

		tip.dispatchEvent(toggled("open"));
		expect(tip.style.top).toBe("324px");
		expect(tip.style.left).toBe("200px");

		button.getBoundingClientRect = () => rect(200, 150, 18, 18);
		window.dispatchEvent(new Event("scroll"));
		expect(tip.style.top).toBe("174px");

		tip.dispatchEvent(toggled("closed"));
		button.getBoundingClientRect = () => rect(200, 40, 18, 18);
		window.dispatchEvent(new Event("scroll"));
		expect(tip.style.top).toBe("174px");
	});
});
