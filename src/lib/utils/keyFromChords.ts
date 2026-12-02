import { keyFromLabels, type Key } from "barmark";
import { DETECTOR_NOTE_NAMES } from "#lib/constants/chordsKey.js";
import type { ChordminiRuns } from "./chordminiRuns";

/** What the chords say the key is (docs/audio-engine.md, "The key from the chords"). */
export interface ChordsKeyRead {
	/** The keys through the song, a change each (one for a song that stays put), named as the stems' detector names a key ("E major", "A♭ minor"); none when the model heard no chords. */
	keys: { start: number; value: string }[];
	/**
	 * How far the least certain of those keys stands clear of the next key on
	 * the same chords, as a share of the chord time: 0 is a tie (a key and
	 * its relative on I, IV, V and vi held alike), 0.2 a clear read.
	 */
	margin: number;
}

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** barmark's key ("Db" major, "G#" minor: the fewest accidentals) as the app's detectors name it ("C♯ major", "A♭ minor"), by pitch class, so a stored read and a new one are spelled alike. */
function keyName(key: Key): string {
	let tonic = LETTERS[key.tonic[0]!] ?? 0;
	for (const accidental of key.tonic.slice(1)) tonic += accidental === "#" ? 1 : -1;
	return `${DETECTOR_NOTE_NAMES[((tonic % 12) + 12) % 12]} ${key.mode}`;
}

/**
 * The key from the chord model's runs, by barmark's rule (`keyFromLabels`,
 * since barmark 0.29: the port of the rule this file held until
 * 2026-12-02, proven to give the same keys and margins, issue #26). Each
 * ten-second window scores the 24 keys by the chord time that fits them
 * (a triad in the key's scale counts 1, a minor key takes its major V, and
 * the tonic triad half as much again), and the best path through the
 * windows, with a cost for every change, gives the few keys the song
 * really moves through (as `detectKeys` does for the stems' chroma).
 * Chords decide what pitch-class counts cannot: a voice that holds the
 * fifth makes the fifth the loudest note, but A major is still not a chord
 * of B major (FINDINGS.md, "A part that sits on the fifth reads as the
 * fifth's key"). Sevenths and sixths count by their triad; N, X and a
 * label barmark cannot read count for nothing. One difference from the
 * old copy, which the chord model's vocabulary never meets: a chord with
 * no third (`C:5`) is its root and fifth, where it was read as major.
 */
export function keyFromChords(read: ChordminiRuns): ChordsKeyRead {
	const { keys, margin } = keyFromLabels(read.runs, {
		step: read.frameSec,
		duration: read.frames * read.frameSec,
	});
	return { keys: keys.map(({ start, key }) => ({ start, value: keyName(key) })), margin };
}
