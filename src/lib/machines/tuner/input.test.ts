// @vitest-environment jsdom
import { TUNER_FLOOR_HZ, tunerFloorHz } from "#lib/utils/tunerFloorHz.js";
import { Effect, Exit, Fiber } from "effect";
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { fakeAudioInput } from "../../../../tests/helpers/fakeAudioInput";
import { frequencyOfMidi } from "#lib/audio/pitch.js";
import { TUNINGS } from "#lib/constants/tunings.js";
import {
	type Tap,
	TunerInput,
	hasEnded,
	makeInputs,
	makeReadBuffer,
	readInput,
	reasonOf,
	tunerInputLayer,
} from "./input";

/**
 * The tuner's input, the microphone or the host's tap, with fakes for
 * getUserMedia and the Web Audio nodes: what is opened, with what, and
 * what is closed again.
 */
let fake: ReturnType<typeof fakeAudioInput>;

beforeEach(() => {
	fake = fakeAudioInput();
});
afterEach(() => {
	fake.restore();
});

describe("the tuner's input", () => {
	test("says why a start failed in the tuner's own two sentences, or in the error's words", () => {
		expect(reasonOf(Object.assign(new Error("denied"), { name: "NotAllowedError" }))).toBe(
			"Microphone access was refused. Allow it in the browser to tune.",
		);
		expect(reasonOf(new Error("Something else"))).toBe("Something else");
	});

	test("tells a missing microphone from a busy one, each with what to do", () => {
		const named = (name: string) =>
			Object.assign(new Error("Requested device not found"), { name });
		expect(reasonOf(named("NotFoundError"))).toBe(
			"No microphone was found. Connect one, then switch the tuner on again.",
		);
		expect(reasonOf(named("NotReadableError"))).toBe(
			"The microphone could not be started. It may be in use by another app. Close that app, then switch the tuner on again.",
		);
	});

	test("an open microphone whose tracks have all ended has been lost; a tap never is", async () => {
		const microphone = await Effect.runPromise(makeInputs(undefined).acquire());
		expect(hasEnded(microphone)).toBe(false);
		fake.unplug();
		expect(hasEnded(microphone)).toBe(true);
		const tap = await Effect.runPromise(makeInputs({ source: () => fake.tap() }).acquire());
		expect(hasEnded(tap)).toBe(false);
	});

	test("with a tap from the host, listens to it and opens no microphone; letting go only disconnects", async () => {
		const tap: Tap = fake.tap();
		const inputs = makeInputs({ source: () => tap });
		const handle = await Effect.runPromise(inputs.acquire());
		expect(handle.kind).toBe("tap");
		expect(fake.connected).toEqual([{ from: tap.node, to: handle.analyser }]);
		expect(handle.analyser.fftSize).toBe(4096);
		expect(fake.getUserMedia).not.toHaveBeenCalled();
		await Effect.runPromise(inputs.release(handle));
		expect(fake.disconnected).toEqual([{ from: tap.node, to: handle.analyser }]);
		expect(fake.closedContexts).toBe(0);
	});

	test("with no tap (the amp off), opens the microphone as Tuner.svelte did, and closes it all again", async () => {
		const inputs = makeInputs({ source: () => null });
		const handle = await Effect.runPromise(inputs.acquire());
		expect(handle.kind).toBe("microphone");
		expect(fake.getUserMedia).toHaveBeenCalledExactlyOnceWith({
			audio: {
				echoCancellation: false,
				noiseSuppression: false,
				autoGainControl: false,
				sampleRate: { ideal: 48000 },
				channelCount: { ideal: 1 },
			},
		});
		expect(fake.session.type).toBe("play-and-record");
		await Effect.runPromise(inputs.release(handle));
		expect(fake.stoppedTracks).toBe(1);
		expect(fake.closedContexts).toBe(1);
		expect(fake.session.type).toBe("auto");
	});

	test("a browser that cannot open the microphone fails with the tuner's sentence", async () => {
		fake.withoutMediaDevices();
		const error = await Effect.runPromise(Effect.flip(makeInputs(undefined).acquire()));
		expect(reasonOf(error)).toBe("This browser cannot open the microphone.");
	});

	test("a microphone opened while its audio context fails is closed again", async () => {
		fake.audioContextThrows(new Error("no context"));
		const exit = await Effect.runPromiseExit(makeInputs(undefined).acquire());
		expect(Exit.isFailure(exit)).toBe(true);
		expect(fake.stoppedTracks).toBe(1);
	});

	test("the service opens the input for as long as its Scope, and a stop while the prompt is open closes it once open", async () => {
		await Effect.runPromise(
			Effect.scoped(Effect.flatMap(TunerInput, (input) => input.open)).pipe(
				Effect.provide(tunerInputLayer(undefined)),
			),
		);
		expect(fake.getUserMedia).toHaveBeenCalledTimes(1);
		expect(fake.stoppedTracks).toBe(1);
		const answer = fake.holdPrompt();
		const fiber = Effect.runFork(
			Effect.scoped(Effect.flatMap(TunerInput, (input) => input.open)).pipe(
				Effect.provide(tunerInputLayer(undefined)),
			),
		);
		await expect.poll(() => fake.getUserMedia.mock.calls.length).toBe(2);
		const interrupted = Effect.runPromise(Fiber.interrupt(fiber));
		answer("allow");
		await interrupted;
		expect(fake.stoppedTracks).toBe(2);
	});

	test("hears every string of every tuning it offers at that tuning's floor, a five-string bass's low B (30.87 Hz) included", async () => {
		const handle = await Effect.runPromise(makeInputs({ source: () => fake.tap() }).acquire());
		const buffer = makeReadBuffer();
		const unheard: string[] = [];
		for (const tuning of TUNINGS)
			for (const midi of tuning.notes) {
				const frequency = frequencyOfMidi(midi);
				fake.play({ frequency, amplitude: 0.5 });
				const heard = readInput(handle, buffer, tunerFloorHz(tuning.notes, 440)).frequency;
				if (heard === null || Math.abs(1200 * Math.log2(heard / frequency)) > 1)
					unheard.push(`${tuning.id} ${midi}: ${heard}`);
			}
		expect(unheard).toEqual([]);
	});

	test("reads the level and the pitch of what it hears, and no pitch from near silence", async () => {
		const handle = await Effect.runPromise(makeInputs({ source: () => fake.tap() }).acquire());
		const buffer = makeReadBuffer();
		fake.play({ frequency: 110, amplitude: 0.5 });
		const tone = readInput(handle, buffer, TUNER_FLOOR_HZ);
		expect(tone.level).toBeCloseTo(Math.min(1, (0.5 / Math.SQRT2) * 4), 2);
		expect(tone.frequency).toBeCloseTo(110, 0);
		fake.play({ frequency: 110, amplitude: 0.001 });
		expect(readInput(handle, buffer, TUNER_FLOOR_HZ).frequency).toBeNull();
	});
});
