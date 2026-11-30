import { describe, expect, test } from "vite-plus/test";
import { songToView } from "./songToView";
import { viewToSong } from "./viewToSong";

describe("songToView", () => {
	test("without a view the song fraction is the lane fraction, exactly", () => {
		expect(songToView(0.254, null)).toBe(0.254);
	});
	test("a fraction of the song as a fraction of the lane; outside the view, outside 0..1", () => {
		const view = { from: 0.5, to: 0.75 };
		expect(songToView(0.625, view)).toBe(0.5);
		expect(songToView(0.25, view)).toBe(-1);
		expect(songToView(1, view)).toBe(2);
	});
	test("undoes viewToSong", () => {
		const view = { from: 0.1, to: 0.3 };
		expect(songToView(viewToSong(0.4, view), view)).toBeCloseTo(0.4);
	});
});
