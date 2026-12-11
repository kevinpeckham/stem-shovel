import { describe, expect, test } from "vite-plus/test";
import { CIRCLE_OF_FIFTHS, KEY_CENTER_OPTIONS } from "./circleOfFifths";

describe("KEY_CENTER_OPTIONS", () => {
	test("the key centers for a menu, in rising order from C (Kevin), not round the circle", () => {
		expect(KEY_CENTER_OPTIONS.map((o) => o.label)).toEqual([
			"C",
			"D♭",
			"D",
			"E♭",
			"E",
			"F",
			"G♭",
			"G",
			"A♭",
			"A",
			"B♭",
			"B",
		]);
	});
	test("each option's value is still the key's place on the circle, which is what is stored and shared", () => {
		for (const option of KEY_CENTER_OPTIONS)
			expect(CIRCLE_OF_FIFTHS[Number(option.value)]!.major.label).toBe(option.label);
	});
});
