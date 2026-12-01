import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { stepPaint } from "./stepPaint";

/** A grid of velocities (0 is off) behind the three calls the paint makes. */
function grid(rows: number[][]) {
	return {
		rows,
		velocityAt: (row: number, step: number) => rows[row]?.[step] ?? 0,
		setCell: (row: number, step: number, on: boolean) => void (rows[row]![step] = on ? 2 : 0),
		setVelocity: (row: number, step: number, v: number) => void (rows[row]![step] = v),
	};
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("stepPaint", () => {
	test("pressing an empty step turns it on, and the drag turns on every step it passes", () => {
		const g = grid([[0, 0, 2, 0]]);
		const paint = stepPaint(g, 450);
		paint.press(0, 0);
		paint.over(0, 1);
		paint.over(0, 2);
		paint.over(0, 3);
		paint.release();
		expect(g.rows[0]).toEqual([2, 2, 2, 2]);
		// Lifted: a pointer passing over later paints nothing.
		g.rows[0]![1] = 0;
		paint.over(0, 1);
		expect(g.rows[0]![1]).toBe(0);
	});

	test("pressing a sounding step turns it off, and the drag turns the others off", () => {
		const g = grid([[3, 2, 0, 1]]);
		const paint = stepPaint(g, 450);
		paint.press(0, 0);
		paint.over(0, 1);
		paint.over(0, 3);
		paint.release();
		expect(g.rows[0]).toEqual([0, 0, 0, 0]);
	});

	test("holding a sounding step brings it back at its next velocity, and the paint is off", () => {
		const g = grid([
			[2, 0],
			[3, 0],
		]);
		const paint = stepPaint(g, 450);
		paint.press(0, 0);
		vi.advanceTimersByTime(450);
		expect(g.rows[0]![0]).toBe(3);
		paint.over(0, 1);
		expect(g.rows[0]![1]).toBe(0);
		paint.release();
		// Round the loop: accent goes to ghost.
		paint.press(1, 0);
		vi.advanceTimersByTime(450);
		expect(g.rows[1]![0]).toBe(1);
	});

	test("a lift before the hold leaves the step off: no velocity change arrives later", () => {
		const g = grid([[2]]);
		const paint = stepPaint(g, 450);
		paint.press(0, 0);
		paint.release();
		vi.advanceTimersByTime(1000);
		expect(g.rows[0]).toEqual([0]);
	});

	test("a press the browser took for scrolling (cancelled) puts back every step it changed, at its velocity", () => {
		const g = grid([
			[0, 0],
			[3, 1],
		]);
		const paint = stepPaint(g, 450);
		// A finger lands on an empty step, slips onto the next, and the page scrolls.
		paint.press(0, 0);
		paint.over(0, 1);
		paint.cancel();
		expect(g.rows[0]).toEqual([0, 0]);
		// The same on sounding steps: they come back as they were, accent and ghost.
		paint.press(1, 0);
		paint.over(1, 1);
		paint.cancel();
		expect(g.rows[1]).toEqual([3, 1]);
		vi.advanceTimersByTime(1000);
		expect(g.rows[1]).toEqual([3, 1]);
	});

	test("a cancel after the hold has stepped the velocity keeps the new velocity", () => {
		const g = grid([[2]]);
		const paint = stepPaint(g, 450);
		paint.press(0, 0);
		vi.advanceTimersByTime(450);
		paint.cancel();
		expect(g.rows[0]).toEqual([3]);
	});

	test("a cancel puts back only this press's steps, not an earlier one's", () => {
		const g = grid([[0, 0, 0]]);
		const paint = stepPaint(g, 450);
		paint.press(0, 0);
		paint.release();
		paint.press(0, 2);
		paint.cancel();
		expect(g.rows[0]).toEqual([2, 0, 0]);
	});
});
