import { nameNotes, parseChord } from "barmark";
import { SCALE_MODES, type PianoKey } from "#lib/constants/scales.js";
import { barmarkKeyOf } from "#lib/utils/barmarkKeyOf.js";
import { displayChord } from "#lib/utils/displayChord.js";
import { pitchNameInKey } from "#lib/utils/pitchNameInKey.js";
import { tonicPitchClass } from "#lib/utils/tonicPitchClass.js";

/**
 * What a handful of held notes is (docs/piano.md, "Key and chords"): a
 * note, an interval, or a chord, with the bass as a slash when it is not
 * the root (C/E), and, in a key, the Roman numeral of the chord's root in
 * that key (V, ii, vii°). The chord is named by barmark's chord library
 * (`nameNotes`: the sounding pitch classes over the bass, spelled for the
 * key), which reads what a table of this file's own once could not
 * (thirteenths, altered and added tones) and spells in the key (D flat in
 * C major, not C sharp); shown as the app shows every chord
 * (`displayChord`). Notes it has no chord for are listed.
 */
export interface ChordReading {
	/** "C", "Am7", "C/E", "B°", "G7(♭9)", "a fifth". */
	name: string;
	/** The chord as barmark writes it ("Bdim", "G7(b9)"); null for a note, an interval or a list of notes. */
	symbol: string | null;
	/** The chord's own notes as barmark spells them ("C", "Eb", "G", "Bb"), for the staff; none without a chord. */
	pitches: string[];
	/** Pitch class of the root, when a chord was found. */
	root: number | null;
	/** "Am7" → "m7"; "" for a plain major triad. */
	quality: string;
	/** In a key: "V", "ii", "vii°", "IV7"; null off the scale or without a key. */
	numeral: string | null;
}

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

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

/** A note name for the screen: the key's spelling with ♯ and ♭. */
const noteName = (pc: number, key: PianoKey | null) =>
	pitchNameInKey(pc, barmarkKeyOf(key)).replace("#", "♯").replace("b", "♭");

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
	const parsed = symbol ? parseChord(symbol) : null;
	if (!symbol || !parsed?.ok || parsed.value.root === null)
		return { ...plain, name: pcs.map((p) => noteName(p, key)).join(" "), root: null };
	const { root, parts, pitches } = parsed.value;
	const name = displayChord(symbol);
	// What follows the root, less the slash and its bass: "m7(♭5)" of "Bm7(♭5)/D".
	const suffix = name.slice(
		root.length,
		parts?.bass ? name.length - parts.bass.length - 1 : undefined,
	);
	const rootClass = tonicPitchClass(root);
	return {
		name,
		symbol,
		pitches,
		root: rootClass,
		quality: suffix,
		numeral: key && rootClass !== null ? numeralFor(rootClass, parts, suffix, key) : null,
	};
}

/**
 * The chord's root as a Roman numeral in the key, lower case for a minor
 * or diminished chord, then what the chord's name has after its quality
 * (V7, IVmaj9, V7(♭9), Isus4), with ° for diminished, + for augmented and
 * ø for a half-diminished seventh. Null when the root is not in the scale.
 */
function numeralFor(
	root: number,
	parts: { quality: string; extension: string | null; tones: string[] } | null | undefined,
	suffix: string,
	key: PianoKey,
): string | null {
	const mode = SCALE_MODES.find((m) => m.id === key.mode) ?? SCALE_MODES[0];
	const degree = (mode.intervals as readonly number[]).indexOf((root - key.root + 12) % 12);
	if (degree < 0 || degree > 6) return null;
	const quality = parts?.quality ?? "";
	const halfDim = quality === "m" && parts?.extension === "7" && parts.tones.join() === "b5";
	const base = ROMAN[degree]!;
	const numeral = quality === "m" || quality === "dim" ? base.toLowerCase() : base;
	// The name's own marks for diminished and augmented stay; a minor chord's "m" is the numeral's case.
	const rest = suffix.replace(/^m(?!aj)/, "");
	return `${numeral}${halfDim ? `ø${rest.replace("(♭5)", "")}` : rest}`;
}
