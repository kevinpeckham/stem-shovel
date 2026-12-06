import { readdirSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { SAMPLE_RATE, sampledNote } from "../../../tests/helpers/sampledNote";
import { detectPitch, frequencyOfMidi } from "./pitch";
import { SAMPLED, sampleName, type SampledInstrumentId } from "./sampledInstruments";

const KITS = Object.keys(SAMPLED) as SampledInstrumentId[];

/** The share of a sample's readings, while it is loud enough to hear, that are more than a semitone from its name. */
function shareOffName(kit: SampledInstrumentId, midi: number): number {
	const samples = sampledNote(kit, sampleName(midi));
	const named = frequencyOfMidi(midi);
	let read = 0;
	let off = 0;
	// The tuner's window, five readings a second over the first three seconds, while the note is above a fiftieth of full scale.
	for (let at = 0; at + 4096 <= samples.length && at < SAMPLE_RATE * 3; at += SAMPLE_RATE / 5) {
		const frame = samples.subarray(at, at + 4096);
		let peak = 0;
		for (const v of frame) peak = Math.max(peak, Math.abs(v));
		if (peak < 0.02) continue;
		const pitch = detectPitch(frame, SAMPLE_RATE, { minHz: named / 2.5, maxHz: named * 4 });
		if (!pitch) continue;
		read++;
		if (Math.abs(12 * Math.log2(pitch.frequency / named)) > 1) off++;
	}
	return read === 0 ? 1 : off / read;
}

describe("the sampled instruments' files", () => {
	it.each(KITS)("%s: every listed note has its file, and no file goes unlisted", (kit) => {
		const files = readdirSync(`static/kits/${kit}`)
			.filter((f) => f.endsWith(".mp3"))
			.map((f) => f.replace(".mp3", ""))
			.sort();
		expect(files).toEqual(SAMPLED[kit].notes.map(sampleName).sort());
	});

	// A recording whose fundamental dies leaves its octave ringing, and then every
	// test that plays it reads the wrong note (the classical guitar's G♯3 did,
	// FINDINGS.md 2026-12-05): such a note is left out and a neighbor covers it.
	// Decoding a kit takes seconds beside the rest of the suite: the default five would not do.
	it.each(KITS)(
		"%s: every sample sounds the note it is named for while it rings",
		{ timeout: 60_000 },
		(kit) => {
			const wrong = SAMPLED[kit].notes
				.map((midi) => ({ note: sampleName(midi), off: shareOffName(kit, midi) }))
				.filter((n) => n.off > 0.1);
			expect(wrong).toEqual([]);
		},
	);
});
