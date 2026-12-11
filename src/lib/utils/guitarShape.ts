import { shapeFor, type Shape } from "@barmark/fretboard";
import { parseChord } from "barmark";

/**
 * The guitar fingering for a chord by the name the app shows it under
 * ("C♯m7", "B°", "C/E"): barmark reads the name and `@barmark/fretboard`
 * gives its first-choice shape, from its table of common shapes or, for a
 * chord not in it, its finder. Null for text that is not one chord's name
 * and for a chord no hand can hold. The Palette's readout draws it
 * (docs/chord-player.md, "The readout as a guitar chord"); the module is
 * fetched only when that readout is chosen, since it brings the table.
 */
export function guitarShape(name: string): Shape | null {
	const parsed = parseChord(name.trim().replace(/♯/g, "#").replace(/♭/g, "b"));
	if (!parsed.ok || parsed.value.root === null) return null;
	const found = shapeFor(parsed.value);
	return found.ok ? found.shape : null;
}
