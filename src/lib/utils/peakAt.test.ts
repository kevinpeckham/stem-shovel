import { describe, expect, test } from "vite-plus/test";
import { peakAt } from "./peakAt";

describe("peakAt", () => {
	test("the stored peak whose bin holds the fraction", () => {
		expect(peakAt([0.1, 0.2, 0.3, 0.4], 0)).toBe(0.1);
		expect(peakAt([0.1, 0.2, 0.3, 0.4], 0.5)).toBe(0.3);
		expect(peakAt([0.1, 0.2, 0.3, 0.4], 0.99)).toBe(0.4);
	});
	test("the end reads the last bin; no peaks read silence", () => {
		expect(peakAt([0.1, 0.2], 1)).toBe(0.2);
		expect(peakAt([], 0.5)).toBe(0);
	});
});
