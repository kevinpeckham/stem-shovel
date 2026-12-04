import { frequencyOfMidi } from "#lib/audio/pitch.js";

/** The lowest pitch the tuner searches for unless the chosen tuning needs lower: the detector's own default. */
export const TUNER_FLOOR_HZ = 40;

/**
 * The lowest pitch the tuner's detector searches for with a tuning
 * chosen: the usual floor, or a tenth under the tuning's lowest string
 * where that is lower (a five-string bass's low B is 30.87 Hz), so a
 * string that is flat is still heard. A lower floor costs every reading
 * more (about a third more at 28 Hz than at 40, measured 2026-12-04), so
 * only the tunings that need it pay for it.
 */
export function tunerFloorHz(notes: readonly number[], a4: number): number {
	if (notes.length === 0) return TUNER_FLOOR_HZ;
	const lowest = frequencyOfMidi(Math.min(...notes), a4);
	return Math.min(TUNER_FLOOR_HZ, Math.floor(lowest * 0.9));
}
