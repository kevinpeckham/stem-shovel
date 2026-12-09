import { describe, expect, test } from "vite-plus/test";
import { parseChord } from "barmark";
import { nameChord } from "./chordName";
import { degreeOf, scalePitchClasses } from "./scaleDegrees";
import { tonicPitchClass } from "./tonicPitchClass";

const C = 60;
const key = { root: 0, mode: "major" as const };

describe("nameChord", () => {
	test("a note, an interval, an octave", () => {
		expect(nameChord([C])?.name).toBe("C");
		expect(nameChord([C, C + 7])?.name).toBe("a fifth");
		expect(nameChord([C, C + 4])?.name).toBe("a major third");
		expect(nameChord([C, C + 12])?.name).toBe("C octaves");
	});
	test("triads, sevenths, suspensions, with the numeral in a key", () => {
		expect(nameChord([C, C + 4, C + 7], key)).toMatchObject({ name: "C", numeral: "I" });
		expect(nameChord([C + 2, C + 5, C + 9], key)).toMatchObject({ name: "Dm", numeral: "ii" });
		expect(nameChord([C + 7, C + 11, C + 14, C + 17], key)).toMatchObject({
			name: "G7",
			numeral: "V7",
		});
		expect(nameChord([C + 11, C + 14, C + 17], key)).toMatchObject({
			name: "B°",
			numeral: "vii°",
		});
		expect(nameChord([C, C + 5, C + 7], key)).toMatchObject({ name: "Csus4", numeral: "Isus4" });
		expect(nameChord([C, C + 4, C + 7, C + 11])?.name).toBe("Cmaj7");
		expect(nameChord([C + 9, C + 12, C + 16, C + 19], key)).toMatchObject({
			name: "Am7",
			numeral: "vi7",
		});
		expect(nameChord([C, C + 4, C + 8], key)).toMatchObject({ name: "C+", numeral: "I+" });
	});
	test("an inversion reads as a slash chord, and a chord off the key has no numeral", () => {
		expect(nameChord([C + 4, C + 7, C + 12], key)).toMatchObject({ name: "C/E", numeral: "I" });
		// In C major a D flat major chord is spelled as the key spells it, not as C sharp.
		expect(nameChord([C + 1, C + 5, C + 8], key)).toMatchObject({ name: "D♭", numeral: null });
	});
	test("barmark's chord library names what the app's own table could not: thirteenths, altered and added tones", () => {
		const on = (...semis: number[]) => nameChord(semis.map((i) => C + i))?.name;
		expect(on(0, 4, 7, 10, 14, 21)).toBe("C13");
		expect(on(0, 4, 7, 10, 13)).toBe("C7(♭9)");
		expect(on(0, 4, 7, 10, 15)).toBe("C7(♯9)");
		expect(on(0, 4, 7, 10, 14, 17)).toBe("C9(11)");
		expect(on(0, 4, 6, 10)).toBe("C7(♭5)");
		expect(on(0, 4, 8, 10)).toBe("C+7");
		expect(on(0, 4, 7, 18)).toBe("C(♯11)");
		expect(on(0, 3, 6, 9)).toBe("C°7");
		expect(on(0, 2, 4, 7)).toBe("C(9)");
		expect(on(0, 5, 10, 15)).toBe("F7sus4/C");
	});
	test("a numeral carries the chord's extension and tones; a half-diminished seventh is ø7", () => {
		expect(nameChord([C + 7, C + 11, C + 14, C + 17, C + 20], key)).toMatchObject({
			name: "G7(♭9)",
			numeral: "V7(♭9)",
		});
		expect(nameChord([C + 11, C + 14, C + 17, C + 21], key)).toMatchObject({
			name: "Bm7(♭5)",
			numeral: "viiø7",
		});
		expect(nameChord([C + 5, C + 9, C + 12, C + 16, C + 19], key)).toMatchObject({
			name: "Fmaj9",
			numeral: "IVmaj9",
		});
	});
	test("spelled for the key: flats in a flat key, the key's own letters in a minor one", () => {
		const eFlat = { root: 3, mode: "major" as const };
		expect(nameChord([63, 67, 70], eFlat)).toMatchObject({ name: "E♭", numeral: "I" });
		expect(nameChord([68, 72, 75], eFlat)).toMatchObject({ name: "A♭", numeral: "IV" });
		expect(nameChord([63], eFlat)?.name).toBe("E♭");
		expect(nameChord([63, 75], eFlat)?.name).toBe("E♭ octaves");
		const cMinor = { root: 0, mode: "minor" as const };
		expect(nameChord([C, C + 3, C + 7, C + 10], cMinor)).toMatchObject({
			name: "Cm7",
			numeral: "i7",
			pitches: ["C", "Eb", "G", "Bb"],
		});
		// Without a key, a chord takes its usual spelling.
		expect(nameChord([61, 64, 68])?.name).toBe("C♯m");
		expect(nameChord([68, 72, 75])?.name).toBe("A♭");
	});
	test("notes that are no chord are listed, and nothing is nothing", () => {
		expect(nameChord([C, C + 1, C + 2])?.name).toBe("C C♯ D");
		expect(nameChord([C, C + 1, C + 2], { root: 5, mode: "major" })?.name).toBe("C D♭ D");
		expect(nameChord([C, C + 1, C + 2])).toMatchObject({ symbol: null, pitches: [] });
		expect(nameChord([])).toBeNull();
	});
});

describe("names barmark reads", () => {
	// Every chord the app's own table named before barmark's namer took over, played on C: the name must parse as barmark and sound these notes (a fifth the table leaves out may be in barmark's chord).
	const SETS = [
		[0, 2, 4, 7, 9],
		[0, 2, 4, 7, 11],
		[0, 2, 4, 7, 10],
		[0, 2, 3, 7, 10],
		[0, 4, 7, 11],
		[0, 4, 7, 10],
		[0, 3, 7, 10],
		[0, 3, 7, 11],
		[0, 3, 6, 9],
		[0, 3, 6, 10],
		[0, 5, 7, 10],
		[0, 4, 7, 9],
		[0, 3, 7, 9],
		[0, 2, 4, 7],
		[0, 2, 3, 7],
		[0, 4, 11],
		[0, 4, 10],
		[0, 3, 10],
		[0, 4, 7],
		[0, 3, 7],
		[0, 3, 6],
		[0, 4, 8],
		[0, 2, 7],
		[0, 5, 7],
		[0, 7, 12],
	];
	test.each(SETS)("%j on C", (...set) => {
		// The symbol is barmark's own spelling of the name the screen shows.
		const name = nameChord(set.map((i) => C + i))!.symbol!;
		const parsed = parseChord(name);
		expect(parsed.ok, name).toBe(true);
		const heard = new Set([...set.map((i) => i % 12), 7]);
		const named = new Set([...(parsed.ok ? parsed.value.pitches : []).map(tonicPitchClass), 7]);
		expect(named, name).toEqual(heard);
	});
});

describe("scales", () => {
	test("the scale's pitch classes and degrees", () => {
		expect([...scalePitchClasses({ root: 7, mode: "major" })].sort((a, b) => a - b)).toEqual([
			0, 2, 4, 6, 7, 9, 11,
		]);
		expect(degreeOf(7, { root: 7, mode: "major" })).toBe(1);
		expect(degreeOf(6, { root: 7, mode: "major" })).toBe(7);
		expect(degreeOf(5, { root: 7, mode: "major" })).toBeNull();
		expect(
			[...scalePitchClasses({ root: 9, mode: "minor-pentatonic" })].sort((a, b) => a - b),
		).toEqual([0, 2, 4, 7, 9]);
	});
});
