import { describe, expect, test } from "vite-plus/test";
import { findChord } from "./findChord";

const C3 = 48;
/** The large screen's board: C2 to C6. */
const wide = { low: 36, high: 84 };
/** Three octaves from C3. */
const three = { low: 48, high: 84 };

describe("findChord", () => {
	test("a chord's keys from the board's home C up: root position, the root first", () => {
		expect(findChord("Cm7", C3, wide)).toEqual({
			found: {
				name: "Cm7",
				symbol: "Cm7",
				pitches: ["C", "Eb", "G", "Bb"],
				midis: [48, 51, 55, 58],
				inversion: 0,
				positions: 4,
			},
			hint: null,
		});
		// The root is the first one at or above the home C: G3.
		expect(findChord("G", C3, wide).found?.midis).toEqual([55, 59, 62]);
	});
	test("extensions sit above the octave, where the chord's name puts them", () => {
		// G13: G B D F, then A (the ninth) and E (the thirteenth) an octave up.
		expect(findChord("G13", C3, wide).found?.midis).toEqual([55, 59, 62, 65, 69, 76]);
		expect(findChord("C6/9", C3, wide).found?.midis).toEqual([48, 52, 55, 57, 62]);
	});
	test("reads what a player types: lower case, ♯ and ♭, and the spellings barmark knows", () => {
		expect(findChord("eb", C3, wide).found).toMatchObject({ name: "E♭", midis: [51, 55, 58] });
		expect(findChord(" c♯m7♭5 ", C3, wide).found).toMatchObject({
			name: "C♯m7(♭5)",
			symbol: "C#m7(b5)",
			midis: [49, 52, 55, 59],
		});
		expect(findChord("Cmin7", C3, wide).found?.name).toBe("Cm7");
		expect(findChord("C+", C3, wide).found?.name).toBe("C+");
		expect(findChord("bb", C3, wide).found?.name).toBe("B♭");
	});
	test("a slash chord has its bass under the chord", () => {
		// D over F sharp: the F sharp below the D, then D F♯ A.
		expect(findChord("D/F#", C3, wide).found).toMatchObject({
			name: "D/F♯",
			midis: [42, 50, 54, 57],
		});
	});
	test("stays on the board: a bass that would fall off the bottom takes the chord up an octave", () => {
		expect(findChord("D/F#", C3, three).found?.midis).toEqual([54, 62, 66, 69]);
		// And a chord that would run off the top comes down one, when there is room below.
		expect(findChord("B13", C3, { low: 36, high: 72 }).found?.midis[0]).toBe(47);
	});
	test("an inversion puts the next chord tone in the bass, the rest close above it, and the name gains its bass", () => {
		expect(findChord("Cm7", C3, wide, 1).found).toMatchObject({
			name: "Cm7/E♭",
			symbol: "Cm7/Eb",
			midis: [51, 55, 58, 60],
			inversion: 1,
			positions: 4,
		});
		expect(findChord("Cm7", C3, wide, 2).found).toMatchObject({
			name: "Cm7/G",
			midis: [55, 58, 60, 63],
		});
		expect(findChord("Cm7", C3, wide, 3).found).toMatchObject({
			name: "Cm7/B♭",
			midis: [58, 60, 63, 67],
		});
		// A triad has three positions.
		expect(findChord("C", C3, wide, 2).found).toMatchObject({
			name: "C/G",
			midis: [55, 60, 64],
			positions: 3,
		});
	});
	test("the inversions go round: past the last is root position, and back from root position is the last", () => {
		expect(findChord("Cm7", C3, wide, 4).found).toMatchObject({
			name: "Cm7",
			midis: [48, 51, 55, 58],
			inversion: 0,
		});
		expect(findChord("Cm7", C3, wide, -1).found).toMatchObject({ name: "Cm7/B♭", inversion: 3 });
		expect(findChord("Cm7", C3, wide, 9).found?.inversion).toBe(1);
	});
	test("an extended chord inverts in the order of its name: third, fifth, seventh, then the ninth in the bass", () => {
		// C9 over E: E G B♭, then C and D close above.
		expect(findChord("C9", C3, wide, 1).found).toMatchObject({
			name: "C9/E",
			midis: [52, 55, 58, 60, 62],
			positions: 5,
		});
		expect(findChord("C9", C3, wide, 4).found).toMatchObject({
			name: "C9/D",
			midis: [50, 52, 55, 58, 60],
		});
	});
	test("a typed bass stays under the chord, which inverts above it; the name is as typed", () => {
		// D/F♯, first inversion: the F♯ below still, then F♯ A D.
		expect(findChord("D/F#", C3, wide, 1).found).toMatchObject({
			name: "D/F♯",
			symbol: "D/F#",
			midis: [42, 54, 57, 62],
			inversion: 1,
			positions: 3,
		});
	});
	test("an inversion stays on the board", () => {
		// B over F♯ from B3 would run to D♯5, off a board that ends at C5: it comes down an octave.
		expect(findChord("B", C3, { low: 48, high: 72 }, 2).found?.midis).toEqual([54, 59, 63]);
	});
	test("nothing typed is nothing, with no complaint", () => {
		expect(findChord("", C3, wide)).toEqual({ found: null, hint: null });
		expect(findChord("   ", C3, wide)).toEqual({ found: null, hint: null });
	});
	test("what is no chord says why, in barmark's words", () => {
		expect(findChord("xyz", C3, wide)).toEqual({
			found: null,
			hint: "A chord starts with a root A–G",
		});
		expect(findChord("CM7", C3, wide).hint).toMatch(/write maj/);
		expect(findChord("H", C3, wide).hint).toMatch(/write B/);
	});
});
