/** A small keyboard with some keys lit, as the Palette's readout draws it: the picture's parts, no sizes. */
export interface PianoDiagram {
	/** The seventeen white keys, left to right from C: lit or not. */
	whites: boolean[];
	/** The twelve black keys, left to right: the white key each one follows (its index), and lit or not. */
	blacks: { after: number; lit: boolean }[];
	/** The lit keys' pitch classes (C = 0), low to high, for naming them. */
	pitchClasses: number[];
}

const BLACK = new Set([1, 3, 6, 8, 10]);
/** C up to the E two octaves and a third above it. */
const KEYS = 29;

/**
 * The keyboard for a set of keys (semitones up from a C, the lowest in the
 * first octave, as `pianoShape` and `closeKeys` give them;
 * docs/chord-player.md, "The readout as a piano chord"). One keyboard for
 * everything, always from the same C, so a key keeps its place from note
 * to note and chord to chord (Kevin: a keyboard that started on F for the
 * higher notes made F look lower than E). It runs two octaves and a third,
 * C to E, which holds any chord up to an eleventh on any root; a tone past
 * the last key (a thirteenth on a high root) comes down an octave.
 */
export function pianoDiagram(keys: number[]): PianoDiagram {
	const low = keys.length ? Math.min(...keys) : 0;
	const first = low - (((low % 12) + 12) % 12);
	const lit = new Set(
		keys.map((key) => {
			let at = key - first;
			while (at >= KEYS) at -= 12;
			return at;
		}),
	);
	const whites: boolean[] = [];
	const blacks: { after: number; lit: boolean }[] = [];
	for (let at = 0; at < KEYS; at++) {
		if (BLACK.has(at % 12)) blacks.push({ after: whites.length - 1, lit: lit.has(at) });
		else whites.push(lit.has(at));
	}
	return { whites, blacks, pitchClasses: [...new Set(keys.map((key) => ((key % 12) + 12) % 12))] };
}
