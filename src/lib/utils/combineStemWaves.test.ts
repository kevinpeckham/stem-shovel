import { describe, expect, test } from "vite-plus/test";
import { combineStemWaves } from "./combineStemWaves";

const wave = (pairs: number[], perSecond = 187.5) => ({ pairs: Int8Array.from(pairs), perSecond });

describe("combineStemWaves", () => {
	test("each bin is the stems' lowest values summed and their highest summed", () => {
		const mix = combineStemWaves([wave([-10, 20, -5, 0]), wave([-30, 40, 0, 7])])!;
		expect(mix.perSecond).toBe(187.5);
		expect([...mix.pairs]).toEqual([-40, 60, -5, 7]);
	});

	test("a sum past full scale stops there, as the row's peaks do at fit", () => {
		const mix = combineStemWaves([wave([-100, 100]), wave([-100, 90])])!;
		expect([...mix.pairs]).toEqual([-127, 127]);
	});

	test("it runs the length of the longest stem; a shorter one adds nothing past its end", () => {
		const mix = combineStemWaves([wave([-1, 2]), wave([-3, 4, -5, 6, 0, 8])])!;
		expect([...mix.pairs]).toEqual([-4, 6, -5, 6, 0, 8]);
	});

	test("null with no stems, and when the stems' files do not share a bin size", () => {
		expect(combineStemWaves([])).toBeNull();
		expect(combineStemWaves([wave([0, 1]), wave([0, 1], 172.27)])).toBeNull();
	});
});
