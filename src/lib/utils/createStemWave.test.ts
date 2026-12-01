import { describe, expect, test } from "vite-plus/test";
import { createStemWave } from "./createStemWave";
import { parseStemWave } from "./parseStemWave";

/** Little-endian 16-bit words as bytes. */
const bytes = (words: number[]) => {
	const out = new Uint8Array(words.length * 2);
	for (const [i, w] of words.entries()) {
		const u = w < 0 ? w + 0x10000 : w;
		out[i * 2] = u & 0xff;
		out[i * 2 + 1] = u >> 8;
	}
	return out;
};
const read = (file: Uint8Array) => parseStemWave(file.buffer as ArrayBuffer)!;

describe("createStemWave", () => {
	test("each bin's lowest and highest sample, as signed bytes, behind a header that says the rate and the bin's size", () => {
		const fold = createStemWave({ channels: 1, samplesPerBin: 2, rate: 48000 });
		fold.push(bytes([16384, -32768, 0, 8192, 0, 0]));
		const wave = read(fold.finish());
		expect(wave.perSecond).toBe(24000);
		expect([...wave.pairs]).toEqual([-127, 64, 0, 32, 0, 0]);
	});

	test("a stereo frame counts once, and a bin takes the extremes of both channels", () => {
		const fold = createStemWave({ channels: 2, samplesPerBin: 2, rate: 48000 });
		// Two frames to a bin: left then right. The right channel alone carries the sound.
		fold.push(bytes([0, 32767, 0, -16384, 0, 0, 0, 0]));
		expect([...read(fold.finish()).pairs]).toEqual([-64, 127, 0, 0]);
	});

	test("a signal all above zero still draws from the center line", () => {
		const fold = createStemWave({ channels: 1, samplesPerBin: 2, rate: 48000 });
		fold.push(bytes([8192, 16384]));
		expect([...read(fold.finish()).pairs]).toEqual([0, 64]);
	});

	test("bytes split anywhere between chunks fold as if they came whole", () => {
		const whole = bytes([100, -20000, 30000, 5, -7, 12000, 1, 2]);
		const one = createStemWave({ channels: 2, samplesPerBin: 1, rate: 48000 });
		one.push(whole);
		for (const cut of [1, 2, 3, 5, 7]) {
			const split = createStemWave({ channels: 2, samplesPerBin: 1, rate: 48000 });
			split.push(whole.subarray(0, cut));
			split.push(whole.subarray(cut));
			expect([...split.finish()]).toEqual([...one.finish()]);
		}
	});

	test("a last bin short of its size still counts; nothing pushed is a file of no bins", () => {
		const fold = createStemWave({ channels: 1, samplesPerBin: 4, rate: 48000 });
		fold.push(bytes([0, 0, 0, 0, 16384]));
		expect([...read(fold.finish()).pairs]).toEqual([0, 0, 0, 64]);
		const empty = createStemWave({ channels: 1, samplesPerBin: 4, rate: 48000 }).finish();
		expect(empty).toHaveLength(16);
		expect(read(empty).pairs).toHaveLength(0);
	});
});

describe("parseStemWave", () => {
	test("null for what is not a detail peaks file: another magic, a short file, fewer bins than the header says", () => {
		const fold = createStemWave({ channels: 1, samplesPerBin: 2, rate: 48000 });
		fold.push(bytes([1, 2, 3, 4]));
		const file = fold.finish();
		expect(parseStemWave(new ArrayBuffer(8))).toBeNull();
		const other = file.slice();
		other[0] = 0x58;
		expect(parseStemWave(other.buffer as ArrayBuffer)).toBeNull();
		expect(parseStemWave(file.slice(0, file.length - 1).buffer as ArrayBuffer)).toBeNull();
	});
});
