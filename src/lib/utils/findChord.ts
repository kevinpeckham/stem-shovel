import { parseChord } from "barmark";
import { displayChord } from "#lib/utils/displayChord.js";
import { intervalSemitones } from "#lib/utils/intervalSemitones.js";
import { tonicPitchClass } from "#lib/utils/tonicPitchClass.js";

/** A chord the piano's finder has read: its name as the app shows it, and where to play it. */
export interface FoundChord {
	/** "Cm7", "D/F♯", "C♯m7(♭5)". */
	name: string;
	/** barmark's own spelling ("C#m7(b5)"). */
	symbol: string;
	/** The chord's notes as barmark spells them ("C", "Eb", "G", "Bb"), for the staff. */
	pitches: string[];
	/** The keys, low to high. */
	midis: number[];
	/** Which chord tone is in the bass: 0 for root position, 1 for the next tone of the name (the third), and so on. */
	inversion: number;
	/** How many positions the chord has, root position among them: one for each of its tones. */
	positions: number;
}

/** What the finder makes of the text: a chord, or nothing with a word on why (none for an empty field). */
export interface ChordFind {
	found: FoundChord | null;
	hint: string | null;
}

/**
 * The piano's chord finder (docs/piano.md, "Chord finder"): a chord's name
 * as a player types it, read by barmark's chord parser, as the keys that
 * play it. Root position from the first root at or above `from` (the
 * board's home C), each tone where the name puts it (a ninth a ninth up),
 * and a slash chord's bass under the chord. Kept on the board (`range`,
 * its lowest and highest key) by whole octaves where it can be: up when
 * the bass would fall off the bottom, down when the top runs off and there
 * is room below. Lower case and ♯ ♭ are read as typed (eb, c♯m7); text
 * that is no chord answers with barmark's reason.
 *
 * `inversion` steps through the chord's positions (docs/piano.md, "Chord
 * finder: inversions"): 1 puts the name's next tone in the bass (the
 * third), 2 the one after, in the order the name lists them, the rest
 * close above it, and the name gains that bass (Cm7/E♭). It goes round:
 * past the last position is root position again, and −1 is the last. A
 * typed bass stays under the chord, which inverts above it under the name
 * as typed.
 */
export function findChord(
	text: string,
	from: number,
	range: { low: number; high: number },
	inversion = 0,
): ChordFind {
	const typed = text.trim().replace(/♯/g, "#").replace(/♭/g, "b");
	if (!typed) return { found: null, hint: null };
	const source = /^[a-g]/.test(typed) ? typed[0]!.toUpperCase() + typed.slice(1) : typed;
	const parsed = parseChord(source);
	const rootClass = parsed.ok && parsed.value.root ? tonicPitchClass(parsed.value.root) : null;
	if (!parsed.ok || rootClass === null)
		return { found: null, hint: reasonOf(source, parsed.ok ? "" : parsed.error.message) };
	const { canonical, intervals, pitches, bass } = parsed.value;
	const root = from + ((rootClass - (from % 12) + 12) % 12);
	const semitones = intervals.map(intervalSemitones);
	const basses = bassTones(semitones);
	const at = ((inversion % basses.length) + basses.length) % basses.length;
	const tones = inverted(
		semitones.map((s) => root + s),
		root + (semitones[basses[at]!]! % 12),
		at,
	);
	// The bass of a slash chord: the nearest one under the root.
	const under = (rootClass - (tonicPitchClass(bass) ?? rootClass) + 12) % 12;
	const midis = onBoard(under ? [root - under, ...tones] : tones, range);
	// An inversion of a chord with no bass of its own is named by the tone it puts there.
	const symbol = at && !under ? `${canonical}/${pitches[basses[at]!]}` : canonical;
	return {
		found: {
			name: displayChord(symbol),
			symbol,
			pitches,
			midis,
			inversion: at,
			positions: basses.length,
		},
		hint: null,
	};
}

/** The tones that can be the bass, as indexes into the name's own list, each pitch class once: the root, then the third, the fifth and so on. */
function bassTones(semitones: number[]): number[] {
	const classes = semitones.map((s) => s % 12);
	return classes.flatMap((c, i) => (classes.indexOf(c) === i ? [i] : []));
}

/** The chord over `bass`: root position as the name lays it out, an inversion with every other tone in the octave above its bass. */
function inverted(tones: number[], bass: number, inversion: number): number[] {
	if (inversion === 0) return tones;
	return [bass, ...tones.map((t) => bass + ((((t - bass) % 12) + 12) % 12))];
}

/** barmark's reason as a sentence of its own: "CM7: "M" is one shifted letter from "m"; write maj" without the name it starts with. */
function reasonOf(source: string, said: string): string {
	const reason = said.startsWith(`${source}: `) ? said.slice(source.length + 2) : said;
	return reason ? reason[0]!.toUpperCase() + reason.slice(1) : "Not a chord";
}

/** The notes low to high, each once, moved by whole octaves onto the board: up while the lowest is under it, then down while the highest is over it and there is room below. */
function onBoard(notes: number[], range: { low: number; high: number }): number[] {
	let midis = [...new Set(notes)].sort((a, b) => a - b);
	while (midis[0]! < range.low) midis = midis.map((n) => n + 12);
	while (midis.at(-1)! > range.high && midis[0]! - 12 >= range.low)
		midis = midis.map((n) => n - 12);
	return midis;
}
