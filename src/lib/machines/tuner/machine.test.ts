// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { fakeAudioInput } from "../../../../tests/helpers/fakeAudioInput";
import { loadTunerPreferences } from "#lib/utils/tunerPreferences.js";
import type { MachineCrash, RunningMachine } from "../defineMachine";
import type { TunerLive } from "./input";
import { type HostEvent, type Snapshot, startTuner } from "./machine";

/**
 * The tuner machine run for real (Effect UI's runtime, its Subscriptions
 * and the input one of them holds open) against a fake microphone: what the
 * Story tests cannot show, the input opened and closed by the runtime and
 * the readings on their 50 ms clock.
 */
let fake: ReturnType<typeof fakeAudioInput>;
let running: RunningMachine<Snapshot, HostEvent> | null = null;
const crashes: MachineCrash[] = [];

function start(live?: TunerLive) {
	const container = document.createElement("div");
	container.id = "tuner-machine";
	const seen: Snapshot[] = [];
	running = startTuner({
		container,
		flags: { autostart: false, startOnHover: false, tuningId: "standard", a4: 440, input: null },
		live,
		reportCrash: (crash) => crashes.push(crash),
	});
	running.subscribe((snapshot) => seen.push(snapshot));
	return { seen, last: () => seen.at(-1) };
}

beforeEach(() => {
	fake = fakeAudioInput();
	localStorage.clear();
});
afterEach(() => {
	running?.dispose();
	running = null;
	crashes.length = 0;
	fake.restore();
});

