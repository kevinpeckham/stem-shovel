import { STEM_WAVE_SCALE } from "#lib/constants/stemWave.js";
import type { StemWave } from "./parseStemWave";

/**
 * A stand-in for the mix's detail peaks from the stems' own (utils/parseStemWave.ts),
 * for the Comments row of a streamed song zoomed in, where there is no
 * decoded audio to sum (docs/stem-engine.md "Detail for a streamed stem"):
 * each bin's lowest values summed and its highest summed, stopped at full
 * scale, which is how the row's stored peaks are combined at fit
 * (`sumPeaks` in audio/engine.svelte.ts), so the row keeps its look when
 * the view zooms. It overstates where stems cancel. The files share their
 * start and their bin size, so bins line up; null when they do not (a file
 * from another rate), and with no stems.
 */
export function combineStemWaves(waves: StemWave[]): StemWave | null {
	const perSecond = waves[0]?.perSecond;
	if (!perSecond || waves.some((w) => w.perSecond !== perSecond)) return null;
	const length = waves.reduce((max, w) => Math.max(max, w.pairs.length), 0);
	const sum = new Int16Array(length);
	for (const { pairs } of waves) for (let i = 0; i < pairs.length; i++) sum[i]! += pairs[i]!;
	const pairs = new Int8Array(length);
	for (let i = 0; i < length; i++)
		pairs[i] = Math.max(-STEM_WAVE_SCALE, Math.min(STEM_WAVE_SCALE, sum[i]!));
	return { pairs, perSecond };
}
