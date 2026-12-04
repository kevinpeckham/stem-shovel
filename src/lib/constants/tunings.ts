/**
 * Tunings the tuner offers, as MIDI notes (E2 = 40, A4 = 69) in the order
 * the strings lie, lowest-numbered pitch first on most instruments; a
 * re-entrant one (the ukulele's high fourth string, a five-string banjo's
 * high drone) keeps its strings' own order. A mandolin's doubled courses
 * are one target each. The chromatic one lists no strings and suits any
 * instrument or tuning. No tuning names a note twice: the tuner keys its
 * strings by note.
 */
export interface Tuning {
	id: string;
	label: string;
	notes: number[];
}

export const TUNINGS: Tuning[] = [
	{ id: "chromatic", label: "Chromatic: Any Instrument", notes: [] },
	{ id: "standard", label: "Guitar - Standard", notes: [40, 45, 50, 55, 59, 64] },
	{ id: "drop-d", label: "Guitar - Drop D", notes: [38, 45, 50, 55, 59, 64] },
	{
		id: "half-down",
		label: "Guitar - 1/2 Step Down",
		notes: [39, 44, 49, 54, 58, 63],
	},
	{ id: "dadgad", label: "Guitar - DADGAD", notes: [38, 45, 50, 55, 57, 62] },
	{ id: "open-g", label: "Guitar - Open G", notes: [38, 43, 50, 55, 59, 62] },
	{ id: "bass", label: "Bass - Standard", notes: [28, 33, 38, 43] },
	{ id: "bass-5", label: "Bass - 5-string", notes: [23, 28, 33, 38, 43] },
	{ id: "ukulele", label: "Ukulele - Standard", notes: [67, 60, 64, 69] },
	// G3 D4 A4 E5: a violin's tuning too.
	{ id: "mandolin", label: "Mandolin - Standard", notes: [55, 62, 69, 76] },
	// A five-string's open G, string 5 (the short drone) first: g4 D3 G3 B3 D4.
	{ id: "banjo-open-g", label: "Banjo - Open G", notes: [67, 50, 55, 59, 62] },
];

/** The tunings as ComboBox options (the tuner's picker). */
export const TUNINGS_OPTIONS: { value: string; label: string }[] = TUNINGS.map((t) => ({
	value: t.id,
	label: t.label,
}));

export const DEFAULT_TUNING_ID = "standard";

/** Within this many cents of the note the tuner reads in tune (the needle green, the string lit green). */
export const IN_TUNE_CENTS = 5;
