import { render, screen } from "@testing-library/svelte";
import { shapeOf } from "@barmark/fretboard";
import { describe, expect, test } from "vite-plus/test";
import { CIRCLE_OF_FIFTHS } from "#lib/constants/circleOfFifths.js";
import CircleOfFifths from "./CircleOfFifths.svelte";

/** C major sounding, as the chord player spells it for the readout. */
const note = (midi: number, letter: string, step: number) => ({
	midi,
	name: letter,
	letter,
	accidental: "" as const,
	octave: 4,
	step,
});
const cMajor = [note(60, "C", -2), note(64, "E", 0), note(67, "G", 2)];
const base = {
	positions: CIRCLE_OF_FIFTHS,
	notes: [],
	mode: "chords" as const,
	showSignatures: false,
	pressed: new Set(["C"]),
	centre: "C",
	readoutNotes: cMajor,
	onpress: () => {},
	onrelease: () => {},
};

describe("CircleOfFifths: the readout in the middle", () => {
	test("as a guitar chord: the chord's fingering as a diagram, in place of the staff and the names", () => {
		const { container } = render(CircleOfFifths, {
			props: { ...base, noteReadout: "guitar", readoutShape: shapeOf("x32010") },
		});
		const diagram = screen.getByRole("img", { name: "C as a guitar chord: x32010" });
		expect(diagram.querySelectorAll("[data-dot]")).toHaveLength(3);
		expect(diagram.querySelectorAll("[data-open]")).toHaveLength(2);
		expect(diagram.querySelectorAll("[data-muted]")).toHaveLength(1);
		expect(diagram.querySelector("[data-barre]")).toBeNull();
		// From the nut: no fret number.
		expect(diagram.querySelector("[data-base-fret]")).toBeNull();
		expect(container.querySelector("[data-readout-staff]")).toBeNull();
		expect(container.querySelector("[data-readout-names]")).toBeNull();
	});
	test("a shape up the neck has its barre and says which fret it starts at", () => {
		render(CircleOfFifths, {
			props: { ...base, centre: "C♯m7", noteReadout: "guitar", readoutShape: shapeOf("x46454") },
		});
		const diagram = screen.getByRole("img", { name: "C♯m7 as a guitar chord: x46454" });
		expect(diagram.querySelector("[data-barre]")).not.toBeNull();
		expect(diagram.querySelector("[data-base-fret]")?.textContent).toBe("4fr");
	});
	test("as a guitar chord with no shape to show (single notes, two chords at once): the notes written out", () => {
		const { container } = render(CircleOfFifths, {
			props: { ...base, noteReadout: "guitar", readoutShape: null },
		});
		expect(container.querySelector("[data-chord-diagram]")).toBeNull();
		expect(container.querySelector("[data-readout-names]")?.textContent).toBe("C E G");
	});
	test("the other readouts draw no diagram, whatever shape comes with the chord", () => {
		const { container } = render(CircleOfFifths, {
			props: { ...base, noteReadout: "both", readoutShape: shapeOf("x32010") },
		});
		expect(container.querySelector("[data-chord-diagram]")).toBeNull();
		expect(container.querySelector("[data-readout-staff]")).not.toBeNull();
		expect(container.querySelector("[data-readout-names]")?.textContent).toBe("C E G");
	});
	test("as a piano chord: a small keyboard with the chord's keys lit, in place of the staff and the names", () => {
		const { container } = render(CircleOfFifths, {
			props: { ...base, noteReadout: "piano", readoutKeys: [0, 4, 7] },
		});
		const keyboard = screen.getByRole("img", { name: "C on a piano keyboard: C E G" });
		expect(keyboard.querySelectorAll("[data-white-key]")).toHaveLength(17);
		expect(keyboard.querySelectorAll("[data-black-key]")).toHaveLength(12);
		expect(keyboard.querySelectorAll("[data-lit]")).toHaveLength(3);
		expect(container.querySelector("[data-readout-staff]")).toBeNull();
		expect(container.querySelector("[data-readout-names]")).toBeNull();
		expect(container.querySelector("[data-chord-diagram]")).toBeNull();
	});
	test("as a piano chord with no keys to show: the notes written out", () => {
		const { container } = render(CircleOfFifths, {
			props: { ...base, noteReadout: "piano", readoutKeys: null },
		});
		expect(container.querySelector("[data-piano-diagram]")).toBeNull();
		expect(container.querySelector("[data-readout-names]")?.textContent).toBe("C E G");
	});
	test("the other readouts draw no keyboard, whatever keys come with the chord", () => {
		const { container } = render(CircleOfFifths, {
			props: { ...base, noteReadout: "staff", readoutKeys: [0, 4, 7] },
		});
		expect(container.querySelector("[data-piano-diagram]")).toBeNull();
		expect(container.querySelector("[data-readout-staff]")).not.toBeNull();
	});
	test("nothing sounding: nothing under the name", () => {
		const { container } = render(CircleOfFifths, {
			props: { ...base, centre: "", readoutNotes: [], noteReadout: "guitar", readoutShape: null },
		});
		expect(container.querySelector("[data-chord-diagram]")).toBeNull();
		expect(container.querySelector("[data-readout-names]")).toBeNull();
	});
});

describe("CircleOfFifths: notes mode", () => {
	const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
	const notes = {
		...base,
		mode: "notes" as const,
		notes: NAMES.map((label, pitch) => ({ pitch, label })),
		pressed: new Set<string>(),
		centre: "",
		readoutNotes: [],
	};
	test("each note is two wedges (Kevin): the outer plays it, the inner plays it an octave lower", () => {
		render(CircleOfFifths, { props: notes });
		const outer = screen.getByRole("button", { name: "D note" });
		const inner = screen.getByRole("button", { name: "D note, an octave lower" });
		expect(outer.dataset.index).toBe("2");
		expect(outer.dataset.quality).toBe("major");
		expect(inner.dataset.index).toBe("2");
		expect(inner.dataset.quality).toBe("minor");
		expect(screen.getAllByRole("button")).toHaveLength(24);
	});
	test("each wedge lights for its own octave", () => {
		render(CircleOfFifths, { props: { ...notes, pressed: new Set(["note:2:low"]) } });
		expect(screen.getByRole("button", { name: "D note" }).getAttribute("aria-pressed")).toBe(
			"false",
		);
		expect(
			screen.getByRole("button", { name: "D note, an octave lower" }).getAttribute("aria-pressed"),
		).toBe("true");
	});
	test("with the keys shown, each wedge carries its own: the number row outside, the row below inside", () => {
		const keyLabels = NAMES.map((_, i) => ({ major: `n${i}`, minor: `l${i}` }));
		const { container } = render(CircleOfFifths, {
			props: { ...notes, showKeys: true, keyLabels },
		});
		expect(container.querySelector('[data-note-key="2"]')?.textContent).toBe("n2");
		expect(container.querySelector('[data-note-key="2:low"]')?.textContent).toBe("l2");
	});
	test("the piano readout is three octaves in notes mode, room for both octaves of notes", () => {
		const { container } = render(CircleOfFifths, {
			props: {
				...notes,
				pressed: new Set(["note:2"]),
				centre: "D4",
				readoutNotes: [note(62, "D", -1)],
				noteReadout: "piano",
				readoutKeys: [26],
			},
		});
		expect(container.querySelectorAll("[data-white-key]")).toHaveLength(21);
		expect(container.querySelectorAll("[data-lit]")).toHaveLength(1);
	});
});
