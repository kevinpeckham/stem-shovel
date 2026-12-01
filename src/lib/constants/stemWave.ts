/**
 * A stem's detail peaks (docs/stem-engine.md "Zoom", "Detail for a streamed
 * stem"): a small file beside the playback rendition, made in the jobs
 * function from the rendition itself, that a zoomed row of a streamed stem
 * draws from. A 16-byte header (the magic, then the rate, the samples a
 * bin and the bin count as little-endian 32-bit words), then a lowest and
 * a highest value per bin as signed bytes (−127..127 for −1..1).
 */
export const STEM_WAVE_MAGIC = "SSW1";
export const STEM_WAVE_HEADER_BYTES = 16;
/** The rendition's rate (src/lib/server/transcode.ts renders every stem at 48 kHz). */
export const STEM_WAVE_RATE = 48000;
/** 256 samples a bin: 187.5 bins a second, a transient within 5 ms; about 90 KB for four minutes. */
export const STEM_WAVE_SAMPLES_PER_BIN = 256;
/** A value's full scale as a signed byte. */
export const STEM_WAVE_SCALE = 127;
