// @vitest-environment jsdom
import { TUNER_FLOOR_HZ, tunerFloorHz } from "#lib/utils/tunerFloorHz.js";
import { Effect, Exit, Fiber, Option, Stream } from "effect";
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
		const microphone = await Effect.runPromise(makeInputs(undefined).acquire(null));
		expect(hasEnded(microphone)).toBe(false);
		fake.unplug();
		expect(hasEnded(microphone)).toBe(true);
		const tap = await Effect.runPromise(makeInputs({ source: () => fake.tap() }).acquire(null));
		expect(hasEnded(tap)).toBe(false);
	});

	test("with a tap from the host, listens to it and opens no microphone; letting go only disconnects", async () => {
		const tap: Tap = fake.tap();
		const inputs = makeInputs({ source: () => tap });
		const handle = await Effect.runPromise(inputs.acquire(null));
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
		const handle = await Effect.runPromise(inputs.acquire(null));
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

	test("a microphone it opened carries the name the browser gives it; a tap has none", async () => {
		const microphone = await Effect.runPromise(makeInputs(undefined).acquire(null));
		expect(microphone.label).toBe("Fake microphone");
		const tap = await Effect.runPromise(makeInputs({ source: () => fake.tap() }).acquire(null));
		expect(tap.label).toBe("");
	});

	test("an input chosen by hand is opened as that device and no other, even when the host offers its own", async () => {
		const inputs = makeInputs({ source: () => fake.tap() });
		const handle = await Effect.runPromise(inputs.acquire("interface-1"));
		expect(handle.kind).toBe("microphone");
		expect(fake.getUserMedia).toHaveBeenCalledExactlyOnceWith({
			audio: {
				deviceId: { exact: "interface-1" },
				echoCancellation: false,
				noiseSuppression: false,
				autoGainControl: false,
				sampleRate: { ideal: 48000 },
				channelCount: { ideal: 1 },
			},
		});
	});

	test("a chosen input that is no longer connected fails with a sentence that says to choose another", async () => {
		fake.rejectWith("OverconstrainedError");
		const error = await Effect.runPromise(Effect.flip(makeInputs(undefined).acquire("gone")));
		expect(reasonOf(error)).toBe(
			"The chosen input is not connected. Connect it, or choose another input in the tuner's settings.",
		);
		// Some browsers name it as a missing microphone: with an input chosen, the sentence is still about that input.
		fake.rejectWith("NotFoundError");
		const missing = await Effect.runPromise(Effect.flip(makeInputs(undefined).acquire("gone")));
		expect(reasonOf(missing)).toMatch(/^The chosen input is not connected\./);
		const none = await Effect.runPromise(Effect.flip(makeInputs(undefined).acquire(null)));
		expect(reasonOf(none)).toMatch(/^No microphone was found\./);
	});

	test("the service says whether the host offers its own input now, asked each time", async () => {
		let amp: Tap | null = null;
		const offered = () =>
			Effect.runPromise(
				Effect.map(TunerInput, (input) => input.offered()).pipe(
					Effect.provide(tunerInputLayer({ source: () => amp })),
				),
			);
		expect(await offered()).toBe(false);
		amp = fake.tap();
		expect(await offered()).toBe(true);
		expect(
			await Effect.runPromise(
				Effect.map(TunerInput, (input) => input.offered()).pipe(
					Effect.provide(tunerInputLayer(undefined)),
				),
			),
		).toBe(false);
	});

	test("lists the audio inputs by name, without the browser's own aliases, now and after each change of devices", async () => {
		const input = (deviceId: string, label: string) => ({ kind: "audioinput", deviceId, label });
		fake.setDevices([
			input("default", "Default - Built-in Microphone"),
			input("communications", "Communications - Built-in Microphone"),
			input("built-in", "Built-in Microphone"),
			input("interface-1", ""),
			input("", ""),
			{ kind: "audiooutput", deviceId: "speakers", label: "Speakers" },
		]);
		const seen: unknown[] = [];
		const fiber = Effect.runFork(
			Effect.flatMap(TunerInput, (service) =>
				Stream.runForEach(service.devices, (devices) => Effect.sync(() => void seen.push(devices))),
			).pipe(Effect.provide(tunerInputLayer(undefined))),
		);
		await expect.poll(() => seen.length).toBe(1);
		expect(seen[0]).toEqual([
			{ id: "built-in", label: "Built-in Microphone" },
			{ id: "interface-1", label: "Input 2" },
		]);
		await expect.poll(() => fake.deviceListeners).toBe(1);
		fake.setDevices([input("built-in", "Built-in Microphone")], true);
		await expect.poll(() => seen.length).toBe(2);
		expect(seen[1]).toEqual([{ id: "built-in", label: "Built-in Microphone" }]);
		await Effect.runPromise(Fiber.interrupt(fiber));
		expect(fake.deviceListeners).toBe(0);
	});

	test("a browser that lists no devices gives an empty list and no failure", async () => {
		fake.withoutMediaDevices();
		const first = await Effect.runPromise(
			Effect.flatMap(TunerInput, (service) => Stream.runHead(service.devices)).pipe(
				Effect.provide(tunerInputLayer(undefined)),
			),
		);
		expect(Option.getOrNull(first)).toEqual([]);
	});

	test("a browser that cannot open the microphone fails with the tuner's sentence", async () => {
		fake.withoutMediaDevices();
		const error = await Effect.runPromise(Effect.flip(makeInputs(undefined).acquire(null)));
		expect(reasonOf(error)).toBe("This browser cannot open the microphone.");
	});

	test("a microphone opened while its audio context fails is closed again", async () => {
		fake.audioContextThrows(new Error("no context"));
		const exit = await Effect.runPromiseExit(makeInputs(undefined).acquire(null));
		expect(Exit.isFailure(exit)).toBe(true);
		expect(fake.stoppedTracks).toBe(1);
	});

	test("the service opens the input for as long as its Scope, and a stop while the prompt is open closes it once open", async () => {
		await Effect.runPromise(
			Effect.scoped(Effect.flatMap(TunerInput, (input) => input.open(null))).pipe(
				Effect.provide(tunerInputLayer(undefined)),
			),
		);
		expect(fake.getUserMedia).toHaveBeenCalledTimes(1);
		expect(fake.stoppedTracks).toBe(1);
		const answer = fake.holdPrompt();
		const fiber = Effect.runFork(
			Effect.scoped(Effect.flatMap(TunerInput, (input) => input.open(null))).pipe(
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
		const handle = await Effect.runPromise(makeInputs({ source: () => fake.tap() }).acquire(null));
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
		const handle = await Effect.runPromise(makeInputs({ source: () => fake.tap() }).acquire(null));
		const buffer = makeReadBuffer();
		fake.play({ frequency: 110, amplitude: 0.5 });
		const tone = readInput(handle, buffer, TUNER_FLOOR_HZ);
		expect(tone.level).toBeCloseTo(Math.min(1, (0.5 / Math.SQRT2) * 4), 2);
		expect(tone.frequency).toBeCloseTo(110, 0);
		fake.play({ frequency: 110, amplitude: 0.001 });
		expect(readInput(handle, buffer, TUNER_FLOOR_HZ).frequency).toBeNull();
	});
});
