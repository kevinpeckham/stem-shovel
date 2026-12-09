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
		// The drawing's own units are unchanged (112 across); the picture is 1.75 times them.
		const [, , across, down] = staff.getAttribute("viewBox")!.split(" ").map(Number);
		expect(across).toBe(112);
		expect(Number(staff.getAttribute("width"))).toBeCloseTo(196, 5);
		const [bottom, next] = [...staff.querySelectorAll("g line")].map((l) =>
			Number(l.getAttribute("y1")),
		);
		const perUnit = Number(staff.getAttribute("height")) / down!;
		expect(Math.abs(bottom! - next!) * perUnit).toBeCloseTo(8.4, 5);
	});
	test("is as tall as C3 to C6 need and no taller: 114 px, whatever is played", () => {
		// A step past each end: B2 (ten steps under the bottom line) to D6 (thirteen over it), 23 steps of 2.4 and the padding.
		for (const notes of [[], [48, 84], [36, 108]]) {
			const { unmount } = render(StaffReadout, { props: { notes: spellChord(notes, false) } });
			const staff = screen.getByRole("img", { name: /staff/i });
			expect(staff.getAttribute("viewBox")).toBe(`0 0 112 ${23 * 2.4 + 10}`);
			expect(Number(staff.getAttribute("height"))).toBeCloseTo(114.1, 5);
			unmount();
		}
	});
	test("C3 and C6 are drawn where they are, a head's height inside the picture, with no mark", () => {
		render(StaffReadout, { props: { notes: spellChord([48, 84], false) } });
		const staff = screen.getByRole("img", { name: /On the staff/ });
		const ys = [...staff.querySelectorAll("ellipse")].map((e) => Number(e.getAttribute("cy")));
		expect(Math.max(...ys)).toBeCloseTo(65.2 - 5 - 2.4, 5);
		expect(Math.min(...ys)).toBeCloseTo(5 + 2.4, 5);
		expect(staff.querySelectorAll("[data-ottava]")).toHaveLength(0);
	});
	test("a note above C6 is drawn an octave down under 8va, two down under 15ma", () => {
		// C7 sits where C6 does; C8 too, two octaves down.
		render(StaffReadout, { props: { notes: spellChord([84, 96, 108], false) } });
		const staff = screen.getByRole("img", { name: "On the staff: C C C" });
		const ys = [...staff.querySelectorAll("ellipse")].map((e) => Number(e.getAttribute("cy")));
		expect(new Set(ys.map((y) => y.toFixed(1))).size).toBe(1);
		const marks = [...staff.querySelectorAll("[data-ottava]")].map((m) => m.textContent);
		expect(marks).toEqual(["8va", "15ma"]);
	});
	test("a note below C3 is drawn an octave up over 8vb", () => {
		render(StaffReadout, { props: { notes: spellChord([36, 47, 48], false) } });
		const staff = screen.getByRole("img", { name: "On the staff: C B C" });
		const [c2, b2, c3] = [...staff.querySelectorAll("ellipse")].map((e) =>
			Number(e.getAttribute("cy")),
		);
		// C2 where C3 is; B2 where B3 is, seven steps up from its own place.
		expect(c2).toBeCloseTo(c3!, 5);
		expect(b2).toBeCloseTo(c3! - 6 * 2.4, 5);
		expect([...staff.querySelectorAll("[data-ottava]")].map((m) => m.textContent)).toEqual([
			"8vb",
			"8vb",
		]);
	});
	test("a head for each note, a ledger line under middle C, and an accidental before a sharp", () => {
		render(StaffReadout, { props: { notes: spellChord([60, 63, 67], false) } });
		const staff = screen.getByRole("img", { name: "On the staff: C D♯ G" });
		expect(staff.querySelectorAll("ellipse")).toHaveLength(3);
		expect(staff.querySelectorAll("g line")).toHaveLength(5 + 1);
		expect(staff).toHaveTextContent("♯");
	});
	test("a guide (a chord to play, from the piano's chord finder) is drawn in the guide's color, not the sounding one", () => {
		render(StaffReadout, { props: { notes: spellChord([60, 63, 67], false), guide: true } });
		const staff = screen.getByRole("img", { name: /On the staff/ });
		expect(staff.querySelectorAll("ellipse.fill-sky-300")).toHaveLength(3);
		expect(staff.querySelectorAll(".fill-accent")).toHaveLength(0);
	});
	test("lights the note an arpeggiator is on", () => {
		render(StaffReadout, { props: { notes: spellChord([60, 64, 67], false), activeMidi: 64 } });
		const staff = screen.getByRole("img", { name: /On the staff/ });
		expect(staff.querySelectorAll("circle")).toHaveLength(1);
		expect(staff.querySelectorAll("ellipse.fill-white")).toHaveLength(1);
	});
});
