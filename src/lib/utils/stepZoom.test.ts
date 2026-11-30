import { describe, expect, test } from "vite-plus/test";
import { stepZoom } from "./stepZoom";

describe("stepZoom", () => {
	test("a step in multiplies by the factor, a step out divides", () => {
		expect(stepZoom(40, 1, 1.5, 4, 400)).toBe(60);
		expect(stepZoom(60, -1, 1.5, 4, 400)).toBe(40);
	});
	test("stays within the limits", () => {
		expect(stepZoom(300, 1, 1.5, 4, 400)).toBe(400);
		expect(stepZoom(5, -1, 1.5, 4, 400)).toBe(4);
	});
	test("several steps at once", () => {
		expect(stepZoom(10, 2, 2, 1, 100)).toBe(40);
	});
});
