import { describe, expect, test } from "vite-plus/test";
import { spellSounding } from "./spellSounding";

const names = (notes: { name: string }[]) => notes.map((n) => n.name).join(" ");

describe("spellSounding", () => {
	test("notes take the chord's own spelling: C minor seventh is E flat and B flat, not D sharp and A sharp", () => {
		const notes = spellSounding([60, 63, 67, 70], ["C", "Eb", "G", "Bb"], null);
		expect(names(notes)).toBe("C E♭ G B♭");
		// E flat sits on the bottom line (E4), B flat on the middle one.
		expect(notes.map((n) => n.step)).toEqual([-2, 0, 2, 4]);
		expect(notes.map((n) => n.accidental)).toEqual(["", "♭", "", "♭"]);
	});
	test("ascending, each pitch once, an octave apart on the same letter", () => {
		const notes = spellSounding([75, 63, 63], ["Eb"], null);
		expect(notes.map((n) => [n.midi, n.name, n.octave, n.step])).toEqual([
			[63, "E♭", 4, 0],
			[75, "E♭", 5, 7],
		]);
	});
	test("a note the chord does not hold is spelled by the key, or by custom without one", () => {
		expect(names(spellSounding([61], [], { tonic: "F", mode: "major" }))).toBe("D♭");
		expect(names(spellSounding([61], [], { tonic: "E", mode: "major" }))).toBe("C♯");
		expect(names(spellSounding([61, 63], [], null))).toBe("C♯ E♭");
	});
	test("a letter across the octave's seam keeps its own octave: C flat 4 is the B below middle C's octave mark, B sharp 3 is middle C", () => {
		const [cFlat] = spellSounding([59], ["Cb"], null);
		expect(cFlat).toMatchObject({ name: "C♭", letter: "C", octave: 4, step: -2 });
		const [bSharp] = spellSounding([60], ["B#"], null);
		expect(bSharp).toMatchObject({ name: "B♯", letter: "B", octave: 3, step: -3 });
	});
	test("a double flat or sharp is written as the plain note: a diminished seventh's B double flat is A", () => {
		expect(names(spellSounding([60, 63, 66, 69], ["C", "Eb", "Gb", "Bbb"], null))).toBe(
			"C E♭ G♭ A",
		);
	});
	test("nothing sounding is nothing", () => {
		expect(spellSounding([], ["C"], null)).toEqual([]);
	});
});
