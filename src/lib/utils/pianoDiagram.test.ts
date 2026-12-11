import { describe, expect, test } from "vite-plus/test";
import { pianoDiagram } from "./pianoDiagram";

/** The indexes of the lit white keys, and of the white keys the lit black keys follow. */
const lit = (d: ReturnType<typeof pianoDiagram>) => ({
	whites: d.whites.flatMap((on, i) => (on ? [i] : [])),
	blacks: d.blacks.filter((b) => b.lit).map((b) => b.after),
});

describe("pianoDiagram", () => {
	test("one keyboard for everything, from C up two octaves and a third: seventeen white keys and twelve black", () => {
		const d = pianoDiagram([0, 4, 7]);
		expect(d.whites).toHaveLength(17);
		expect(d.blacks.map((b) => b.after)).toEqual([0, 1, 3, 4, 5, 7, 8, 10, 11, 12, 14, 15]);
		expect(lit(d)).toEqual({ whites: [0, 2, 4], blacks: [] });
		expect(d.pitchClasses).toEqual([0, 4, 7]);
	});
	test("the keyboard holds still (Kevin): E is the third white key and F the fourth, whatever is lit", () => {
		expect(lit(pianoDiagram([4]))).toEqual({ whites: [2], blacks: [] });
		expect(lit(pianoDiagram([5]))).toEqual({ whites: [3], blacks: [] });
		// Em, then F: the F chord one key up from the E, not back at the left edge.
		expect(lit(pianoDiagram([4, 7, 11])).whites).toEqual([2, 4, 6]);
		expect(lit(pianoDiagram([5, 9, 12])).whites).toEqual([3, 5, 7]);
	});
	test("black keys light too", () => {
		// B♭9: B♭ D F A♭ C.
		const d = pianoDiagram([10, 14, 17, 20, 24]);
		expect(lit(d)).toEqual({ whites: [8, 10, 14], blacks: [5, 11] });
		expect(d.pitchClasses).toEqual([10, 2, 5, 8, 0]);
	});
	test("room for an eleventh on the highest root: B, and the E an eleventh above it on the last key", () => {
		expect(lit(pianoDiagram([11, 28]))).toEqual({ whites: [6, 16], blacks: [] });
	});
	test("a tone past the last key comes down an octave", () => {
		// A, and the F♯ a thirteenth above it.
		expect(lit(pianoDiagram([9, 30]))).toEqual({ whites: [5], blacks: [10] });
	});
	test("a key is where it is told to be: one in the second octave is not brought down to the first", () => {
		// The D an octave and a tone above the keyboard's first C.
		expect(lit(pianoDiagram([14]))).toEqual({ whites: [8], blacks: [] });
		// B, then the C above it: the next white key, not back at the left edge.
		expect(lit(pianoDiagram([11])).whites).toEqual([6]);
		expect(lit(pianoDiagram([12])).whites).toEqual([7]);
	});
	test("a key under the first comes up an octave", () => {
		expect(lit(pianoDiagram([-1])).whites).toEqual([6]);
	});
	test("three octaves when asked, for notes mode's two octaves of notes: twenty-one white keys and fifteen black", () => {
		const d = pianoDiagram([0, 35], 3);
		expect(d.whites).toHaveLength(21);
		expect(d.blacks).toHaveLength(15);
		expect(lit(d)).toEqual({ whites: [0, 20], blacks: [] });
		// And nothing folds until past its last key.
		expect(lit(pianoDiagram([30], 3))).toEqual({ whites: [], blacks: [17] });
	});
	test("no keys: the keyboard with nothing lit", () => {
		expect(lit(pianoDiagram([]))).toEqual({ whites: [], blacks: [] });
	});
});
