import { describe, expect, test } from "vite-plus/test";
import { pianoShape } from "./pianoShape";

describe("pianoShape", () => {
	test("a chord by its name: its keys in semitones up from C, the root in the first octave", () => {
		expect(pianoShape("C")).toEqual([0, 4, 7]);
		expect(pianoShape("Am")).toEqual([9, 12, 16]);
		expect(pianoShape("G7")).toEqual([7, 11, 14, 17]);
	});
	test("each tone where the name puts it: a ninth a ninth up", () => {
		expect(pianoShape("B♭9")).toEqual([10, 14, 17, 20, 24]);
		expect(pianoShape("Cmaj7")).toEqual([0, 4, 7, 11]);
	});
	test("reads the app's own marks: ♯ and ♭, ° for diminished", () => {
		expect(pianoShape("F♯m")).toEqual([6, 9, 13]);
		expect(pianoShape("B°")).toEqual([11, 14, 17]);
	});
	test("a chord turned over: the bass at the bottom, the other tones close above it", () => {
		expect(pianoShape("C/E")).toEqual([4, 7, 12]);
		expect(pianoShape("C/G")).toEqual([7, 12, 16]);
		expect(pianoShape("Am7/G")).toEqual([7, 9, 12, 16]);
	});
	test("a bass that is not one of the chord's tones goes under the chord", () => {
		expect(pianoShape("D/C")).toEqual([0, 2, 6, 9]);
		expect(pianoShape("C/B♭")).toEqual([10, 12, 16, 19]);
	});
	test("what is not one chord's name has no shape", () => {
		expect(pianoShape("")).toBeNull();
		expect(pianoShape("C + G")).toBeNull();
		expect(pianoShape("Octave 4")).toBeNull();
	});
});
