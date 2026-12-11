import { parseChord } from "barmark";
import { intervalSemitones } from "#lib/utils/intervalSemitones.js";
import { tonicPitchClass } from "#lib/utils/tonicPitchClass.js";

/**
 * The keys that play a chord on a piano, by the name the app shows it
 * under ("C♯m7", "B°", "C/E"), as semitones up from a C with the lowest
 * key in the first octave: root position with each tone where the name
 * puts it (a ninth a ninth up), as the piano's chord finder lays a chord
 * out (`findChord`). A turned chord (its bass one of its own tones) has
 * that tone at the bottom and the others close above it; any other bass
 * goes under the chord. Null for text that is not one chord's name. The
 * Palette's readout lights them on a small keyboard (docs/chord-player.md,
 * "The readout as a piano chord").
 */
export function pianoShape(name: string): number[] | null {
	const parsed = parseChord(name.trim().replace(/♯/g, "#").replace(/♭/g, "b"));
	const root = parsed.ok && parsed.value.root ? tonicPitchClass(parsed.value.root) : null;
	if (!parsed.ok || root === null) return null;
	const stack = parsed.value.intervals.map((interval) => root + intervalSemitones(interval));
	const bass = tonicPitchClass(parsed.value.bass) ?? root;
	let keys = stack;
	if (bass !== root) {
		if (stack.some((key) => key % 12 === bass))
			keys = [bass, ...stack.map((key) => bass + ((((key - bass) % 12) + 12) % 12))];
		else {
			const under = root - ((root - bass + 12) % 12);
			keys = [under, ...stack].map((key) => (under < 0 ? key + 12 : key));
		}
	}
	return [...new Set(keys)].sort((a, b) => a - b);
}
