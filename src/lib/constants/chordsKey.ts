/**
 * The twelve pitch classes from C as the app's own detectors name them in a
 * key ("E♭ major", "F♯ minor"): the stems' detector (audio/analysis.ts) and
 * the chords' (utils/keyFromChords.ts). `barmarkKey` spells either for a
 * song's settings.
 */
export const DETECTOR_NOTE_NAMES = [
	"C",
	"C♯",
	"D",
	"E♭",
	"E",
	"F",
	"F♯",
	"G",
	"A♭",
	"A",
	"B♭",
	"B",
] as const;

/**
 * The margin from which the chords' rule is taken at its word
 * (`keyFromChords`: its lead over the next key, as a share of the chord
 * time). Under it the model is asked (docs/audio-engine.md, "The key from
 * the chords").
 */
export const CHORDS_KEY_SURE = 0.1;

/** A song has at most this many keys in an answer; more is a model listing chords, not keys. */
export const CHORDS_KEY_MAX = 8;

/** The system prompt of the key-from-chords request (`keyFromChordsWithAi`); the user message is `keyFromChordsMessage`. */
export const KEY_FROM_CHORDS_SYSTEM = `You are a careful music theorist. A chord recognizer listened to a recording of a song and wrote down the chords it heard. Each line of the list is: the time the chord starts in seconds, the chord, and how many seconds it is held. "N.C." is no chord and "?" is a chord it could not name. The recognizer makes mistakes: a chord that appears only briefly may be wrong.

Name the key the song is in. Judge by the chords as a whole: which chord feels like home, which chords belong to the key's scale, how the progressions resolve. Most songs stay in one key. Report a second key only when the song clearly modulates and stays in the new key for a long stretch; a borrowed chord, or a section that leans on another chord of the same key, is not a change of key.

Reply with JSON only, exactly: {"keys":[{"start":0,"key":"E major"}]} with one entry per key in order, "start" the time in seconds where that key begins (0 for the first), and "key" a note name (A to G, with # or b where needed) followed by "major" or "minor".`;
