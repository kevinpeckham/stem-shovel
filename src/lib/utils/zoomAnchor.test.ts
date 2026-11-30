import { describe, expect, test } from "vite-plus/test";
import { zoomAnchor } from "./zoomAnchor";

describe("zoomAnchor", () => {
	test("the scroll offset that keeps a second under the same pixel at the new zoom", () => {
		// 10 s under a pointer 100 px into the lane, at 60 px/s: the lane starts 500 px in.
		expect(zoomAnchor(10, 100, 60)).toBe(500);
	});
	test("can be negative near the start (the caller clamps)", () => {
		expect(zoomAnchor(1, 100, 40)).toBe(-60);
	});
});
