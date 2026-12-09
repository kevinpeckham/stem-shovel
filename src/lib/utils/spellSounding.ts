import type { BarmarkKey } from "#lib/utils/barmarkKeyOf.js";
import type { SpelledNote } from "#lib/utils/noteSpelling.js";
import { pitchNameInKey } from "#lib/utils/pitchNameInKey.js";
import { tonicPitchClass } from "#lib/utils/tonicPitchClass.js";

const LETTER_INDEX: Record<string, number> = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };

/**
 * The sounding notes for the piano's staff (docs/piano.md, "The staff"),
 * ascending, each pitch once, spelled to agree with the chord's name: a
 * note takes the letter the chord gives its pitch class (`pitches`,
 * barmark's spelling of the named chord: E flat and B flat in C minor
 * seventh), and one the chord does not hold, or any note when there is no
 * chord, the key's (`pitchNameInKey`). A double flat or sharp is written
 * as the plain note. The octave is the letter's own, so C flat sits a
 * step above B and B sharp a step below C.
 */
export function spellSounding(
	midis: readonly number[],
	pitches: readonly string[],
	key: BarmarkKey | null,
): SpelledNote[] {
	const byClass = new Map<number, string>();
	for (const p of pitches) {
		const pc = tonicPitchClass(p);
		if (pc !== null && p.length <= 2 && !byClass.has(pc)) byClass.set(pc, p);
	}
	return [...new Set(midis)]
		.sort((a, b) => a - b)
		.map((midi) => {
			const pc = ((midi % 12) + 12) % 12;
			const ascii = byClass.get(pc) ?? pitchNameInKey(pc, key);
			const letter = ascii[0]!;
			const alter = ascii[1] === "#" ? 1 : ascii[1] === "b" ? -1 : 0;
			const accidental: SpelledNote["accidental"] = alter > 0 ? "♯" : alter < 0 ? "♭" : "";
			const octave = Math.floor((midi - alter) / 12) - 1;
			const step = (octave - 4) * 7 + LETTER_INDEX[letter]! - LETTER_INDEX.E!;
			return { midi, name: `${letter}${accidental}`, letter, accidental, octave, step };
		});
}
