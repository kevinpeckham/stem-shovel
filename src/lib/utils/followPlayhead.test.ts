import { describe, expect, test } from "vite-plus/test";
import { followPlayhead } from "./followPlayhead";

// 20 s in view over 800 px: 40 px a second.
const view = { start: 10, end: 30 };

describe("followPlayhead", () => {
	test("following, inside the view: nothing moves", () => {
		expect(followPlayhead(20, view, 800, { following: true, held: false })).toEqual({
			start: null,
			following: true,
		});
	});
	test("following, at the right edge: the page turns so the playhead is 80 px (2 s) in", () => {
		expect(followPlayhead(29.5, view, 800, { following: true, held: false })).toEqual({
			start: 27.5,
			following: true,
		});
	});
	test("following, a seek out of view: the view goes to it", () => {
		expect(followPlayhead(100, view, 800, { following: true, held: false }).start).toBe(98);
	});
	test("after the listener scrolled away it stays put, until the playhead walks back into view", () => {
		expect(followPlayhead(50, view, 800, { following: false, held: false })).toEqual({
			start: null,
			following: false,
		});
		expect(followPlayhead(12, view, 800, { following: false, held: false })).toEqual({
			start: null,
			following: true,
		});
	});
	test("while the listener's hand is on the scroll, never", () => {
		expect(followPlayhead(100, view, 800, { following: true, held: true })).toEqual({
			start: null,
			following: false,
		});
	});
});
