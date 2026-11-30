/**
 * The highest and lowest sample of `from`..`to` (sample indices, `to`
 * excluded) across the channels, reading every `step`-th sample: one
 * column of a waveform drawn from decoded audio at the screen's resolution
 * (Dawn's clips; the stem player's rows when zoomed, utils/waveWindowColumns.ts).
 * The step keeps a zoomed-out column cheap (Dawn reads at most 64 samples a pixel).
 */
export function columnPeak(
	channels: Float32Array[],
	from: number,
	to: number,
	step: number,
): { lo: number; hi: number } {
	let lo = 0;
	let hi = 0;
	for (const data of channels)
		for (let i = from; i < to; i += step) {
			const v = data[i]!;
			if (v > hi) hi = v;
			else if (v < lo) lo = v;
		}
	return { lo, hi };
}
