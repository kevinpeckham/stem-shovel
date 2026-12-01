import {
	STEM_WAVE_HEADER_BYTES,
	STEM_WAVE_MAGIC,
	STEM_WAVE_SCALE,
} from "#lib/constants/stemWave.js";

/**
 * A stem's detail peaks file (constants/stemWave.ts) from a stream of
 * 16-bit little-endian PCM, the channels interleaved (ffmpeg's `-f s16le`),
 * as the jobs function decodes a rendition (src/lib/server/transcode.ts):
 * each chunk is folded as it arrives into a lowest and a highest value per
 * `samplesPerBin` frames, across the channels, so a hard-panned stem shows
 * at its height. The memory is two bytes a bin however long the file.
 * Bytes left over from a chunk that ends inside a sample carry into the
 * next. A bin starts at the center line, as a column of decoded audio does
 * (utils/columnPeak.ts).
 */
export interface StemWaveFold {
	push(chunk: Uint8Array): void;
	/** The file: the header, then the bins. */
	finish(): Uint8Array<ArrayBuffer>;
}

/** A 16-bit extreme as a signed byte, rounded away from zero at the half. */
const toByte = (v: number) =>
	Math.sign(v) * Math.min(STEM_WAVE_SCALE, Math.round((Math.abs(v) * STEM_WAVE_SCALE) / 0x8000));

export function createStemWave(opts: {
	channels: number;
	samplesPerBin: number;
	rate: number;
}): StemWaveFold {
	const perBin = opts.samplesPerBin * opts.channels;
	const bins: number[] = [];
	let lo = 0;
	let hi = 0;
	let taken = 0;
	let odd: number | null = null;
	function take(word: number) {
		const v = word >= 0x8000 ? word - 0x10000 : word;
		if (v > hi) hi = v;
		else if (v < lo) lo = v;
		if (++taken === perBin) close();
	}
	function close() {
		bins.push(toByte(lo), toByte(hi));
		lo = 0;
		hi = 0;
		taken = 0;
	}
	return {
		push(chunk) {
			let i = 0;
			if (odd !== null && chunk.length > 0) {
				take((chunk[0]! << 8) | odd);
				odd = null;
				i = 1;
			}
			for (; i + 1 < chunk.length; i += 2) take((chunk[i + 1]! << 8) | chunk[i]!);
			odd = i < chunk.length ? chunk[i]! : odd;
		},
		finish() {
			if (taken > 0) close();
			const out = new Uint8Array(STEM_WAVE_HEADER_BYTES + bins.length);
			for (let i = 0; i < 4; i++) out[i] = STEM_WAVE_MAGIC.charCodeAt(i);
			const head = new DataView(out.buffer);
			head.setUint32(4, opts.rate, true);
			head.setUint32(8, opts.samplesPerBin, true);
			head.setUint32(12, bins.length / 2, true);
			new Int8Array(out.buffer, STEM_WAVE_HEADER_BYTES).set(bins);
			return out;
		},
	};
}
