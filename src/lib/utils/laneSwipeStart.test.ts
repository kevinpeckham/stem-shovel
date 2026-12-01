import { describe, expect, test } from "vite-plus/test";
import { laneSwipeStart } from "./laneSwipeStart";

/** A finger down at 200, 300 with the view starting at 60 s. */
const down = { x: 200, y: 300, start: 60, panning: false };

describe("laneSwipeStart", () => {
	test("a finger dragged left moves the view later by the pixels dragged, at the lanes' scale", () => {
		expect(laneSwipeStart(down, 100, 302, 50)).toBe(62);
		expect(laneSwipeStart(down, 300, 300, 50)).toBe(58);
	});
	test("null until the finger has gone far enough to be a drag, so a tap still seeks", () => {
		expect(laneSwipeStart(down, 203, 300, 50)).toBeNull();
		expect(laneSwipeStart(down, 193, 300, 50)).toBeNull();
	});
	test("null for a drag that is more up or down than sideways: that one scrolls the page", () => {
		expect(laneSwipeStart(down, 180, 340, 50)).toBeNull();
		expect(laneSwipeStart(down, 180, 280, 50)).toBeNull();
	});
	test("once it is a pan it stays one, back through the start and whatever the finger's height", () => {
		const panning = { ...down, panning: true };
		expect(laneSwipeStart(panning, 202, 380, 50)).toBe(59.96);
		expect(laneSwipeStart(panning, 200, 300, 50)).toBe(60);
	});
});
