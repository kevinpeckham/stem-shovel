import { describe, expect, it } from "vite-plus/test";
import { popoverSides } from "./popoverSides";

const viewport = { width: 1000, height: 800 };
const menu = { width: 260, height: 400 };
/** A 20 px trigger whose top left corner is at (left, top). */
const trigger = (left: number, top: number) => ({ left, top, right: left + 20, bottom: top + 20 });

describe("popoverSides", () => {
	it("keeps the side asked for where the popover fits there", () => {
		expect(
			popoverSides(trigger(100, 100), menu, viewport, { block: "bottom", inline: "right" }),
		).toEqual({
			block: "bottom",
			inline: "right",
		});
		expect(
			popoverSides(trigger(100, 600), menu, viewport, { block: "top", inline: "left" }),
		).toEqual({
			block: "top",
			inline: "left",
		});
	});

	it("opens above a trigger with no room below, and below one with no room above", () => {
		expect(
			popoverSides(trigger(100, 600), menu, viewport, { block: "bottom", inline: "right" }).block,
		).toBe("top");
		expect(
			popoverSides(trigger(100, 100), menu, viewport, { block: "top", inline: "right" }).block,
		).toBe("bottom");
	});

	it("counts the gap: a popover that fits only without it goes to the other side", () => {
		const tall = { width: 1000, height: 1000 };
		// The trigger's foot at 600: 400 px to the viewport's foot, 396 once the 4 px gap is kept.
		expect(
			popoverSides(trigger(100, 580), menu, tall, { block: "bottom", inline: "right" }).block,
		).toBe("top");
		expect(
			popoverSides(trigger(100, 576), menu, tall, { block: "bottom", inline: "right" }).block,
		).toBe("bottom");
	});

	it("takes the roomier side where it fits on neither, the side asked for on a tie", () => {
		const short = { width: 1000, height: 500 };
		expect(
			popoverSides(trigger(100, 300), menu, short, { block: "bottom", inline: "right" }).block,
		).toBe("top");
		expect(
			popoverSides(trigger(100, 150), menu, short, { block: "top", inline: "right" }).block,
		).toBe("bottom");
		expect(
			popoverSides(trigger(100, 240), menu, short, { block: "bottom", inline: "right" }).block,
		).toBe("bottom");
	});

	it("leaves the inline side alone unless told it may change", () => {
		expect(
			popoverSides(trigger(900, 100), menu, viewport, { block: "bottom", inline: "right" }).inline,
		).toBe("right");
	});

	it("flips the inline side at the viewport's edge when it may (a menu at the pointer)", () => {
		const want = { block: "bottom", inline: "right", narrow: "flip" } as const;
		expect(popoverSides(trigger(900, 100), menu, viewport, want).inline).toBe("left");
		expect(popoverSides(trigger(100, 100), menu, viewport, want).inline).toBe("right");
		// Fits on neither side: the side asked for.
		expect(popoverSides(trigger(100, 100), menu, { width: 200, height: 800 }, want).inline).toBe(
			"right",
		);
	});

	it("centers on the trigger where it does not fit beside it and may (an info tip on a phone)", () => {
		const want = { block: "bottom", inline: "right", narrow: "center", edge: 8 } as const;
		expect(
			popoverSides(trigger(300, 100), { width: 288, height: 80 }, { width: 390, height: 800 }, want)
				.inline,
		).toBe("center");
		expect(
			popoverSides(trigger(40, 100), { width: 288, height: 80 }, { width: 390, height: 800 }, want)
				.inline,
		).toBe("right");
	});
});
