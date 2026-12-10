import { nameNotes } from "barmark";
import type { PianoKey } from "#lib/constants/scales.js";
import { barmarkKeyOf } from "#lib/utils/barmarkKeyOf.js";
import { chordReading, type ChordReading } from "#lib/utils/chordReading.js";
import { pitchNameInKey } from "#lib/utils/pitchNameInKey.js";

const INTERVALS = [
	"a unison",
	"a minor second",
	"a major second",
	"a minor third",
	"a major third",
	"a fourth",
	"a tritone",
	"a fifth",
	"a minor sixth",
	"a major sixth",
	"a minor seventh",
	"a major seventh",
	"an octave",
];

/** A note name for the screen: the key's spelling with ♯ and ♭. */
const noteName = (pc: number, key: PianoKey | null) =>
	pitchNameInKey(pc, barmarkKeyOf(key)).replace("#", "♯").replace("b", "♭");

/**
 * What a handful of held notes is (docs/piano.md, "Key and chords"): a
 * note, an interval, or a chord, with the bass as a slash when it is not
 * the root (C/E), and, in a key, the Roman numeral of the chord's root in
 * that key (V, ii, vii°). The chord is named by barmark's chord library
 * (`nameNotes`: the sounding pitch classes over the bass, spelled for the
 * key), which reads what a table of this file's own once could not
 * (thirteenths, altered and added tones) and spells in the key (D flat in
 * C major, not C sharp); shown as the app shows every chord
 * (`displayChord`). Notes it has no chord for are listed. What the screen
 * shows of a chord, once it has a symbol, is `chordReading`'s.
 */
export function nameChord(
	midis: readonly number[],
	key: PianoKey | null = null,
): ChordReading | null {
	const notes = [...new Set(midis)].sort((a, b) => a - b);
	if (notes.length === 0) return null;
	const pcs = [...new Set(notes.map((n) => ((n % 12) + 12) % 12))];
	const bass = ((notes[0]! % 12) + 12) % 12;
	const plain = { symbol: null, pitches: [], quality: "", numeral: null };
	if (notes.length === 1) return { ...plain, name: noteName(bass, key), root: bass };
	if (pcs.length === 1) return { ...plain, name: `${noteName(bass, key)} octaves`, root: bass };
	if (notes.length === 2) {
		const semis = notes[1]! - notes[0]!;
		return { ...plain, name: INTERVALS[Math.min(12, semis)] ?? INTERVALS[semis % 12]!, root: null };
	}
	const symbol = nameNotes(pcs, bass, barmarkKeyOf(key));
	return (
		(symbol ? chordReading(symbol, key) : null) ?? {
			...plain,
			name: pcs.map((p) => noteName(p, key)).join(" "),
			root: null,
		}
	);
}
