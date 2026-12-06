import { describe, expect, test } from "vite-plus/test";
import { dropIndexAt } from "./dropIndexAt";
import { moveId } from "./moveId";
import { reorderWithinGroup } from "./reorderWithinGroup";

describe("dropIndexAt", () => {
	const boxes = [
		{ top: 0, height: 40 },
		{ top: 40, height: 40 },
		{ top: 80, height: 40 },
	];
	test("a row dragged down moves once the pointer is past the middle of the row below, not its own", () => {
		expect(dropIndexAt(boxes, 25, 0)).toBe(0);
		expect(dropIndexAt(boxes, 59, 0)).toBe(0);
		expect(dropIndexAt(boxes, 65, 0)).toBe(1);
		expect(dropIndexAt(boxes, 105, 0)).toBe(2);
		expect(dropIndexAt(boxes, 500, 0)).toBe(2);
	});
	test("a row dragged up moves once the pointer is past the middle of the row above", () => {
		expect(dropIndexAt(boxes, 65, 2)).toBe(2);
		expect(dropIndexAt(boxes, 55, 2)).toBe(1);
		expect(dropIndexAt(boxes, 10, 2)).toBe(0);
		expect(dropIndexAt(boxes, -50, 2)).toBe(0);
	});
	test("a row in the middle stays while the pointer is between its neighbors' middles", () => {
		expect(dropIndexAt(boxes, 21, 1)).toBe(1);
		expect(dropIndexAt(boxes, 99, 1)).toBe(1);
		expect(dropIndexAt(boxes, 19, 1)).toBe(0);
		expect(dropIndexAt(boxes, 101, 1)).toBe(2);
	});
	test("no rows: the top", () => {
		expect(dropIndexAt([], 5, 0)).toBe(0);
	});
});

describe("moveId", () => {
	test("moves an id to an index, clamped", () => {
		expect(moveId(["a", "b", "c"], "c", 0)).toEqual(["c", "a", "b"]);
		expect(moveId(["a", "b", "c"], "a", 9)).toEqual(["b", "c", "a"]);
		expect(moveId(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
		expect(moveId(["a", "b", "c"], "zz", 0)).toEqual(["a", "b", "c"]);
	});
});

describe("reorderWithinGroup", () => {
	test("refills the group's slots in the new order and leaves everything else in place", () => {
		// Finished: f1 f2; in progress: p1 p2 p3, interleaved in the list.
		const all = ["p1", "f1", "p2", "p3", "f2"];
		expect(reorderWithinGroup(all, ["p3", "p1", "p2"])).toEqual(["p3", "f1", "p1", "p2", "f2"]);
		expect(reorderWithinGroup(all, ["f2", "f1"])).toEqual(["p1", "f2", "p2", "p3", "f1"]);
		expect(reorderWithinGroup(all, [])).toEqual(all);
	});
});
