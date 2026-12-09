import { describe, expect, test } from "vite-plus/test";
import { pianoKeyLayout } from "./pianoKeyLayout";

const C3 = 48;

describe("pianoKeyLayout", () => {
	test("three octaves and the C above: 37 keys from the base, the whites side by side", () => {
		const keys = pianoKeyLayout(C3, 22);
		expect(keys).toHaveLength(37);
		expect(keys[0]).toMatchObject({ midi: 48, black: false, left: 0, label: "Z" });
		expect(keys.at(-1)).toMatchObject({ midi: 84, black: false });
		const whites = keys.filter((k) => !k.black);
		expect(whites).toHaveLength(22);
		expect(whites.at(-1)!.left + whites.at(-1)!.width).toBeCloseTo(100, 9);
	});
	test("a black key sits over the joint of the two whites it is between, six tenths of a white wide", () => {
		const [, cSharp] = pianoKeyLayout(C3, 22);
		const w = 100 / 22;
		expect(cSharp).toMatchObject({ midi: 49, black: true, label: "S" });
		expect(cSharp!.left).toBeCloseTo(0.7 * w, 9);
		expect(cSharp!.width).toBeCloseTo(0.6 * w, 9);
	});
	test("a board that ends mid-octave has no black key past its last white", () => {
		// Ten whites: C3 to E4. The last key is E4, with D sharp before it and nothing after.
		const keys = pianoKeyLayout(C3, 10);
		expect(keys.at(-1)).toMatchObject({ midi: 64, black: false });
		expect(keys.filter((k) => k.black).at(-1)!.midi).toBe(63);
	});
	test("an octave below: the board starts a whole octave under the base, and the computer's keys stay where they were", () => {
		// Four octaves and the C above on a large screen (Kevin, 2026-12-09: the octave below, C2 to C6).
		const keys = pianoKeyLayout(C3, 29, 12);
		expect(keys).toHaveLength(49);
		expect(keys[0]).toMatchObject({ midi: 36, black: false, left: 0, label: "" });
		expect(keys.at(-1)).toMatchObject({ midi: 84, black: false });
		// Z is still the base's C, now the eighth white key.
		const z = keys.find((k) => k.label === "Z")!;
		expect(z.midi).toBe(48);
		expect(z.left).toBeCloseTo((7 * 100) / 29, 9);
		// Every letter is on the note it was on without the octave below.
		const plain = new Map(pianoKeyLayout(C3, 22).map((k) => [k.midi, k.label]));
		for (const k of keys.filter((k) => k.midi >= 48)) expect(k.label).toBe(plain.get(k.midi));
		expect(keys.filter((k) => k.midi < 48).every((k) => k.label === "")).toBe(true);
	});
	test("never below the lowest MIDI note: a base too low for the octave under it starts at the base", () => {
		expect(pianoKeyLayout(0, 29, 12)[0]!.midi).toBe(0);
		expect(pianoKeyLayout(0, 29, 12).find((k) => k.label === "Z")!.midi).toBe(0);
	});
});
