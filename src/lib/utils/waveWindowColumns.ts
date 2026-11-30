import { WAVE_SAMPLES_PER_COLUMN } from "#lib/constants/timelineZoom.js";
import { columnPeak } from "./columnPeak";
import { peakAt } from "./peakAt";

/**
 * A stretch of a stem's waveform at the screen's resolution, for a zoomed
 * row (Waveform.svelte, docs/stem-engine.md "Zoom"): `from`..`to` are
 * fractions of the stem's own length (past 1 is after its end), drawn over
 * `columns` device pixels. Each column's lowest and highest sample as a
 * pair (lo, hi) in −1..1, from the decoded `channels` when the player
 * holds them, else from the stored `peaks` mirrored around the center
 * (coarser: a streamed stem). A column outside the stem is NaN, NaN.
 */
export function waveWindowColumns(
	source: { channels: Float32Array[] | null; peaks: ArrayLike<number> },
	from: number,
	to: number,
	columns: number,
): Float32Array {
	const out = new Float32Array(columns * 2);
	const span = to - from;
	const channels = source.channels;
	const length = channels?.[0]?.length ?? 0;
	const per = channels ? (span * length) / columns : 0;
	const step = Math.max(1, Math.floor(per / WAVE_SAMPLES_PER_COLUMN));
	for (let x = 0; x < columns; x++) {
		const f = from + (x / columns) * span;
		let lo = Number.NaN;
		let hi = Number.NaN;
		if (f >= 0 && f < 1) {
			if (channels) {
				const a = Math.floor(f * length);
				({ lo, hi } = columnPeak(
					channels,
					a,
					Math.min(length, a + Math.max(1, Math.floor(per))),
					step,
				));
			} else {
				hi = peakAt(source.peaks, f);
				lo = -hi;
			}
		}
		out[x * 2] = lo;
		out[x * 2 + 1] = hi;
	}
	return out;
}
