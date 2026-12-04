import { IN_TUNE_CENTS } from "#lib/constants/tunings.js";

export type Intonation = "flat" | "in tune" | "sharp";

/**
 * Which way a needle `cents` from the note is off, in the words the tuner
 * shows and speaks. The one rule for "in tune": the tuner's detail line,
 * its colours and what a screen reader is told all come from here, so the
 * word and the colour cannot disagree (OK Tuner's FINDINGS, "In tune is
 * decided in a file of its own").
 */
export function intonationOf(cents: number): Intonation {
	if (Math.abs(cents) <= IN_TUNE_CENTS) return "in tune";
	return cents > 0 ? "sharp" : "flat";
}
