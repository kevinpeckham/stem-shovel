import { BLACK_KEYS, PIANO_KEY_LABELS } from "#lib/constants/piano.js";

/** A key on the piano's board: its note, and its place across the board in percent. */
export interface PianoKeyPlace {
	midi: number;
	black: boolean;
	left: number;
	width: number;
	/** The computer key that plays it ("Z"), or none. */
	label: string;
}

/** White key index within an octave per semitone (black keys sit after the white before them). */
const WHITE_INDEX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];

/**
 * The piano's keys laid across its board (docs/piano.md): `whites` white
 * keys side by side from a C, each black key over the joint of the two
 * whites it is between and six tenths of a white wide, none past the last
 * white. The board starts at `base`, the C the Octave buttons choose and
 * the computer keyboard's Z, or `below` semitones under it: the fourth
 * octave of a large screen is the one below (C2 to C6 from C3), and the
 * letters stay on the notes they were on, so what the computer keyboard
 * plays does not change with the window's size. A base too low to have
 * that octave under it starts the board itself.
 */
export function pianoKeyLayout(base: number, whites: number, below = 0): PianoKeyPlace[] {
	const lead = base - below >= 0 ? below : 0;
	const out: PianoKeyPlace[] = [];
	const w = 100 / whites;
	for (let s = 0; s < 12 * 9; s++) {
		const semitone = s % 12;
		const black = BLACK_KEYS.has(semitone);
		const whiteIndex = Math.floor(s / 12) * 7 + WHITE_INDEX[semitone]!;
		if (whiteIndex >= whites) break;
		// A black key needs the white on each side of it.
		if (black && whiteIndex + 1 >= whites) continue;
		out.push({
			midi: base - lead + s,
			black,
			left: black ? (whiteIndex + 0.7) * w : whiteIndex * w,
			width: black ? w * 0.6 : w,
			label: PIANO_KEY_LABELS[s - lead] ?? "",
		});
	}
	return out;
}
