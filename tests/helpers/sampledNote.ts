import { execFileSync } from "node:child_process";
import ffmpegPath from "ffmpeg-static";

/** The rate the tuner's own input asks for, and the fake context's. */
export const SAMPLE_RATE = 48000;

const decoded = new Map<string, Float32Array>();

/**
 * One note of a sampled instrument as the app ships it (static/kits/<kit>,
 * FreePats' CC0 recordings; scripts/instrument-samples.ts), decoded to mono
 * at 48 kHz by the ffmpeg binary the app already installs: a real string
 * for a test of the pitch detector, where a sine proves little. The file
 * is named as the sampler names it ("E1", "Fs1").
 */
export function sampledNote(kit: "bass" | "guitar" | "eguitar", name: string): Float32Array {
	const file = `static/kits/${kit}/${name}.mp3`;
	const known = decoded.get(file);
	if (known) return known;
	if (!ffmpegPath) throw new Error("ffmpeg-static has no binary: run `bun install`");
	const bytes = execFileSync(
		ffmpegPath,
		["-v", "error", "-i", file, "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "f32le", "-"],
		{ maxBuffer: 64 * 1024 * 1024 },
	);
	const samples = new Float32Array(
		bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
	);
	decoded.set(file, samples);
	return samples;
}

/**
 * The sample played at `rate`, as a buffer source with that playback rate
 * sounds it: 0.5 is the octave below, which is how the chord player's bass
 * reaches a five-string's low B from its B1.
 */
export function playedAt(samples: Float32Array, rate: number): Float32Array {
	if (rate === 1) return samples;
	const out = new Float32Array(Math.floor((samples.length - 1) / rate));
	for (let i = 0; i < out.length; i++) {
		const position = i * rate;
		const index = Math.floor(position);
		const fraction = position - index;
		out[i] = samples[index] * (1 - fraction) + samples[index + 1] * fraction;
	}
	return out;
}
