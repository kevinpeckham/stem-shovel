import { describe, expect, test } from "vite-plus/test";
import { followScroll } from "./followScroll";

describe("followScroll", () => {
	test("leaves the view alone while the playhead is inside it, short of the right edge's margin", () => {
		expect(followScroll(500, 400, 600)).toBeNull();
		expect(followScroll(400, 400, 600)).toBeNull();
		expect(followScroll(960, 400, 600)).toBeNull();
	});
	test("turns the page when the playhead nears the right edge: the playhead lands 80 px in", () => {
		expect(followScroll(961, 400, 600)).toBe(881);
	});
	test("brings back a playhead left of the view, never before 0", () => {
		expect(followScroll(100, 400, 600)).toBe(20);
		expect(followScroll(30, 400, 600)).toBe(0);
	});
});
