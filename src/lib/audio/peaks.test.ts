import { describe, expect, it } from "vite-plus/test";
import { fakeAudioBuffer } from "../../../tests/helpers/fakeAudioBuffer";
import { combinePeaks, computeMix, computeMixPeaks, computePeaks } from "./peaks";

const round = (peaks: ArrayLike<number>) => Array.from(peaks, (p) => +p.toFixed(4));

describe("computePeaks", () => {
	it("keeps the loudest absolute sample per bin across the channels", () => {
		const left = new Float32Array([0.1, -0.9, 0.2, 0.3]);
		const right = new Float32Array([0.5, 0.1, -0.4, 0]);
		expect(round(computePeaks(fakeAudioBuffer([left, right]), 2))).toEqual([0.9, 0.4]);
		expect(round(computePeaks(fakeAudioBuffer([left]), 2))).toEqual([0.9, 0.3]);
	});
	it("leaves a bin at zero when there are more bins than samples", () => {
		const mono = fakeAudioBuffer([new Float32Array([0.5, 0.25, 1])]);
		expect(round(computePeaks(mono, 6))).toEqual([0, 0.5, 0, 0.25, 0, 1]);
	});
	it("clamps a bin at full scale: a hot MP3 decodes past 1 and the server keeps peaks in 0..1", () => {
		const hot = fakeAudioBuffer([new Float32Array([0.5, 1.4, -1.2, 0.9])]);
		expect(round(computePeaks(hot, 2))).toEqual([1, 1]);
	});
	it("defaults to 1024 bins", () => {
		expect(computePeaks(fakeAudioBuffer([new Float32Array(8)]))).toHaveLength(1024);
	});
});

describe("computeMixPeaks", () => {
	it("takes the peaks of the sum, normalized to the loudest bin", () => {
		const a = fakeAudioBuffer([new Float32Array([1, -1])]);
		const b = fakeAudioBuffer([new Float32Array([0.5, 0.5])]);
		expect(round(computeMixPeaks([a, b], 2))).toEqual([1, 0.3333]);
	});
	it("shows stems that cancel as silence and averages a stem's channels", () => {
		const up = fakeAudioBuffer([new Float32Array([1, 0])]);
		const down = fakeAudioBuffer([new Float32Array([-1, 0])]);
		expect(round(computeMixPeaks([up, down], 2))).toEqual([0, 0]);
		const stereo = fakeAudioBuffer([new Float32Array([1, 0]), new Float32Array([0, 0])]);
		const mono = fakeAudioBuffer([new Float32Array([0, 0.25])]);
		expect(round(computeMixPeaks([stereo, mono], 2))).toEqual([1, 0.5]);
	});
	it("spans the longest buffer and ignores a shorter one past its end", () => {
		const long = fakeAudioBuffer([new Float32Array([1, 1, 1, 1])]);
		const short = fakeAudioBuffer([new Float32Array([1])]);
		expect(round(computeMixPeaks([long, short], 2))).toEqual([1, 0.5]);
		expect(round(computeMixPeaks([], 3))).toEqual([0, 0, 0]);
	});
});

describe("computeMix", () => {
	it("gives the same peaks as computeMixPeaks, and the mix's lowest and highest sample per stretch as signed bytes on the same scale", () => {
		const a = fakeAudioBuffer([new Float32Array([1, -1, 0.25, 0])], 48_000);
		const b = fakeAudioBuffer([new Float32Array([0.5, 0.5, 0.25, -0.75])], 48_000);
		const mix = computeMix([a, b], 2, 2);
		expect(round(mix.peaks)).toEqual(round(computeMixPeaks([a, b], 2)));
		// The sum is 1.5, -0.5, 0.5, -0.75: the loudest sample, 1.5, is full scale.
		expect([...mix.wave!.pairs]).toEqual([-42, 127, -64, 42]);
		expect(mix.wave!.perSecond).toBe(24_000);
	});
	it("a stretch all above zero still draws from the center line, and a last stretch short of its size counts", () => {
		const up = fakeAudioBuffer([new Float32Array([0.5, 1, 0.25])], 48_000);
		expect([...computeMix([up], 2, 2).wave!.pairs]).toEqual([0, 127, 0, 32]);
	});
	it("agrees with a sample-by-sample sum whatever the lengths, the bins and the block size", () => {
		// A fixed pseudo-random signal, so a failure repeats.
		let seed = 7;
		const noise = (n: number) =>
			Float32Array.from(
				{ length: n },
				() => ((seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1) * 0.8,
			);
		for (const [long, short, bins, per] of [
			[1000, 613, 16, 64],
			[257, 256, 1024, 256],
			[96, 5, 7, 10],
		] as const) {
			const a = fakeAudioBuffer([noise(long), noise(long)], 48_000);
			const b = fakeAudioBuffer([noise(short)], 48_000);
			const at = (i: number) =>
				(a.getChannelData(0)[i]! + a.getChannelData(1)[i]!) / 2 + (b.getChannelData(0)[i] ?? 0);
			const mix = computeMix([a, b], bins, per);
			const peaks = Array.from({ length: bins }, (_, bin) => {
				let max = 0;
				for (
					let i = Math.floor((bin * long) / bins);
					i < Math.floor(((bin + 1) * long) / bins);
					i++
				)
					max = Math.max(max, Math.abs(at(i)));
				return max;
			});
			const loudest = Math.max(...peaks);
			expect(round(mix.peaks)).toEqual(round(peaks.map((p) => p / loudest)));
			const pairs = Array.from({ length: Math.ceil(long / per) * 2 }, (_, k) => {
				let v = 0;
				for (let i = (k >> 1) * per; i < Math.min(long, ((k >> 1) + 1) * per); i++)
					v = k % 2 ? Math.max(v, at(i)) : Math.min(v, at(i));
				return Math.sign(v) * Math.min(127, Math.round((Math.abs(v) * 127) / loudest)) + 0;
			});
			expect([...mix.wave!.pairs]).toEqual(pairs);
		}
	});
	it("no detail for silence or for no buffers", () => {
		expect(computeMix([], 2, 2).wave).toBeNull();
		expect(computeMix([fakeAudioBuffer([new Float32Array(4)])], 2, 2).wave).toBeNull();
	});
});

describe("combinePeaks", () => {
	it("combines stored peaks as the root of the sum of squares, normalized", () => {
		const stems = [
			{ peaks: [0.6, 0.3], duration: 2 },
			{ peaks: [0.8, 0], duration: 2 },
		];
		expect(round(combinePeaks(stems, 2, 2))).toEqual([1, 0.3]);
	});
	it("places a shorter stem on the song's length and skips one without peaks", () => {
		const stems = [
			{ peaks: [1], duration: 1 },
			{ peaks: [], duration: 2 },
		];
		expect(combinePeaks(stems, 2, 2)).toEqual([1, 0]);
		expect(combinePeaks(stems, 0, 2)).toEqual([0, 0]);
	});
});
