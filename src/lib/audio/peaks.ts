import { STEM_WAVE_SAMPLES_PER_BIN, STEM_WAVE_SCALE } from "#lib/constants/stemWave.js";
import type { StemWave } from "#lib/utils/parseStemWave.js";

/**
 * Reduce an AudioBuffer to `bins` peak values (max absolute sample per bin,
 * across all channels). The result is what the waveform canvas draws and,
 * later, what gets stored in Turso so reviewers never have to decode audio
 * just to see a waveform.
 */
/** Number of waveform bins per stem; also what gets stored in the database. */
export const PEAK_BINS = 1024;

export function computePeaks(buffer: AudioBuffer, bins = PEAK_BINS): Float32Array {
	const peaks = new Float32Array(bins);
	const length = buffer.length;
	const samplesPerBin = length / bins;

	for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
		const data = buffer.getChannelData(channel);
		for (let bin = 0; bin < bins; bin++) {
			const start = Math.floor(bin * samplesPerBin);
			const end = Math.min(length, Math.floor((bin + 1) * samplesPerBin));
			let max = 0;
			for (let i = start; i < end; i++) {
				const v = Math.abs(data[i]);
				if (v > max) max = v;
			}
			// Keep the loudest channel per bin so a hard-panned stem still shows up
			if (max > peaks[bin]) peaks[bin] = max;
		}
	}
	// A hot MP3 decodes past full scale (the codec's overshoot); the waveform draws at 1 and the server keeps peaks in 0..1 (Kevin: a mix refused as "peaks (0..1) are required").
	for (let bin = 0; bin < bins; bin++) if (peaks[bin]! > 1) peaks[bin] = 1;
	return peaks;
}

/**
 * Peaks of the sum of several buffers — the waveform of the mix as it would
 * play, rather than the sum of each stem's peaks (which overstates where
 * stems cancel). Channels are averaged per stem, bins span the longest
 * buffer, and the result is normalized so the loudest bin is 1.
 */
export function computeMixPeaks(buffers: AudioBuffer[], bins = PEAK_BINS): Float32Array {
	return computeMix(buffers, bins).peaks;
}

/** A sample of the mix as a signed byte on the detail peaks' scale, rounded away from zero at the half. */
const toByte = (v: number, loudest: number) =>
	Math.sign(v) * Math.min(STEM_WAVE_SCALE, Math.round((Math.abs(v) * STEM_WAVE_SCALE) / loudest));

/** A stretch of the mix into `out` (from its start): each stem's channels averaged, the stems summed; a stem past its end adds nothing. A loop per channel, which the engine runs far faster than a sum per sample. */
function mixBlock(stems: Float32Array[][], from: number, to: number, out: Float64Array): void {
	out.fill(0, 0, to - from);
	for (const data of stems) {
		const end = Math.min(to, data[0].length);
		for (const channel of data)
			for (let i = from; i < end; i++) out[i - from]! += channel[i]! / data.length;
	}
}

/** The loudest absolute value of `block[from..to)`. */
function maxAbs(block: Float64Array, from: number, to: number): number {
	let max = 0;
	for (let i = from; i < to; i++) {
		const abs = Math.abs(block[i]!);
		if (abs > max) max = abs;
	}
	return max;
}

/** The lowest and highest value of the block's first `length`, each from the center line. */
function lowHigh(block: Float64Array, length: number): { lo: number; hi: number } {
	let lo = 0;
	let hi = 0;
	for (let i = 0; i < length; i++) {
		const v = block[i]!;
		if (v > hi) hi = v;
		else if (v < lo) lo = v;
	}
	return { lo, hi };
}

/**
 * Takes the mix a block at a time (`block` holds samples `from`..`to`) into
 * `peaks`: bin `bin` is the samples up to `binEnd`, as `computePeaks` cuts
 * them; samples past the last bin's end are left out.
 */