describe("the tuner machine, running", () => {
	test("opens the microphone, reads A2 from it, and closes it when switched off", async () => {
		const { last } = start();
		fake.play({ frequency: 110, amplitude: 0.5 });
		running?.send({ _tag: "PressedPower" });
		await expect.poll(() => last()?.frequency).toBeCloseTo(110, 0);
		expect(last()).toMatchObject({ running: true, starting: false });
		running?.send({ _tag: "PressedPower" });
		await expect.poll(() => fake.stoppedTracks).toBe(1);
		expect(fake.closedContexts).toBe(1);
		expect(last()).toMatchObject({ running: false, frequency: null });
	});

	test("DIFFERENCE: stop() while the permission prompt is open closes the microphone it then opens", async () => {
		const answer = fake.holdPrompt();
		const { seen } = start();
		running?.send({ _tag: "RequestedStart" });
		await expect.poll(() => fake.getUserMedia.mock.calls.length).toBe(1);
		running?.send({ _tag: "RequestedStop", isManual: false });
		answer("allow");
		await expect.poll(() => fake.stoppedTracks).toBe(1);
		expect(seen.some((snapshot) => snapshot.running)).toBe(false);
	});

	test("a prompt left open says what the tuner waits for after 1.2 s, and not before; the answer ends it", async () => {
		const answer = fake.holdPrompt();
		const { last } = start();
		running?.send({ _tag: "PressedPower" });
		const pressed = Date.now();
		await expect.poll(() => last()?.waiting, { timeout: 3000 }).toBe(true);
		expect(Date.now() - pressed).toBeGreaterThanOrEqual(1100);
		answer("allow");
		await expect.poll(() => last()?.running).toBe(true);
		expect(last()?.waiting).toBe(false);
	});

	test("a refused prompt shows the tuner's sentence", async () => {
		const answer = fake.holdPrompt();
		const { last } = start();
		running?.send({ _tag: "PressedPower" });
		await expect.poll(() => last()?.starting).toBe(true);
		answer("deny");
		await expect
			.poll(() => last()?.error)
			.toBe("Microphone access was refused. Allow it in the browser to tune.");
	});

	test("a missing microphone and a busy one each get their own sentence", async () => {
		const { last } = start();
		fake.rejectWith("NotFoundError", "Requested device not found");
		running?.send({ _tag: "PressedPower" });
		await expect
			.poll(() => last()?.error)
			.toBe("No microphone was found. Connect one, then switch the tuner on again.");
		fake.rejectWith("NotReadableError", "Could not start audio source");
		running?.send({ _tag: "PressedPower" });
		await expect.poll(() => last()?.error).toMatch(/^The microphone could not be started\./);
	});

	test("a microphone unplugged while listening is noticed by the readings, closed, and said", async () => {
		const { last } = start();
		fake.play({ frequency: 110, amplitude: 0.5 });
		running?.send({ _tag: "PressedPower" });
		await expect.poll(() => last()?.running).toBe(true);
		fake.unplug();
		await expect
			.poll(() => last()?.error)
			.toBe("The microphone was disconnected. Reconnect it, then switch the tuner on again.");
		expect(last()?.running).toBe(false);
		await expect.poll(() => fake.stoppedTracks).toBe(1);
		expect(fake.closedContexts).toBe(1);
	});

	test("listens to the host's tap when there is one, and opens no microphone", async () => {
		const tap = fake.tap();
		const { last } = start({ source: () => tap });
		fake.play({ frequency: 110, amplitude: 0.5 });
		running?.send({ _tag: "RequestedStart" });
		await expect.poll(() => last()?.frequency).toBeCloseTo(110, 0);
		expect(fake.getUserMedia).not.toHaveBeenCalled();
		running?.send({ _tag: "RequestedStop", isManual: false });
		await expect.poll(() => fake.disconnected.length).toBe(1);
		expect(fake.closedContexts).toBe(0);
	});

	test("saves the tuning and A4 under Tuner.svelte's key, in its format", async () => {
		start();
		running?.send({ _tag: "ChoseTuning", tuningId: "drop-d" });
		running?.send({ _tag: "TypedA4", a4: 442 });
		running?.send({ _tag: "CommittedA4" });
		await expect
			.poll(() => localStorage.getItem("stemshovel.tuner"))
			.toBe('{"tuningId":"drop-d","a4":442,"input":null}');
		expect(loadTunerPreferences()).toEqual({ tuningId: "drop-d", a4: 442, input: null });
	});

	test("says what it listens to, and lists the browser's inputs once one is open", async () => {
		fake.setDevices([
			{ kind: "audioinput", deviceId: "default", label: "Default - Built-in Microphone" },
			{ kind: "audioinput", deviceId: "built-in", label: "Built-in Microphone" },
			{ kind: "audioinput", deviceId: "interface-1", label: "Scarlett 2i2" },
		]);
		const { last } = start();
		expect(last()?.inputs ?? []).toEqual([]);
		running?.send({ _tag: "PressedPower" });
		await expect
			.poll(() => last()?.hearing)
			.toEqual({ source: "microphone", label: "Fake microphone" });
		await expect
			.poll(() => last()?.inputs)
			.toEqual([
				{ id: "built-in", label: "Built-in Microphone" },
				{ id: "interface-1", label: "Scarlett 2i2" },
			]);
		// An interface pulled out: the list follows.
		fake.setDevices(
			[{ kind: "audioinput", deviceId: "built-in", label: "Built-in Microphone" }],
			true,
		);
		await expect
			.poll(() => last()?.inputs)
			.toEqual([{ id: "built-in", label: "Built-in Microphone" }]);
	});

	test("an input chosen while listening closes the microphone that was open, opens that device, and is saved with its name", async () => {
		fake.setDevices([{ kind: "audioinput", deviceId: "interface-1", label: "Scarlett 2i2" }]);
		const { last } = start();
		running?.send({ _tag: "PressedPower" });
		await expect.poll(() => last()?.inputs.length).toBe(1);
		running?.send({ _tag: "ChoseInput", inputId: "interface-1" });
		await expect.poll(() => fake.getUserMedia.mock.calls.length).toBe(2);
		expect(fake.getUserMedia.mock.calls[1]).toEqual([
			{ audio: expect.objectContaining({ deviceId: { exact: "interface-1" } }) },
		]);
		// The first microphone was closed before the second opened.
		expect(fake.stoppedTracks).toBe(1);
		await expect.poll(() => last()?.running).toBe(true);
		expect(last()?.input).toEqual({ id: "interface-1", label: "Scarlett 2i2" });
		expect(loadTunerPreferences().input).toEqual({ id: "interface-1", label: "Scarlett 2i2" });
		running?.send({ _tag: "PressedPower" });
		await expect.poll(() => fake.stoppedTracks).toBe(2);
	});

	test("a chosen input that has gone fails with its sentence, and choosing automatic is the next try", async () => {
		const { last } = start();
		running?.send({ _tag: "ChoseInput", inputId: "gone" });
		fake.rejectWith("OverconstrainedError");
		running?.send({ _tag: "PressedPower" });
		await expect.poll(() => last()?.error).toMatch(/^The chosen input is not connected\./);
		fake.getUserMedia.mockImplementation(() =>
			Promise.resolve({
				getTracks: () => [{ readyState: "live", stop: () => {} }],
				getAudioTracks: () => [{ label: "Built-in" }],
			}),
		);
		running?.send({ _tag: "ChoseInput", inputId: null });
		await expect.poll(() => last()?.running).toBe(true);
		expect(last()?.error).toBeNull();
	});

	test("on automatic, the amp switched on while the microphone is open: the tuner moves to the amp and closes the microphone", async () => {
		let amp: ReturnType<typeof fake.tap> | null = null;
		const { last } = start({ source: () => amp });
		running?.send({ _tag: "PressedPower" });
		await expect.poll(() => last()?.hearing?.source).toBe("microphone");
		amp = fake.tap();
		await expect.poll(() => last()?.hearing?.source).toBe("host");
		expect(fake.stoppedTracks).toBe(1);
		expect(fake.getUserMedia).toHaveBeenCalledTimes(1);
	});

	test("on automatic, the amp switched off while the tuner listens to it switches the tuner off, and no microphone is opened", async () => {
		let amp: ReturnType<typeof fake.tap> | null = fake.tap();
		const { last } = start({ source: () => amp });
		running?.send({ _tag: "RequestedStart" });
		await expect.poll(() => last()?.hearing?.source).toBe("host");
		amp = null;
		await expect.poll(() => last()?.running).toBe(false);
		expect(last()?.error).toBeNull();
		expect(fake.disconnected).toHaveLength(1);
		expect(fake.getUserMedia).not.toHaveBeenCalled();
	});

	test("with an input chosen by hand, the amp switching on changes nothing", async () => {
		let amp: ReturnType<typeof fake.tap> | null = null;
		const { last } = start({ source: () => amp });
		running?.send({ _tag: "ChoseInput", inputId: "interface-1" });
		running?.send({ _tag: "PressedPower" });
		await expect.poll(() => last()?.hearing?.source).toBe("microphone");
		amp = fake.tap();
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(last()?.hearing?.source).toBe("microphone");
		expect(fake.stoppedTracks).toBe(0);
	});

	test("a crash while listening reports the Model, and the runtime closes the microphone", async () => {
		const { last } = start();
		fake.play({ frequency: 110, amplitude: 0.5 });
		running?.send({ _tag: "PressedPower" });
		await expect.poll(() => last()?.running).toBe(true);
		fake.analysersThrow(new Error("analyser gone"));
		await expect.poll(() => crashes.length).toBe(1);
		expect(crashes[0].error.message).toContain("analyser gone");
		expect(JSON.parse(crashes[0].model)).toMatchObject({ tuningId: "standard", a4: 440 });
		expect(fake.stoppedTracks).toBe(1);
	});
});
