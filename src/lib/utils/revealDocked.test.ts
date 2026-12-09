// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { revealDocked } from "./revealDocked";

/** A node whose scrolling into view is recorded, inside a panel (a dialog) of this position, or in none. */
function nodeIn(position: "static" | "fixed" | null) {
	const scroll = vi.fn();
	const node = Object.assign(document.createElement("div"), { scrollIntoView: scroll });
	if (position === null) {
		document.body.append(node);
		return { node, scroll };
	}
	const panel = document.createElement("div");
	panel.setAttribute("role", "dialog");
	panel.style.position = position;
	panel.append(node);
	document.body.append(panel);
	return { node, scroll };
}

describe("revealDocked", () => {
	afterEach(() => document.body.replaceChildren());

	test("in a panel docked in the page, the node is brought into view: it may have opened off screen", () => {
		const { node, scroll } = nodeIn("static");
		revealDocked(node);
		expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: "center" });
	});

	test("in a floating panel nothing scrolls: the panel is on screen wherever the page is", () => {
		const { node, scroll } = nodeIn("fixed");
		revealDocked(node);
		expect(scroll).not.toHaveBeenCalled();
	});

	test("outside any panel nothing scrolls", () => {
		const { node, scroll } = nodeIn(null);
		revealDocked(node);
		expect(scroll).not.toHaveBeenCalled();
	});
});
