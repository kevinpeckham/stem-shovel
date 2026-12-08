import { describe, expect, it } from "vite-plus/test";
import { loopPlayStart } from "./loopPlayStart";

describe("loopPlayStart", () => {
	const region = { start: 20, end: 30 };
	it("is the stretch's start from before it and from past its end", () => {
		expect(loopPlayStart(5, region)).toBe(20);
		expect(loopPlayStart(42, region)).toBe(20);
	});
	it("counts the stretch's own end as outside (the next pass begins at the start)", () => {
		expect(loopPlayStart(30, region)).toBe(20);
	});
	it("is the playhead when it is inside the stretch, its start included", () => {
		expect(loopPlayStart(20, region)).toBe(20);
		expect(loopPlayStart(27.5, region)).toBe(27.5);
	});
	it("is the playhead when nothing loops", () => {
		expect(loopPlayStart(42, null)).toBe(42);
	});
});