function peakFold(peaks: Float32Array, length: number) {
	const perPeak = length / peaks.length;
	let bin = 0;
	let binEnd = Math.floor(perPeak);
	return (block: Float64Array, from: number, to: number): void => {
		for (let i = from; i < to;) {
			const stop = Math.min(to, binEnd);
			if (stop > i) peaks[bin] = Math.max(peaks[bin] ?? 0, maxAbs(block, i - from, stop - from));
			if (stop < to) binEnd = ++bin < peaks.length ? Math.floor((bin + 1) * perPeak) : Infinity;
			i = Math.max(i, stop);
		}
	};
}

/**
 * `computeMixPeaks` with the mix's detail peaks from the same pass over
 * the samples: the sum's lowest and highest sample every `samplesPerBin`
 * frames, each starting from the center line, as signed bytes with the
 * mix's loudest sample at full scale, in the shape of a stem's detail
 * peaks file (utils/parseStemWave.ts). The Comments row draws them when
 * the view is zoomed in (docs/stem-engine.md "Detail for a streamed
 * stem"), where 1,024 peaks for the song are blocks. Null for silence.
 * The pass runs on the main thread when a buffered song has loaded, so it
 * mixes a detail bin's frames at a time (`mixBlock`).
 */
export function computeMix(
	buffers: AudioBuffer[],
	bins = PEAK_BINS,
	samplesPerBin = STEM_WAVE_SAMPLES_PER_BIN,
): { peaks: Float32Array; wave: StemWave | null } {
	const peaks = new Float32Array(bins);
	const length = buffers.reduce((max, b) => Math.max(max, b.length), 0);
	if (length === 0) return { peaks, wave: null };
	const stems = buffers.map((b) =>
		Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)),
	);
	const block = new Float64Array(samplesPerBin);
	const pairs = new Float32Array(Math.ceil(length / samplesPerBin) * 2);
	const takePeaks = peakFold(peaks, length);
	for (let from = 0; from < length; from += samplesPerBin) {
		const to = Math.min(length, from + samplesPerBin);
		mixBlock(stems, from, to, block);
		const { lo, hi } = lowHigh(block, to - from);
		pairs[(from / samplesPerBin) * 2] = lo;
		pairs[(from / samplesPerBin) * 2 + 1] = hi;
		takePeaks(block, from, to);
	}
	const loudest = peaks.reduce((max, p) => Math.max(max, p), 0);
	if (loudest === 0) return { peaks, wave: null };
	for (let b = 0; b < bins; b++) peaks[b]! /= loudest;
	return {
		peaks,
		wave: {
			pairs: Int8Array.from(pairs, (v) => toByte(v, loudest)),
			perSecond: (buffers[0]?.sampleRate ?? 0) / samplesPerBin,
		},
	};
}

/**
 * A stand-in for `computeMixPeaks` before the audio is decoded, from the
 * per-stem peaks the manifest carries: each stem's bins (which span that
 * stem's own length) are placed on the song's length and combined as the
 * root of the sum of squares, then normalized.
 */
export function combinePeaks(
	stems: { peaks: number[]; duration: number }[],
	duration: number,
	bins = PEAK_BINS,
): number[] {
	const peaks: number[] = Array.from({ length: bins }, () => 0);
	if (duration <= 0) return peaks;
	let loudest = 0;
	for (let bin = 0; bin < bins; bin++) {
		const t = ((bin + 0.5) / bins) * duration;
		let sum = 0;
		for (const stem of stems) {
			if (stem.peaks.length === 0 || t >= stem.duration) continue;
			const own = Math.min(
				stem.peaks.length - 1,
				Math.floor((t / stem.duration) * stem.peaks.length),
			);
			sum += stem.peaks[own] ** 2;
		}
		peaks[bin] = Math.sqrt(sum);
		if (peaks[bin] > loudest) loudest = peaks[bin];
	}
	return loudest > 0 ? peaks.map((p) => p / loudest) : peaks;
}
