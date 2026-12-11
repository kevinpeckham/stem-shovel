import type { Shape } from "@barmark/fretboard";

/** The open strings of a guitar in standard tuning, low E first (MIDI). */
const OPEN = [40, 45, 50, 55, 59, 64];
/** The last fret of the top string a note is placed on. */
const LAST_FRET = 24;

/**
 * Where a single note is played on a guitar, as a shape with one string
 * in it (docs/chord-player.md, "A note on the guitar"): the string that
 * plays it nearest the nut, so every note of the open position sits
 * there, and above that up the top string, the note's fret the first one
 * drawn. Null for a note off the instrument. The pitch is the sounding
 * one (the low E is MIDI 40).
 */
export function guitarNote(midi: number): Shape | null {
	const string = OPEN.findLastIndex((open) => open <= midi);
	if (string < 0) return null;
	const fret = midi - OPEN[string]!;
	if (fret > LAST_FRET) return null;
	return {
		frets: OPEN.map((_, at) => (at === string ? fret : -1)),
		base: fret <= 4 ? 1 : fret,
	};
}
