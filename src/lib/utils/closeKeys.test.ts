import { describe, expect, test } from "vite-plus/test";
import { closeKeys } from "./closeKeys";

describe("closeKeys", () => {
	test("sounding notes brought together: the lowest where it sits in its octave, each other note once in the octave above it", () => {
		// C3 G3 E4, an open voicing of C.
		expect(closeKeys([48, 55, 64])).toEqual([0, 4, 7]);
		// E4 G4 C5 stays as it is.
		expect(closeKeys([64, 67, 72])).toEqual([4, 7, 12]);
	});
	test("a single note is one key", () => {
		expect(closeKeys([62])).toEqual([2]);
	});
	test("two chords at once: every note of both, each once", () => {
		expect(closeKeys([60, 64, 67, 67, 71, 74])).toEqual([0, 2, 4, 7, 11]);
	});
	test("nothing sounding, no keys", () => {
		expect(closeKeys([])).toEqual([]);
	});
});
