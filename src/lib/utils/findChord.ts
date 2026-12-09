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
 */
export function findChord(
	text: string,
	from: number,
	range: { low: number; high: number },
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
	const tones = intervals.map((i) => root + intervalSemitones(i));
	// The bass of a slash chord: the nearest one under the root.
	const under = (rootClass - (tonicPitchClass(bass) ?? rootClass) + 12) % 12;
	const midis = onBoard(under ? [root - under, ...tones] : tones, range);
	return {
		found: { name: displayChord(canonical), symbol: canonical, pitches, midis },
		hint: null,
	};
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
