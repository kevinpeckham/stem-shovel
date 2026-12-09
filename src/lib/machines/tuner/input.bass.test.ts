// @vitest-environment jsdom
import { noteFromFrequency, noteLabel } from "#lib/audio/pitch.js";
import { TUNINGS } from "#lib/constants/tunings.js";
import { sampleName } from "#lib/audio/sampledInstruments.js";
import { tunerFloorHz } from "#lib/utils/tunerFloorHz.js";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { fakeAudioInput } from "../../../../tests/helpers/fakeAudioInput";
import { SAMPLE_RATE, playedAt, sampledNote } from "../../../../tests/helpers/sampledNote";
import { makeInputs, makeReadBuffer, readInput } from "./input";

/**
 * The tuner's input against a real bass: the chord player's sampled
 * electric bass (FreePats' twelve recorded notes, E1 to D♯2, in
 * static/kits/bass), each note from its pluck until it has rung three
 * seconds, read through the tuner's own window twenty times a second
 * (the tuner reads sixty; a third of them keeps the suite quick).
 * A five-string's low B (30.87 Hz) is the B1 sample at half speed, which
 * is how the chord player itself sounds it, and the G string is G1 at
 * double speed. Nobody here owns a five-string bass (Kevin, 2026-12-05).
 */
const FRAME = SAMPLE_RATE / 20;
const RUNG = 3 * SAMPLE_RATE;
/** The lowest recorded note and the first above the recorded octave. */
const LOWEST_SAMPLE = 28;
const TOP_SAMPLE = 39;

/** A string of a bass as the sampler sounds it: its pitch class's sample, shifted by octaves. */
function bassString(midi: number): Float32Array {
	let sample = midi;
	while (sample < LOWEST_SAMPLE) sample += 12;
	while (sample > TOP_SAMPLE) sample -= 12;
	return playedAt(sampledNote("bass", sampleName(sample)), 2 ** ((midi - sample) / 12));
}

let fake: ReturnType<typeof fakeAudioInput>;

beforeEach(() => {
	fake = fakeAudioInput();
});
afterEach(() => {
	fake.restore();
});

/** Every reading of `recording` that names another note than `midi`, and how many loud frames gave none. */
async function readingsOf(recording: Float32Array, midi: number, floorHz: number) {
	const handle = await Effect.runPromise(makeInputs({ source: () => fake.tap() }).acquire(null));
	const buffer = makeReadBuffer();
	fake.playRecording(recording);
	const wrong: string[] = [];
	let loud = 0;
	let unread = 0;
	for (let at = 0; at + buffer.length <= recording.length && at < RUNG; at += FRAME) {
		fake.seek(at);
		const { level, frequency } = readInput(handle, buffer, floorHz);
		if (level <= 0.01) continue;
		loud++;
		if (frequency === null) unread++;
		else if (noteFromFrequency(frequency).midi !== midi)
			wrong.push(
				`${noteLabel(midi)} at ${(at / SAMPLE_RATE).toFixed(2)} s read ${frequency.toFixed(1)} Hz (${noteLabel(noteFromFrequency(frequency).midi)})`,
			);
	}
	return { wrong, loud, unread };
}

// Twenty seconds a test: each reads seconds of real audio through the detector (2 to 4 s alone), and one ran past the
// default five in a full run on a busy machine (2026-12-09). A wrong reading still fails at once.
describe("the tuner's input, hearing a real bass", { timeout: 20_000 }, () => {
	for (const id of ["bass-5", "bass"] as const) {
		const tuning = TUNINGS.find((t) => t.id === id)!;
		test(`${tuning.label}: every open string reads as itself from the pluck through three seconds of ringing`, async () => {
			const floorHz = tunerFloorHz(tuning.notes, 440);
			const wrong: string[] = [];
			for (const midi of tuning.notes) {
				const heard = await readingsOf(bassString(midi), midi, floorHz);
				wrong.push(...heard.wrong);
				// The string is heard nearly all the time it sounds: a frame or two in a hundred may read as nothing.
				expect(heard.loud, noteLabel(midi)).toBeGreaterThan(20);
				expect(heard.unread / heard.loud, noteLabel(midi)).toBeLessThan(0.02);
			}
			expect(wrong).toEqual([]);
		});
	}

	test("a five-string's low B reads within ten cents of where the recording sits", async () => {
		const handle = await Effect.runPromise(makeInputs({ source: () => fake.tap() }).acquire(null));
		const buffer = makeReadBuffer();
		const tuning = TUNINGS.find((t) => t.id === "bass-5")!;
		const lowB = bassString(23);
		const natural = bassString(35); // the recorded B1 itself, an octave above
		fake.playRecording(lowB);
		fake.seek(SAMPLE_RATE / 2);
		const low = readInput(handle, buffer, tunerFloorHz(tuning.notes, 440)).frequency;
		fake.playRecording(natural);
		fake.seek(SAMPLE_RATE / 4);
		const high = readInput(handle, buffer, tunerFloorHz(tuning.notes, 440)).frequency;
		expect(low).not.toBeNull();
		expect(high).not.toBeNull();
		expect(low!).toBeGreaterThan(29.5);
		expect(low!).toBeLessThan(32.5);
		expect(Math.abs(1200 * Math.log2((low! * 2) / high!))).toBeLessThan(10);
	});

	test("no recorded note, E1 to D♯2, reads as one of its harmonics while it rings", async () => {
		const tuning = TUNINGS.find((t) => t.id === "bass")!;
		const harmonics: string[] = [];
		for (let midi = LOWEST_SAMPLE; midi <= TOP_SAMPLE; midi++) {
			const handle = await Effect.runPromise(
				makeInputs({ source: () => fake.tap() }).acquire(null),
			);
			const buffer = makeReadBuffer();
			const recording = bassString(midi);
			fake.playRecording(recording);
			for (let at = 0; at + buffer.length <= recording.length && at < RUNG; at += 2 * FRAME) {
				fake.seek(at);
				const { frequency } = readInput(handle, buffer, tunerFloorHz(tuning.notes, 440));
				// More than three semitones off is no drift of the string: it is a harmonic, or half the pitch.
				if (frequency !== null && Math.abs(noteFromFrequency(frequency).midi - midi) > 3)
					harmonics.push(
						`${noteLabel(midi)} at ${(at / SAMPLE_RATE).toFixed(2)} s read ${frequency.toFixed(1)} Hz`,
					);
			}
		}
		expect(harmonics).toEqual([]);
	});
});
