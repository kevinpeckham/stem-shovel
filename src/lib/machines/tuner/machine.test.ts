// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { fakeAudioInput } from "../../../../tests/helpers/fakeAudioInput";
import { loadTunerPreferences } from "#lib/utils/tunerPreferences.js";
import type { MachineCrash, RunningMachine } from "../defineMachine";
import type { TunerLive } from "./input";
import { type HostEvent, type Snapshot, startTuner } from "./machine";

/**
 * The tuner machine run for real (Foldkit, Effect, its subscription and
 * its managed resource) against a fake microphone: what the Story tests
 * cannot show, the input opened and closed by the runtime and the readings
 * on their 50 ms clock.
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
		flags: { autostart: false, startOnHover: false, tuningId: "standard", a4: 440 },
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
			.toBe('{"tuningId":"drop-d","a4":442}');
		expect(loadTunerPreferences()).toEqual({ tuningId: "drop-d", a4: 442 });
	});

	test("a crash while listening reports the Model and closes the microphone, which Foldkit would leave open", async () => {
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
