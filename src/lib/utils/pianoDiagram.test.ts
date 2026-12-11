import { describe, expect, test } from "vite-plus/test";
import { pianoDiagram } from "./pianoDiagram";

/** The indexes of the lit white keys, and of the white keys the lit black keys follow. */
const lit = (d: ReturnType<typeof pianoDiagram>) => ({
	whites: d.whites.flatMap((on, i) => (on ? [i] : [])),
	blacks: d.blacks.filter((b) => b.lit).map((b) => b.after),
});

describe("pianoDiagram", () => {
	test("two octaves from C: fourteen white keys and ten black, the chord's keys lit", () => {
		const d = pianoDiagram([0, 4, 7]);
		expect(d.from).toBe("C");
		expect(d.whites).toHaveLength(14);
		expect(d.blacks.map((b) => b.after)).toEqual([0, 1, 3, 4, 5, 7, 8, 10, 11, 12]);
		expect(lit(d)).toEqual({ whites: [0, 2, 4], blacks: [] });
		expect(d.pitchClasses).toEqual([0, 4, 7]);
	});
	test("a chord whose lowest key is F or above is drawn on a keyboard from F, so it has room above", () => {
		// Am: A C E.
		const d = pianoDiagram([9, 12, 16]);
		expect(d.from).toBe("F");
		expect(d.blacks.map((b) => b.after)).toEqual([0, 1, 2, 4, 5, 7, 8, 9, 11, 12]);
		expect(lit(d)).toEqual({ whites: [2, 4, 6], blacks: [] });
	});
	test("black keys light too", () => {
		// B♭9: B♭ D F A♭ C.
		const d = pianoDiagram([10, 14, 17, 20, 24]);
		expect(d.from).toBe("F");
		expect(lit(d)).toEqual({ whites: [5, 7, 11], blacks: [2, 8] });
		expect(d.pitchClasses).toEqual([10, 2, 5, 8, 0]);
	});
	test("a tone past the last key comes down an octave", () => {
		// E, and an E two octaves up: off a keyboard that ends on B.
		expect(lit(pianoDiagram([4, 28]))).toEqual({ whites: [2, 9], blacks: [] });
	});
	test("no keys: the keyboard with nothing lit", () => {
		const d = pianoDiagram([]);
		expect(d.from).toBe("C");
		expect(lit(d)).toEqual({ whites: [], blacks: [] });
	});
});
