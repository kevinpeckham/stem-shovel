import { STEM_WAVE_SCALE } from "#lib/constants/stemWave.js";

/**
 * The lowest and highest value of bins `from`..`to` (`to` excluded, at
 * least one bin) of a stem's detail peaks (utils/parseStemWave.ts: a
 * lowest and a highest signed byte per bin), in −1..1: one column of a
 * zoomed row drawn without the decoded audio (utils/waveWindowColumns.ts).
 * Bins past the file's end are silence.
 */
export function waveBinsPeak(
	pairs: Int8Array,
	from: number,
	to: number,
): { lo: number; hi: number } {
	let lo = 0;
	let hi = 0;
	const end = Math.min(pairs.length / 2, Math.max(to, from + 1));
	for (let bin = Math.max(0, from); bin < end; bin++) {
		const l = pairs[bin * 2]!;
		const h = pairs[bin * 2 + 1]!;
		if (l < lo) lo = l;
		if (h > hi) hi = h;
	}
	return { lo: lo / STEM_WAVE_SCALE, hi: hi / STEM_WAVE_SCALE };
}
