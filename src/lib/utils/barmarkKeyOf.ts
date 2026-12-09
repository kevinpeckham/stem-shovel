import { conventionalKey } from "barmark";
import type { PianoKey, ScaleModeId } from "#lib/constants/scales.js";

/** A key as barmark takes one: an ASCII tonic and one of its modes. */
export type BarmarkKey = ReturnType<typeof conventionalKey>;

const TONICS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
/** The piano's scales as barmark's modes: one barmark has no mode for takes the scale it is built on. */
const MODES: Record<ScaleModeId, BarmarkKey["mode"]> = {
	major: "major",
	minor: "minor",
	"harmonic-minor": "minor",
	"major-pentatonic": "major",
	"minor-pentatonic": "minor",
	blues: "minor",
	dorian: "dorian",
	mixolydian: "mixolydian",
	lydian: "lydian",
};

/**
 * The piano's key (a root's pitch class and a scale) as barmark's, for its
 * chord namer and its spelling of notes: the tonic spelled with the fewest
 * accidentals (E flat, not D sharp). Null for no key.
 */
export function barmarkKeyOf(key: PianoKey | null): BarmarkKey | null {
	return key ? conventionalKey({ tonic: TONICS[key.root]!, mode: MODES[key.mode] }) : null;
}
