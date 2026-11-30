import { describe, expect, test } from "vite-plus/test";
import { viewWindow } from "./viewWindow";

describe("viewWindow", () => {
	test("no zoom asked, no width or no song: no window, the lanes show the whole song", () => {
		expect(viewWindow(0, null, 800, 200)).toBeNull();
		expect(viewWindow(0, 40, 0, 200)).toBeNull();
		expect(viewWindow(0, 40, 800, 0)).toBeNull();
	});
	test("a zoom that shows the whole song anyway is no window", () => {
		expect(viewWindow(0, 4, 800, 200)).toBeNull(); // 200 s at 4 px/s is exactly 800 px
		expect(viewWindow(0, 2, 800, 200)).toBeNull();
	});
	test("the seconds in view from the start, at the zoom over the lane's width", () => {
		expect(viewWindow(30, 40, 800, 200)).toEqual({ start: 30, end: 50 });
	});
	test("the start is kept inside the song", () => {
		expect(viewWindow(-5, 40, 800, 200)).toEqual({ start: 0, end: 20 });
		expect(viewWindow(195, 40, 800, 200)).toEqual({ start: 180, end: 200 });
	});
});
