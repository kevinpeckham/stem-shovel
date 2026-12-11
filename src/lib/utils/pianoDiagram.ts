/** A small keyboard with some keys lit, as the Palette's readout draws it: the picture's parts, no sizes. */
export interface PianoDiagram {
	/** The white keys, left to right from C (seventeen, or twenty-one over three octaves): lit or not. */
	whites: boolean[];
	/** The black keys, left to right: the white key each one follows (its index), and lit or not. */
	blacks: { after: number; lit: boolean }[];
	/** The lit keys' pitch classes (C = 0), low to high, for naming them. */
	pitchClasses: number[];
}

const BLACK = new Set([1, 3, 6, 8, 10]);
/** The keys by the size asked for: C up to the E two octaves and a third above it, or three whole octaves. */
const KEYS = { 2: 29, 3: 36 };

/**
 * The keyboard for a set of keys, each a number of semitones up from the
 * keyboard's first C (as `pianoShape` and `closeKeys` give them, their
 * lowest in the first octave; docs/chord-player.md, "The readout as a
 * piano chord"). A key is drawn where it is told to be: a single note in
 * the second octave stays there. One keyboard for
 * everything, always from the same C, so a key keeps its place from note
 * to note and chord to chord (Kevin: a keyboard that started on F for the
 * higher notes made F look lower than E). It runs two octaves and a third,
 * C to E, which holds any chord up to an eleventh on any root; a tone past
 * the last key (a thirteenth on a high root) comes down an octave, and
 * one under the first comes up. Notes mode asks for three octaves
 * (`octaves`), which hold its two octaves of notes in any key.
 */
export function pianoDiagram(keys: number[], octaves: 2 | 3 = 2): PianoDiagram {
	const count = KEYS[octaves];
	const lit = new Set(
		keys.map((key) => {
			let at = key;
			while (at >= count) at -= 12;
			while (at < 0) at += 12;
			return at;
		}),
	);
	const whites: boolean[] = [];
	const blacks: { after: number; lit: boolean }[] = [];
	for (let at = 0; at < count; at++) {
		if (BLACK.has(at % 12)) blacks.push({ after: whites.length - 1, lit: lit.has(at) });
		else whites.push(lit.has(at));
	}
	return { whites, blacks, pitchClasses: [...new Set(keys.map((key) => ((key % 12) + 12) % 12))] };
}
