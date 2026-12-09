import { describe, expect, test } from "vite-plus/test";
import { pianoOctaves } from "./pianoOctaves";

describe("pianoOctaves", () => {
	test("two octaves on a narrow board, three from 720 px", () => {
		expect(pianoOctaves(0)).toBe(2);
		expect(pianoOctaves(696)).toBe(2);
		expect(pianoOctaves(720)).toBe(3);
		expect(pianoOctaves(1136)).toBe(3);
	});
	test("four on a large screen: from 1280 px (Kevin, 2026-12-09: 1160 was too soon)", () => {
		expect(pianoOctaves(1160)).toBe(3);
		expect(pianoOctaves(1279)).toBe(3);
		expect(pianoOctaves(1280)).toBe(4);
		expect(pianoOctaves(2352)).toBe(4);
	});
});
