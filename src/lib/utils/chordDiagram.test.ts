import { shapeFrom, shapeOf } from "@barmark/fretboard";
import { describe, expect, test } from "vite-plus/test";
import { chordDiagram } from "./chordDiagram";

describe("chordDiagram", () => {
	test("an open chord: a dot for each fretted string, the open and the muted strings named, from the nut", () => {
		expect(chordDiagram(shapeOf("x32010"))).toEqual({
			fingering: "x32010",
			base: 1,
			rows: 4,
			dots: [
				{ string: 1, row: 3 },
				{ string: 2, row: 2 },
				{ string: 4, row: 1 },
			],
			barre: null,
			open: [3, 5],
			muted: [0],
		});
	});
	test("a barre is one bar, and the strings it holds have no dot of their own", () => {
		const f = chordDiagram(shapeOf("133211"));
		expect(f.barre).toEqual({ row: 1, from: 0, to: 5 });
		expect(f.dots).toEqual([
			{ string: 1, row: 3 },
			{ string: 2, row: 3 },
			{ string: 3, row: 2 },
		]);
		expect(f.open).toEqual([]);
	});
	test("up the neck the rows count from the shape's first fret", () => {
		const d = chordDiagram(shapeOf("x46454"));
		expect(d.base).toBe(4);
		expect(d.barre).toEqual({ row: 1, from: 1, to: 5 });
		expect(d.dots).toEqual([
			{ string: 2, row: 3 },
			{ string: 4, row: 2 },
		]);
		expect(d.muted).toEqual([0]);
	});
	test("four fret spaces, or five for a shape that reaches that far", () => {
		expect(chordDiagram(shapeOf("x32010")).rows).toBe(4);
		const wide = chordDiagram(shapeFrom([-1, 3, 5, 5, 7, -1]));
		expect(wide.rows).toBe(5);
		expect(Math.max(...wide.dots.map((d) => d.row))).toBe(5);
	});
	test("the fingering as text, with spaces once a fret has two digits", () => {
		expect(chordDiagram(shapeFrom([-1, 10, 12, 12, 11, 10])).fingering).toBe("x 10 12 12 11 10");
	});
	test("one string played is a note, not a chord: its dot (or ring), and no crosses over the other five", () => {
		const fretted = chordDiagram({ frets: [-1, -1, -1, -1, 1, -1], base: 1 });
		expect(fretted.dots).toEqual([{ string: 4, row: 1 }]);
		expect(fretted.muted).toEqual([]);
		expect(fretted.fingering).toBe("xxxx1x");
		const open = chordDiagram({ frets: [-1, -1, -1, 0, -1, -1], base: 1 });
		expect(open.open).toEqual([3]);
		expect(open.muted).toEqual([]);
		// Two strings is a chord's business again.
		expect(chordDiagram({ frets: [-1, -1, -1, 0, 1, -1], base: 1 }).muted).toEqual([0, 1, 2, 5]);
	});
});
