import { parseChord } from "barmark";
import { SCALE_MODES, type PianoKey } from "#lib/constants/scales.js";
import { displayChord } from "#lib/utils/displayChord.js";
import { tonicPitchClass } from "#lib/utils/tonicPitchClass.js";

/** What the piano's screen shows of the notes held (`nameChord`) or of a chord by its symbol (`chordReading`). */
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

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

/**
 * A chord symbol as the piano's screen reads it (docs/piano.md, "Key and
 * chords"): the name as the app shows every chord (`displayChord`), its
 * notes as barmark spells them, its root and quality, and, in a key, the
 * Roman numeral of its root. `nameChord` reads the sounding notes'
 * symbol through this; the chord finder reads its own found chord
 * through it, so a chord found as Cm7/E♭ keeps that name while its keys
 * sound, where the notes alone would be named E♭6. Null for what barmark
 * cannot read as a chord.
 */
export function chordReading(symbol: string, key: PianoKey | null): ChordReading | null {
	const parsed = symbol ? parseChord(symbol) : null;
	if (!parsed?.ok || parsed.value.root === null) return null;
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
