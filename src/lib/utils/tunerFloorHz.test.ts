import { describe, expect, test } from "vite-plus/test";
import { TUNINGS } from "#lib/constants/tunings.js";
import { frequencyOfMidi } from "#lib/audio/pitch.js";
import { TUNER_FLOOR_HZ, tunerFloorHz } from "./tunerFloorHz";

const notesOf = (id: string) => TUNINGS.find((t) => t.id === id)?.notes ?? [];

describe("tunerFloorHz", () => {
	test("is the usual floor for a tuning whose lowest string is well above it: a guitar, a ukulele", () => {
		expect(tunerFloorHz(notesOf("standard"), 440)).toBe(TUNER_FLOOR_HZ);
		expect(tunerFloorHz(notesOf("ukulele"), 440)).toBe(TUNER_FLOOR_HZ);
	});

	test("goes a little under it for a four-string bass, whose low E (41.2 Hz) sits just above", () => {
		const floor = tunerFloorHz(notesOf("bass"), 440);
		expect(floor).toBeLessThan(TUNER_FLOOR_HZ);
		expect(floor).toBeGreaterThanOrEqual(36);
	});

	test("goes under a five-string bass's low B, with room for a string that is flat", () => {
		const floor = tunerFloorHz(notesOf("bass-5"), 440);
		expect(floor).toBeLessThan(frequencyOfMidi(23, 440) * 0.95);
		expect(floor).toBeGreaterThanOrEqual(27);
	});

	test("follows the reference pitch down", () => {
		expect(tunerFloorHz(notesOf("bass-5"), 415)).toBeLessThan(tunerFloorHz(notesOf("bass-5"), 440));
	});

	test("every tuning offered has its lowest string a tenth of its pitch clear of the floor", () => {
		for (const tuning of TUNINGS) {
			const lowest = frequencyOfMidi(Math.min(...tuning.notes), 440);
			expect(tunerFloorHz(tuning.notes, 440), tuning.id).toBeLessThanOrEqual(lowest * 0.9);
		}
	});

	test("a tuning with no strings gets the usual floor", () => {
		expect(tunerFloorHz([], 440)).toBe(TUNER_FLOOR_HZ);
	});
});
