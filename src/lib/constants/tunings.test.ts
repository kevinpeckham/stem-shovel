import { describe, expect, test } from "vite-plus/test";
import { DEFAULT_TUNING_ID, TUNINGS, TUNINGS_OPTIONS } from "./tunings";

const notesOf = (id: string) => TUNINGS.find((t) => t.id === id)?.notes;

describe("TUNINGS", () => {
	test("a mandolin's four courses, low to high: G3 D4 A4 E5, one target a course", () => {
		expect(notesOf("mandolin")).toEqual([55, 62, 69, 76]);
		expect(TUNINGS.find((t) => t.id === "mandolin")?.label).toBe("Mandolin - Standard");
	});

	test("a five-string banjo's open G as the strings lie, the high drone (string 5) first: g4 D3 G3 B3 D4", () => {
		expect(notesOf("banjo-open-g")).toEqual([67, 50, 55, 59, 62]);
		expect(TUNINGS.find((t) => t.id === "banjo-open-g")?.label).toBe("Banjo - Open G");
	});

	test("every tuning has its own id and label, and no tuning names a note twice: the tuner keys its strings by note", () => {
		expect(new Set(TUNINGS.map((t) => t.id)).size).toBe(TUNINGS.length);
		expect(new Set(TUNINGS.map((t) => t.label)).size).toBe(TUNINGS.length);
		for (const t of TUNINGS) expect(new Set(t.notes).size, t.id).toBe(t.notes.length);
	});

	test("the ids a browser may have remembered are still there, and the picker lists every tuning", () => {
		for (const id of [
			"chromatic",
			"standard",
			"drop-d",
			"half-down",
			"dadgad",
			"open-g",
			"bass",
			"bass-5",
			"ukulele",
		])
			expect(notesOf(id), id).toBeDefined();
		expect(notesOf(DEFAULT_TUNING_ID)).toBeDefined();
		expect(TUNINGS_OPTIONS.map((o) => o.value)).toEqual(TUNINGS.map((t) => t.id));
	});
});
