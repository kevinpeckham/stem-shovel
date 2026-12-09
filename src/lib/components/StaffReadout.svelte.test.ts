import { render, screen } from "@testing-library/svelte";
import { describe, expect, test } from "vite-plus/test";
import { spellChord } from "#lib/utils/noteSpelling.js";
import StaffReadout from "./StaffReadout.svelte";

describe("StaffReadout", () => {
	test("names the notes it shows, and says so when it shows none", () => {
		const { rerender } = render(StaffReadout, {
			props: { notes: spellChord([60, 64, 67], false) },
		});
		expect(screen.getByRole("img", { name: "On the staff: C E G" })).toBeInTheDocument();
		void rerender({ notes: [] });
	});
	test("an empty staff still draws its five lines", () => {
		render(StaffReadout, { props: { notes: [] } });
		const staff = screen.getByRole("img", { name: "An empty staff" });
		expect(staff.querySelectorAll("g line")).toHaveLength(5);
		expect(staff.querySelectorAll("ellipse")).toHaveLength(0);
	});
	test("is drawn large enough to read: the lines 8.4 px apart, where they were 4.8 (a request, 2026-10-23)", () => {
		render(StaffReadout, { props: { notes: spellChord([60, 64, 67], false) } });
		const staff = screen.getByRole("img", { name: /On the staff/ });
		// The drawing's own units are unchanged; the picture is 1.75 times them.
		expect(staff.getAttribute("viewBox")).toBe("0 0 112 82");
		expect(Number(staff.getAttribute("width"))).toBeCloseTo(196, 5);
		expect(Number(staff.getAttribute("height"))).toBeCloseTo(143.5, 5);
		const [bottom, next] = [...staff.querySelectorAll("g line")].map((l) =>
			Number(l.getAttribute("y1")),
		);
		const perUnit = Number(staff.getAttribute("height")) / 82;
		expect(Math.abs(bottom! - next!) * perUnit).toBeCloseTo(8.4, 5);
	});
	test("given the keyboard's range, it keeps room for those notes only: C3 to C6 is 114 px tall, not 144", () => {
		// One step past each end: B2 (ten steps under the bottom line) to D6 (thirteen over it), 23 steps of 2.4 and the padding.
		render(StaffReadout, { props: { notes: spellChord([48, 84], false), low: 48, high: 84 } });
		const staff = screen.getByRole("img", { name: /On the staff/ });
		expect(staff.getAttribute("viewBox")).toBe(`0 0 112 ${23 * 2.4 + 10}`);
		expect(Number(staff.getAttribute("height"))).toBeCloseTo(114.1, 5);
		// The lowest and the highest key are inside the picture, a head's height from its edges.
		const ys = [...staff.querySelectorAll("ellipse")].map((e) => Number(e.getAttribute("cy")));
		expect(Math.max(...ys)).toBeLessThanOrEqual(65.2 - 5 - 2.4 + 0.01);
		expect(Math.min(...ys)).toBeGreaterThanOrEqual(5 + 2.4 - 0.01);
	});
	test("a short keyboard still shows the whole staff and a ledger line each side", () => {
		// C4 to C5: the view runs from B3, under middle C's line, to B5, over the first line above.
		render(StaffReadout, { props: { notes: [], low: 60, high: 72 } });
		const staff = screen.getByRole("img", { name: "An empty staff" });
		expect(staff.getAttribute("viewBox")).toBe(`0 0 112 ${(11 + 3) * 2.4 + 10}`);
	});
	test("a head for each note, a ledger line under middle C, and an accidental before a sharp", () => {
		render(StaffReadout, { props: { notes: spellChord([60, 63, 67], false) } });
		const staff = screen.getByRole("img", { name: "On the staff: C D♯ G" });
		expect(staff.querySelectorAll("ellipse")).toHaveLength(3);
		expect(staff.querySelectorAll("g line")).toHaveLength(5 + 1);
		expect(staff).toHaveTextContent("♯");
	});
	test("lights the note an arpeggiator is on", () => {
		render(StaffReadout, { props: { notes: spellChord([60, 64, 67], false), activeMidi: 64 } });
		const staff = screen.getByRole("img", { name: /On the staff/ });
		expect(staff.querySelectorAll("circle")).toHaveLength(1);
		expect(staff.querySelectorAll("ellipse.fill-white")).toHaveLength(1);
	});
});
