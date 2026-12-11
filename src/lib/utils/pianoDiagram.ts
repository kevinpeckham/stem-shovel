/** A two-octave keyboard with some keys lit, as the Palette's readout draws it: the picture's parts, no sizes. */
export interface PianoDiagram {
	/** The keyboard's first key: C, or F for a chord whose lowest key is F or above. */
	from: "C" | "F";
	/** The fourteen white keys, left to right: lit or not. */
	whites: boolean[];
	/** The ten black keys, left to right: the white key each one follows (its index), and lit or not. */
	blacks: { after: number; lit: boolean }[];
	/** The lit keys' pitch classes (C = 0), low to high, for naming them. */
	pitchClasses: number[];
}

const BLACK = new Set([1, 3, 6, 8, 10]);
const KEYS = 24;

/**
 * The keyboard for a set of keys (semitones up from a C, as `pianoShape`
 * and `closeKeys` give them; docs/chord-player.md, "The readout as a piano
 * chord"). Always two octaves, so the picture keeps its size: from C, or
 * from F when the lowest key is F or above, which leaves a chord at least
 * an eleventh of room above its lowest key. A tone past the last key
 * comes down an octave.
 */
export function pianoDiagram(keys: number[]): PianoDiagram {
	const low = keys.length ? Math.min(...keys) : 0;
	const start = low % 12 >= 5 ? 5 : 0;
	const first = low - (low % 12) + start;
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
		if (BLACK.has((start + at) % 12)) blacks.push({ after: whites.length - 1, lit: lit.has(at) });
		else whites.push(lit.has(at));
	}
	return {
		from: start === 5 ? "F" : "C",
		whites,
		blacks,
		pitchClasses: [...new Set(keys.map((key) => key % 12))],
	};
}
