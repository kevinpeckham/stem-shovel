import type { ChordsKeyRead } from "./keyFromChords";

/** What read a key the app set by itself: the stems' pitch content at upload, the chord model's runs by rule, or those runs read by the model. */
export type KeyReadSource = "stems" | "chords" | "chords-ai";

/**
 * The key rows the app itself last set on a song (`song.key_set`), as they
 * were saved. While the song's key rows still equal these, nobody has
 * typed a key, and a better read may take their place; once they differ
 * the key is the member's and stays (docs/audio-engine.md, "The key from
 * the chords").
 */
export interface KeySetByApp {
	source: KeyReadSource;
	keys: { start: number; value: string }[];
}

/** The key as the chord model's runs give it (`song.key_chords`), with how it was arrived at. */
export interface ChordsKey {
	/** The mix the chords were read from (`song.chords_key`): a newer mix makes this stale. */
	mix: string;
	/** The rule's read (`keyFromChords`). */
	rule: ChordsKeyRead;
	/** The model's answer where the rule was unsure and the model was asked; null where it was not. */
	ai: { model: string; keys: ChordsKeyRead["keys"] | null; error: string | null } | null;
	/** The keys to use, named as the detectors name them ("E major"): the model's where it answered, else the rule's. */
	keys: ChordsKeyRead["keys"];
	source: "chords" | "chords-ai";
	/** The rule stood clear, or the model answered: sure enough to take the place of a key nobody typed. */
	sure: boolean;
}
