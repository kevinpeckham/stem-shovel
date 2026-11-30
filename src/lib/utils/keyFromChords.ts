import { DETECTOR_NOTE_NAMES } from "#lib/constants/chordsKey.js";
import type { ChordminiRuns } from "./chordminiRuns";
import { keyWindows } from "./keyWindows";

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
const TRIADS = {
	maj: [0, 4, 7],
	min: [0, 3, 7],
	dim: [0, 3, 6],
	aug: [0, 4, 8],
	// A suspended chord has no third to place it: its root and fifth.
	sus: [0, 7],
} as const;
type Triad = keyof typeof TRIADS;
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];
/** What the tonic triad's time counts for, on top of lying in the scale. */
const TONIC_BONUS = 0.5;
/** What a change of key costs, in windows' worth of chords that fit only the new key: a change must be clear and last. */
const CHANGE_COST = 1;

/** A model label's triad ("A:min7" is A minor, "D:7" is D major); null for N, X and what is not a chord. */
function triadOf(label: string): { root: number; kind: Triad } | null {
	const m = /^([A-G])([#b]*)(?::([a-z]+))?/.exec(label);
	if (!m) return null;
	let root = LETTERS[m[1]!]!;
	for (const accidental of m[2]!) root += accidental === "#" ? 1 : -1;
	const quality = m[3] ?? "maj";
	const kind: Triad = quality.startsWith("min")
		? "min"
		: quality.startsWith("dim") || quality.startsWith("hdim")
			? "dim"
			: quality.startsWith("aug")
				? "aug"
				: quality.startsWith("sus")
					? "sus"
					: "maj";
	return { root: ((root % 12) + 12) % 12, kind };
}

/**
 * A chord's worth to each of the 24 keys (C major, C minor, C♯ major …): 1
 * when its triad lies in the key's scale (a minor key takes its major V
 * too), and the tonic triad half as much again.
 */
function worthOf(root: number, kind: Triad): number[] {
	const tones = TRIADS[kind].map((interval) => (root + interval) % 12);
	const out: number[] = [];
	for (let tonic = 0; tonic < 12; tonic++) {
		for (const minor of [false, true]) {
			const scale = (minor ? MINOR_SCALE : MAJOR_SCALE).map((step) => (step + tonic) % 12);
			const fits =
				tones.every((tone) => scale.includes(tone)) ||
				(minor && kind === "maj" && root === (tonic + 7) % 12);
			const isTonic = root === tonic && kind === (minor ? "min" : "maj");
			out.push((fits ? 1 : 0) + (isTonic ? TONIC_BONUS : 0));
		}
	}
	return out;
}

const keyName = (index: number) =>
	`${DETECTOR_NOTE_NAMES[index >> 1]} ${index % 2 === 0 ? "major" : "minor"}`;

/**
 * The key from the chord model's runs: each ten-second window scores the 24
 * keys by the chord time that fits them, and the best path through the
 * windows, with a cost for every change, gives the few keys the song really
 * moves through (as `detectKeys` does for the stems' chroma). Chords decide
 * what pitch-class counts cannot: a voice that holds the fifth makes the
 * fifth the loudest note, but A major is still not a chord of B major
 * (FINDINGS.md, "A part that sits on the fifth reads as the fifth's key").
 * Sevenths and sixths count by their triad.
 */
export function keyFromChords(read: ChordminiRuns): ChordsKeyRead {
	const duration = read.frames * read.frameSec;
	const starts = keyWindows(duration);
	const rows = starts.map(() => Array.from({ length: 24 }, () => 0));
	const chordSeconds = starts.map(() => 0);
	for (const run of read.runs) {
		const triad = triadOf(run.label);
		if (!triad) continue;
		const worth = worthOf(triad.root, triad.kind);
		const from = run.start * read.frameSec;
		const to = run.end * read.frameSec;
		for (let w = 0; w < starts.length; w++) {
			const seconds = Math.min(to, starts[w + 1] ?? duration) - Math.max(from, starts[w]!);
			if (seconds <= 0) continue;
			chordSeconds[w]! += seconds;
			for (let k = 0; k < 24; k++) rows[w]![k]! += worth[k]! * seconds;
		}
	}
	const total = chordSeconds.reduce((a, b) => a + b, 0);
	if (total <= 0) return { keys: [], margin: 0 };
	// A window's row as a share of a full window, so a window that is mostly silence says little.
	const length = starts.length > 1 ? starts[1]! - starts[0]! : Math.max(duration, 1);
	const path = bestPath(
		rows.map((row) => row.map((seconds) => seconds / length)),
		CHANGE_COST,
	);
	const keys: ChordsKeyRead["keys"] = [];
	let margin = Infinity;
	for (let w = 0; w < path.length;) {
		let end = w + 1;
		while (end < path.length && path[end] === path[w]) end++;
		keys.push({ start: starts[w]!, value: keyName(path[w]!) });
		margin = Math.min(margin, marginOf(rows, chordSeconds, w, end, path[w]!));
		w = end;
	}
	return { keys, margin: Math.max(0, margin) };
}

/** The best-scoring key per window when every change of key costs `cost` (Viterbi over the 24 keys). */
function bestPath(rows: number[][], cost: number): number[] {
	let best = Array.from({ length: 24 }, () => 0);
	const from: number[][] = [];
	rows.forEach((row, t) => {
		let top = 0;
		for (let k = 0; k < 24; k++) if (best[k]! > best[top]!) top = k;
		const next: number[] = [];
		const back: number[] = [];
		for (let k = 0; k < 24; k++) {
			const stays = t === 0 || best[k]! >= best[top]! - cost;
			next.push((t === 0 ? 0 : stays ? best[k]! : best[top]! - cost) + row[k]!);
			back.push(stays ? k : top);
		}
		from.push(back);
		best = next;
	});
	let key = 0;
	for (let k = 0; k < 24; k++) if (best[k]! > best[key]!) key = k;
	const path = rows.map(() => 0);
	for (let t = rows.length - 1; t >= 0; t--) {
		path[t] = key;
		key = from[t]![key]!;
	}
	return path;
}

/** Over windows `from` to `to`: how far `key` leads the best other key, as a share of the chord time there. */
function marginOf(
	rows: number[][],
	chordSeconds: number[],
	from: number,
	to: number,
	key: number,
): number {
	const sums = Array.from({ length: 24 }, () => 0);
	let seconds = 0;
	for (let w = from; w < to; w++) {
		seconds += chordSeconds[w]!;
		for (let k = 0; k < 24; k++) sums[k]! += rows[w]![k]!;
	}
	if (seconds <= 0) return 0;
	let other = -Infinity;
	for (let k = 0; k < 24; k++) if (k !== key && sums[k]! > other) other = sums[k]!;
	return (sums[key]! - other) / seconds;
}
