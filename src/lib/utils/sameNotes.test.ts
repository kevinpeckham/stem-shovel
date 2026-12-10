import { describe, expect, test } from "vite-plus/test";
import { sameNotes } from "./sameNotes";

describe("sameNotes", () => {
	test("the same keys, in any order and however often each is listed", () => {
		expect(sameNotes([60, 64, 67], [67, 60, 64])).toBe(true);
		expect(sameNotes([60, 64, 67, 60], [60, 64, 67])).toBe(true);
	});
	test("a key more, a key fewer, or the same chord an octave away is not the same keys", () => {
		expect(sameNotes([60, 64, 67], [60, 64])).toBe(false);
		expect(sameNotes([60, 64], [60, 64, 67])).toBe(false);
		expect(sameNotes([60, 64, 67], [48, 52, 55])).toBe(false);
	});
	test("nothing is the same as nothing", () => {
		expect(sameNotes([], [])).toBe(true);
		expect(sameNotes([], [60])).toBe(false);
	});
});
