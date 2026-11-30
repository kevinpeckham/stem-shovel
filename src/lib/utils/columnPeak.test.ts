import { describe, expect, test } from "vite-plus/test";
import { columnPeak } from "./columnPeak";

describe("columnPeak", () => {
	test("the highest and lowest sample of the stretch across the channels", () => {
		const left = new Float32Array([0.1, -0.2, 0.5, -0.9, 0.3]);
		const right = new Float32Array([0.7, 0, 0, 0, 0]);
		const { lo, hi } = columnPeak([left, right], 0, 3, 1);
		expect(lo).toBeCloseTo(-0.2);
		expect(hi).toBeCloseTo(0.7);
	});
	test("reads every step-th sample", () => {
		const data = new Float32Array([0, 0.9, 0.2, 0.9, 0.4]);
		expect(columnPeak([data], 0, 5, 2).hi).toBeCloseTo(0.4);
	});
	test("an empty stretch is silence", () => {
		expect(columnPeak([new Float32Array(4)], 4, 4, 1)).toEqual({ lo: 0, hi: 0 });
	});
});
