import { harteToBarmark } from "barmark";
import type { ChordminiRuns } from "./chordminiRuns";

/**
 * The key-from-chords request's user message (the system prompt is
 * `KEY_FROM_CHORDS_SYSTEM`): the recording's length, then a line a chord
 * with when it starts, its symbol as barmark spells the model's label
 * ("N.C." for no chord, "?" for one it could not name) and how long it is
 * held, in seconds to a tenth. Neighboring runs of one chord are one line.
 */
export function keyFromChordsMessage(read: ChordminiRuns): string {
	const lines: { start: number; end: number; chord: string }[] = [];
	for (const run of read.runs) {
		const chord = harteToBarmark(run.label) ?? "?";
		const last = lines.at(-1);
		if (last && last.chord === chord && last.end === run.start) last.end = run.end;
		else lines.push({ start: run.start, end: run.end, chord });
	}
	const seconds = (frames: number) => (frames * read.frameSec).toFixed(1);
	return [
		`The recording is ${seconds(read.frames)} seconds long.`,
		...lines.map((l) => `${seconds(l.start)} ${l.chord} ${seconds(l.end - l.start)}`),
		"Name the key or keys.",
	].join("\n");
}
