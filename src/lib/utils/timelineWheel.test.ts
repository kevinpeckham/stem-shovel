import { describe, expect, test } from "vite-plus/test";
import { timelineWheel } from "./timelineWheel";

const wheel = (over: Partial<Parameters<typeof timelineWheel>[0]> = {}) =>
	timelineWheel({
		deltaX: 0,
		deltaY: 0,
		deltaMode: 0,
		shiftKey: false,
		zoomKey: false,
		over: true,
		zoomed: true,
		...over,
	});

describe("timelineWheel", () => {
	test("⌘/Ctrl-wheel over the lanes zooms: up (away) in, down out, as in Dawn", () => {
		expect(wheel({ zoomKey: true, deltaY: -3 })).toEqual({ zoom: 1 });
		expect(wheel({ zoomKey: true, deltaY: 3 })).toEqual({ zoom: -1 });
		expect(wheel({ zoomKey: true, deltaY: -3, zoomed: false })).toEqual({ zoom: 1 });
	});
	test("⌘/Ctrl-wheel beside the lanes is the browser's (its page zoom)", () => {
		expect(wheel({ zoomKey: true, deltaY: -3, over: false })).toBeNull();
	});
	test("zoomed in, a sideways swipe or a Shift-wheel pans by its pixels", () => {
		expect(wheel({ deltaX: 30, deltaY: 2 })).toEqual({ pan: 30 });
		expect(wheel({ deltaY: -20, shiftKey: true })).toEqual({ pan: -20 });
		expect(wheel({ deltaX: 2, deltaMode: 1 })).toEqual({ pan: 32 }); // lines, not pixels
	});
	test("a plain wheel scrolls the page; nothing pans at fit or beside the lanes", () => {
		expect(wheel({ deltaY: 40, deltaX: 3 })).toBeNull();
		expect(wheel({ deltaX: 30, zoomed: false })).toBeNull();
		expect(wheel({ deltaX: 30, over: false })).toBeNull();
	});
});
