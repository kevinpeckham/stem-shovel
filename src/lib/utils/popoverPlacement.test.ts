import { describe, expect, test } from "vite-plus/test";
import { popoverPlacement } from "./popoverPlacement";

const trigger = { left: 200, top: 100, right: 220, bottom: 120 };
const viewport = { width: 1000, height: 800 };

describe("popoverPlacement", () => {
	test("under the trigger, lined up with its left edge, a gap away", () => {
		expect(popoverPlacement(trigger, { width: 300, height: 200 }, viewport, { gap: 6 })).toEqual({
			top: 126,
			left: 200,
		});
	});

	test("above the trigger, and lined up with its right edge, when asked", () => {
		expect(
			popoverPlacement(trigger, { width: 150, height: 60 }, viewport, {
				side: "top",
				align: "end",
				gap: 4,
			}),
		).toEqual({ top: 36, left: 70 });
	});

	test("never closer to the top or the left than the gap", () => {
		expect(
			popoverPlacement(trigger, { width: 300, height: 200 }, viewport, {
				side: "top",
				align: "end",
				gap: 4,
			}),
		).toEqual({ top: 4, left: 4 });
	});

	test("without keepInView it may leave the viewport on the right and at the bottom", () => {
		const low = { left: 900, top: 700, right: 920, bottom: 720 };
		expect(popoverPlacement(low, { width: 300, height: 200 }, viewport, { gap: 6 })).toEqual({
			top: 726,
			left: 900,
		});
	});

	test("keepInView pulls it back from the right edge", () => {
		const right = { left: 900, top: 100, right: 920, bottom: 120 };
		expect(
			popoverPlacement(right, { width: 300, height: 200 }, viewport, { gap: 6, keepInView: true }),
		).toEqual({ top: 126, left: 692 });
	});

	test("keepInView opens it above a trigger with no room below", () => {
		const low = { left: 200, top: 700, right: 220, bottom: 720 };
		expect(
			popoverPlacement(low, { width: 300, height: 200 }, viewport, { gap: 6, keepInView: true }),
		).toEqual({ top: 494, left: 200 });
	});

	test("keepInView keeps one taller than the room above on screen from its top", () => {
		const low = { left: 200, top: 150, right: 220, bottom: 170 };
		expect(
			popoverPlacement(low, { width: 300, height: 700 }, viewport, { gap: 6, keepInView: true }),
		).toEqual({ top: 8, left: 200 });
	});
});
