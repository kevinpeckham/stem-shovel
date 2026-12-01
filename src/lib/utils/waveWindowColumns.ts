import { WAVE_SAMPLES_PER_COLUMN } from "#lib/constants/timelineZoom.js";
import { columnPeak } from "./columnPeak";
import { peakAt } from "./peakAt";
import { waveBinsPeak } from "./waveBinsPeak";

/** What a zoomed row may draw from, finest first. */
export interface WaveSource {
	/** The decoded audio, when the player holds it (buffered). */
	channels: Float32Array[] | null;
	/** The stem's detail peaks (utils/parseStemWave.ts), with `length`, the bins in the stem's whole length (its seconds times the bins a second). */
	wave?: { pairs: Int8Array; length: number } | null;
	/** The stored 1,024 peaks, which every stem has. */
	peaks: ArrayLike<number>;
}

type Column = (fraction: number) => { lo: number; hi: number };

/** A column from the decoded audio: its lowest to its highest sample, at most WAVE_SAMPLES_PER_COLUMN read. */
function fromAudio(channels: Float32Array[], perColumn: number): Column {
	const length = channels[0]?.length ?? 0;
	const per = perColumn * length;
	const step = Math.max(1, Math.floor(per / WAVE_SAMPLES_PER_COLUMN));
	return (f) => {
		const a = Math.floor(f * length);
		return columnPeak(channels, a, Math.min(length, a + Math.max(1, Math.floor(per))), step);
	};
}

/** A column from the detail peaks: the extremes of the bins it covers. */
function fromWave(wave: NonNullable<WaveSource["wave"]>, perColumn: number): Column {
	return (f) =>
		waveBinsPeak(
			wave.pairs,
			Math.floor(f * wave.length),
			Math.floor((f + perColumn) * wave.length),
		);
}

/** A column from the stored peaks: the bin at its left edge, mirrored around the center. */
function fromPeaks(peaks: ArrayLike<number>): Column {
	return (f) => {
		const hi = peakAt(peaks, f);
		return { lo: -hi, hi };
	};
}

/**
 * A stretch of a stem's waveform at the screen's resolution, for a zoomed
 * row (Waveform.svelte, docs/stem-engine.md "Zoom"): `from`..`to` are
 * fractions of the stem's own length (past 1 is after its end), drawn over
 * `columns` device pixels. Each column's lowest and highest sample as a
 * pair (lo, hi) in −1..1, from the decoded `channels` when the player
 * holds them, else from the stem's detail peaks (a streamed stem, once
 * they are fetched), else from the stored `peaks` mirrored around the
 * center (coarser). A column outside the stem is NaN, NaN.
 */
export function waveWindowColumns(
	source: WaveSource,
	from: number,
	to: number,
	columns: number,
): Float32Array {
	const out = new Float32Array(columns * 2);
	const span = to - from;
	const perColumn = columns > 0 ? span / columns : 0;
	const column = source.channels
		? fromAudio(source.channels, perColumn)
		: source.wave
			? fromWave(source.wave, perColumn)
			: fromPeaks(source.peaks);
	for (let x = 0; x < columns; x++) {
		const f = from + (x / columns) * span;
		const { lo, hi } = f >= 0 && f < 1 ? column(f) : { lo: Number.NaN, hi: Number.NaN };
		out[x * 2] = lo;
		out[x * 2 + 1] = hi;
	}
	return out;
}
