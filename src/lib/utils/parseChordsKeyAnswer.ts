import { CHORDS_KEY_MAX, DETECTOR_NOTE_NAMES } from "#lib/constants/chordsKey.js";

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/**
 * The key-from-chords answer (`KEY_FROM_CHORDS_SYSTEM`): the first `{…}` in
 * the text, whose `keys` are a start in seconds and a major or minor key
 * each. They come back in order, the first at 0, a key repeated in a row as
 * one change, each named as the app's detectors name a key ("A♭ minor" for
 * "g# minor"). Anything else is null keys and the reason: a mode the song's
 * settings would not hold as the detector's, a start past the recording's
 * end, more keys than a song has.
 */
export function parseChordsKeyAnswer(
	text: string,
	durationSeconds: number,
): { keys: { start: number; value: string }[] | null; error: string | null } {
	const refuse = (error: string) => ({ keys: null, error });
	const entries = keysIn(text);
	if (typeof entries === "string") return refuse(entries);
	const keys: { start: number; value: string }[] = [];
	for (const entry of entries) {
		const key = keyOf(entry, durationSeconds);
		if (typeof key === "string") return refuse(key);
		keys.push(key);
	}
	keys.sort((a, b) => a.start - b.start);
	keys[0]!.start = 0;
	return { keys: keys.filter((k, i) => i === 0 || k.value !== keys[i - 1]!.value), error: null };
}

type Entry = { start?: unknown; key?: unknown } | null;

/** The answer's `keys` array, or why there is none. */
function keysIn(text: string): Entry[] | string {
	const json = text.match(/\{[\s\S]*\}/)?.[0];
	if (!json) return "no JSON in the answer";
	let value: unknown;
	try {
		value = JSON.parse(json);
	} catch {
		return "JSON parse failed";
	}
	const entries = (value as { keys?: unknown } | null)?.keys;
	if (!Array.isArray(entries) || entries.length === 0) return "no keys in the answer";
	if (entries.length > CHORDS_KEY_MAX) return `more than ${CHORDS_KEY_MAX} keys`;
	return entries as Entry[];
}

/** One entry as a key and where it begins, or why it is refused. */
function keyOf(entry: Entry, durationSeconds: number): { start: number; value: string } | string {
	const start = entry?.start;
	if (typeof start !== "number" || !Number.isFinite(start) || start < 0)
		return "a key without a start time";
	if (start >= durationSeconds) return "a key starts after the recording ends";
	const named = typeof entry?.key === "string" ? entry.key.trim() : "";
	const m = /^([A-G])([#b♯♭]?)\s+(major|minor)$/i.exec(named);
	if (!m) return `not a major or minor key: ${JSON.stringify(entry?.key ?? null)}`;
	const accidental = m[2] === "#" || m[2] === "♯" ? 1 : m[2] ? -1 : 0;
	const tonic = (LETTERS[m[1]!.toUpperCase()]! + accidental + 12) % 12;
	return { start, value: `${DETECTOR_NOTE_NAMES[tonic]} ${m[3]!.toLowerCase()}` };
}
