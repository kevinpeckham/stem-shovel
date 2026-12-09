import { spellPitch } from "barmark";
import type { BarmarkKey } from "#lib/utils/barmarkKeyOf.js";
import { tonicPitchClass } from "#lib/utils/tonicPitchClass.js";

const SCALES: Record<BarmarkKey["mode"], number[]> = {
	major: [0, 2, 4, 5, 7, 9, 11],
	ionian: [0, 2, 4, 5, 7, 9, 11],
	minor: [0, 2, 3, 5, 7, 8, 10],
	aeolian: [0, 2, 3, 5, 7, 8, 10],
	dorian: [0, 2, 3, 5, 7, 9, 10],
	phrygian: [0, 1, 3, 5, 7, 8, 10],
	lydian: [0, 2, 4, 6, 7, 9, 11],
	mixolydian: [0, 2, 4, 5, 7, 9, 10],
	locrian: [0, 1, 3, 5, 6, 8, 10],
};
/** A white key under another letter, and the letter a player calls it. */
const PLAIN: Record<string, string> = { Cb: "B", Fb: "E", "B#": "C", "E#": "F" };

/**
 * A pitch class as a note name (ASCII: `Eb`, `F#`) in a key, as barmark
 * spells it (`spellPitch`), or by custom with no key. One exception: a
 * white key that barmark writes under its neighbor's letter (C flat, F
 * flat, B sharp, E sharp) keeps that name only where it is one of the
 * key's own seven notes (C flat in G flat major); outside the scale it is
 * the plain note, since a lone E read as F flat in E flat major is right
 * on paper and no help on a keyboard.
 */
export function pitchNameInKey(pitchClass: number, key: BarmarkKey | null): string {
	const pc = ((pitchClass % 12) + 12) % 12;
	const name = spellPitch(pc, key);
	const plain = PLAIN[name];
	if (!plain) return name;
	const tonic = key ? tonicPitchClass(key.tonic) : null;
	const inScale = key && tonic !== null && SCALES[key.mode].includes((pc - tonic + 12) % 12);
	return inScale ? name : plain;
}
