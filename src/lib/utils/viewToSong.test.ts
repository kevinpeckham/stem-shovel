import { describe, expect, test } from "vite-plus/test";
import { viewToSong } from "./viewToSong";

describe("viewToSong", () => {
	test("without a view the lane is the whole song", () => {
		expect(viewToSong(0.25, null)).toBe(0.25);
	});
	test("a fraction of the lane is that fraction of the stretch in view", () => {
		expect(viewToSong(0, { from: 0.5, to: 0.75 })).toBe(0.5);
		expect(viewToSong(0.5, { from: 0.5, to: 0.75 })).toBe(0.625);
		expect(viewToSong(1, { from: 0.5, to: 0.75 })).toBe(0.75);
	});
});
