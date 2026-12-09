import { describe, expect, test } from "vite-plus/test";
import { pianoOctaves } from "./pianoOctaves";

describe("pianoOctaves", () => {
	test("two octaves on a narrow board, three from 720 px", () => {
		expect(pianoOctaves(0)).toBe(2);
		expect(pianoOctaves(696)).toBe(2);
		expect(pianoOctaves(720)).toBe(3);
		expect(pianoOctaves(1136)).toBe(3);
	});
	test("four on a large screen: from 1160 px, where a white key is still 40 px wide", () => {
		expect(pianoOctaves(1159)).toBe(3);
		expect(pianoOctaves(1160)).toBe(4);
		expect(pianoOctaves(2352)).toBe(4);
		// 29 white keys in four octaves and the C above.
		expect(1160 / (7 * pianoOctaves(1160) + 1)).toBeCloseTo(40, 0);
	});
});
