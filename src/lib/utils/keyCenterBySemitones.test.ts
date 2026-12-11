import { describe, expect, test } from "vite-plus/test";
import { CIRCLE_OF_FIFTHS } from "#lib/constants/circleOfFifths.js";
import { keyCenterBySemitones } from "./keyCenterBySemitones";

const label = (index: number) => CIRCLE_OF_FIFTHS[index]!.major.label;

describe("keyCenterBySemitones", () => {
	test("a semitone up from a key center is the next key up, wherever it sits on the circle", () => {
		const up = [0];
		for (let i = 0; i < 12; i++) up.push(keyCenterBySemitones(up.at(-1)!, 1));
		expect(up.map(label)).toEqual([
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
			"C",
		]);
	});
	test("a semitone down is the key below, round from C to B", () => {
		expect(label(keyCenterBySemitones(0, -1))).toBe("B");
		expect(label(keyCenterBySemitones(2, -1))).toBe("D♭");
	});
	test("no step is the same key", () => {
		expect(keyCenterBySemitones(9, 0)).toBe(9);
	});
});
