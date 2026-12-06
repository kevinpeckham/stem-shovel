import { describe, expect, it } from "vite-plus/test";
import { followPointer } from "./followPointer";

const pointer = (type: string, pointerId: number, clientY = 0) =>
	Object.assign(new Event(type), { pointerId, clientY }) as unknown as PointerEvent;

function following(pointerId = 1) {
	const page = new EventTarget();
	const moves: number[] = [];
	let ends = 0;
	const stop = followPointer(
		pointerId,
		{ move: (e) => moves.push(e.clientY), end: () => ends++ },
		page,
	);
	return { page, moves, ends: () => ends, stop };
}

describe("followPointer", () => {
	it("hears the pointer's moves wherever they land, and no other pointer's", () => {
		const { page, moves } = following(1);
		page.dispatchEvent(pointer("pointermove", 1, 10));
		page.dispatchEvent(pointer("pointermove", 2, 99));
		page.dispatchEvent(pointer("pointermove", 1, 20));
		expect(moves).toEqual([10, 20]);
	});

	it.each(["pointerup", "pointercancel"])("ends once on %s, and hears nothing after", (type) => {
		const { page, moves, ends } = following(1);
		page.dispatchEvent(pointer(type, 1));
		page.dispatchEvent(pointer(type, 1));
		page.dispatchEvent(pointer("pointermove", 1, 30));
		expect(ends()).toBe(1);
		expect(moves).toEqual([]);
	});

	it("is not ended by another pointer lifting", () => {
		const { page, moves, ends } = following(1);
		page.dispatchEvent(pointer("pointerup", 2));
		page.dispatchEvent(pointer("pointermove", 1, 5));
		expect(ends()).toBe(0);
		expect(moves).toEqual([5]);
	});

	it("stops when told to, without ending", () => {
		const { page, moves, ends, stop } = following(1);
		stop();
		page.dispatchEvent(pointer("pointermove", 1, 5));
		page.dispatchEvent(pointer("pointerup", 1));
		expect(moves).toEqual([]);
		expect(ends()).toBe(0);
	});
});
