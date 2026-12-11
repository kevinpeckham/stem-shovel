import type { Shape } from "@barmark/fretboard";

/** A guitar shape as a chord diagram draws it: strings count from the low E (0), rows from the first fret space drawn (1). */
export interface ChordDiagram {
	/** The frets as text, low string first: "x32010", or "x 10 12 12 11 10" once a fret has two digits. */
	fingering: string;
	/** The fret the first row is: 1 draws the nut, anything else is written beside the row. */
	base: number;
	/** Fret spaces drawn: four, or five for a shape that reaches that far. */
	rows: number;
	/** A dot for each fretted string the barre does not hold. */
	dots: { string: number; row: number }[];
	barre: { row: number; from: number; to: number } | null;
	/** The strings played open, and the strings not played. */
	open: number[];
	muted: number[];
}

/**
 * What to draw for a guitar shape (docs/chord-player.md, "The readout as a
 * guitar chord"): the picture's parts, no sizes, so the circle's readout
 * places them at its own scale. A barre is one bar, and the strings it
 * holds at its fret carry no dot of their own. A shape with one string in
 * it is a single note: its dot or ring alone.
 */
export function chordDiagram(shape: Shape): ChordDiagram {
	const { frets, base, barre } = shape;
	const held = (string: number, fret: number) =>
		!!barre && fret === barre.fret && string >= barre.from && string <= barre.to;
	const strings = frets.map((fret, string) => ({ fret, string }));
	// One string played is a single note (`guitarNote`), not a chord: no crosses over the other five.
	const note = strings.filter((s) => s.fret >= 0).length === 1;
	return {
		fingering: frets
			.map((f) => (f < 0 ? "x" : String(f)))
			.join(frets.some((f) => f > 9) ? " " : ""),
		base,
		rows: Math.max(4, Math.max(...frets) - base + 1),
		dots: strings
			.filter((s) => s.fret > 0 && !held(s.string, s.fret))
			.map((s) => ({ string: s.string, row: s.fret - base + 1 })),
		barre: barre ? { row: barre.fret - base + 1, from: barre.from, to: barre.to } : null,
		open: strings.filter((s) => s.fret === 0).map((s) => s.string),
		muted: note ? [] : strings.filter((s) => s.fret < 0).map((s) => s.string),
	};
}
