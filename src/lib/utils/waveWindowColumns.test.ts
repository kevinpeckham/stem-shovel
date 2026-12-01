import { describe, expect, test } from "vite-plus/test";
import { waveWindowColumns } from "./waveWindowColumns";

const pairs = (a: Float32Array) =>
	Array.from({ length: a.length / 2 }, (_, i) => [a[i * 2], a[i * 2 + 1]]);

describe("waveWindowColumns", () => {
	test("from decoded audio: each column's lowest and highest sample of its stretch", () => {
		const data = new Float32Array([0.1, -0.5, 0.2, 0.3, -0.1, 0.8, 0, 0]);
		// The second half of the stem over two columns: samples 4–5 and 6–7.
		const cols = pairs(waveWindowColumns({ channels: [data], peaks: [] }, 0.5, 1, 2));
		expect(cols[0][0]).toBeCloseTo(-0.1);
		expect(cols[0][1]).toBeCloseTo(0.8);
		expect(cols[1]).toEqual([0, 0]);
	});
	test("from stored peaks: mirrored around the center, the bin at each column's left edge", () => {
		const cols = pairs(
			waveWindowColumns({ channels: null, peaks: [0.2, 0.4, 0.6, 0.8] }, 0.5, 1, 2),
		);
		expect(cols[0][0]).toBeCloseTo(-0.6);
		expect(cols[0][1]).toBeCloseTo(0.6);
		expect(cols[1][1]).toBeCloseTo(0.8);
	});
	test("columns past the stem's end (or before its start) are empty: NaN", () => {
		const cols = pairs(waveWindowColumns({ channels: null, peaks: [0.5, 0.5] }, 0.5, 1.5, 2));
		expect(cols[0][1]).toBeCloseTo(0.5);
		expect(cols[1].every(Number.isNaN)).toBe(true);
		const audio = pairs(waveWindowColumns({ channels: [new Float32Array(4)], peaks: [] }, 1, 2, 2));
		expect(audio.flat().every(Number.isNaN)).toBe(true);
	});
	test("from the detail peaks, without decoded audio: the lowest and highest of the bins a column covers, in −1..1", () => {
		// Four bins over the stem's length: (lo, hi) pairs as signed bytes.
		const wave = { pairs: new Int8Array([-127, 64, -10, 20, 0, 127, -64, 0]), length: 4 };
		const whole = pairs(waveWindowColumns({ channels: null, wave, peaks: [0.1] }, 0, 1, 2));
		expect(whole[0][0]).toBeCloseTo(-1);
		expect(whole[0][1]).toBeCloseTo(64 / 127);
		expect(whole[1][0]).toBeCloseTo(-64 / 127);
		expect(whole[1][1]).toBeCloseTo(1);
		// Zoomed past a bin a column: each column shows the bin it falls in.
		const close = pairs(waveWindowColumns({ channels: null, wave, peaks: [0.1] }, 0.25, 0.5, 4));
		expect(
			close.every(([lo, hi]) => Math.abs(lo + 10 / 127) < 1e-6 && Math.abs(hi - 20 / 127) < 1e-6),
		).toBe(true);
	});
	test("the detail peaks may end a little short of the stem (the rendition's length): silence there, and decoded audio still wins", () => {
		const wave = { pairs: new Int8Array([-127, 127]), length: 2 };
		const cols = pairs(waveWindowColumns({ channels: null, wave, peaks: [0.5] }, 0, 1, 2));
		expect(cols[0]).toEqual([-1, 1]);
		expect(cols[1]).toEqual([0, 0]);
		const audio = pairs(
			waveWindowColumns({ channels: [new Float32Array([0.25, 0.25])], wave, peaks: [] }, 0, 1, 1),
		);
		expect(audio[0][1]).toBeCloseTo(0.25);
	});
	test("no columns, nothing", () => {
		expect(waveWindowColumns({ channels: null, peaks: [1] }, 0, 1, 0)).toHaveLength(0);
	});
});
