import { STEM_WAVE_HEADER_BYTES, STEM_WAVE_MAGIC } from "#lib/constants/stemWave.js";

/** A stem's detail peaks as a zoomed row draws them (utils/waveWindowColumns.ts). */
export interface StemWave {
	/** A lowest and a highest value per bin, −127..127 for −1..1. */
	pairs: Int8Array;
	/** Bins a second of the stem. */
	perSecond: number;
}

/**
 * Reads a detail peaks file (constants/stemWave.ts, written by
 * utils/createStemWave.ts); null for anything else, so a row keeps its
 * coarser peaks when the fetch brought back an error page or half a file.
 */
export function parseStemWave(file: ArrayBuffer): StemWave | null {
	if (file.byteLength < STEM_WAVE_HEADER_BYTES) return null;
	const head = new DataView(file);
	for (let i = 0; i < 4; i++) if (head.getUint8(i) !== STEM_WAVE_MAGIC.charCodeAt(i)) return null;
	const rate = head.getUint32(4, true);
	const samplesPerBin = head.getUint32(8, true);
	const bins = head.getUint32(12, true);
	if (!rate || !samplesPerBin) return null;
	if (file.byteLength < STEM_WAVE_HEADER_BYTES + bins * 2) return null;
	return {
		pairs: new Int8Array(file, STEM_WAVE_HEADER_BYTES, bins * 2),
		perSecond: rate / samplesPerBin,
	};
}
