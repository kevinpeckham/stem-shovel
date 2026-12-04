import { Option } from "effect";
import { Command, given, message, model, story } from "foldkit/story";
import { describe, expect, test } from "vite-plus/test";
import { frequencyOfMidi } from "#lib/audio/pitch.js";
import { DEFAULT_TUNER_PREFERENCES } from "#lib/utils/tunerPreferences.js";
import {
	type Flags,
	HostEvent,
	Message,
	type Model,
	SavePreferences,
	TunerState,
	WaitBeforeSlowStartHint,
	floorOf,
	init,
	inputRequirements,
	toSnapshot,
	update,
} from "./machine";
import { offSnapshot, waitingSnapshot } from "./snapshot";

/**
 * Story tests of the tuner's rules: `update` is pure, so they run in Node
 * with no browser, no microphone and no Foldkit runtime. Each rule is
 * Tuner.svelte's (src/lib/components/Tuner.svelte), except the two
 * deliberate differences named in their tests.
 */
const flags: Flags = { autostart: false, startOnHover: false, ...DEFAULT_TUNER_PREFERENCES };
const off: Model = init(flags).model;
const hovering: Model = init({ ...flags, startOnHover: true }).model;
const host = (event: HostEvent) => Message.ReceivedHostEvent({ event });
const heard = (frequency: number, level = 0.5) =>
	Message.MeasuredInput({ level, maybeFrequency: Option.some(frequency) });
const silence = (level = 0) => Message.MeasuredInput({ level, maybeFrequency: Option.none() });
const listening: Model = update(
	update(off, host(HostEvent.PressedPower())).model,
	Message.SucceededAcquireInput(),
).model;
const run = (from: Model, ...messages: Message[]): Model =>
	messages.reduce((current, next) => update(current, next).model, from);
const starting = (attempt: number, isSlow = false) => TunerState.Starting({ attempt, isSlow });
const waited = (attempt: number) => Message.CompletedWaitBeforeSlowStartHint({ attempt });
/**
 * Takes a start's timer off a story's pending list with a report for an attempt no start has,
 * which changes nothing: a story sends no message while a Command is pending, and in the app the
 * input usually answers before the timer (OK Tuner's FINDINGS, "A test cannot leave a timer pending").
 */
const timerSetAside = Command.resolve(WaitBeforeSlowStartHint, waited(-1));
/** The Commands an update returned, by name and arguments (each carries an Effect of its own). */
const named = (result: { commands?: readonly { name: string; args?: unknown }[] }) =>
	result.commands?.map(({ name, args }) => ({ name, args }));
const timerFor = (attempt: number) => [{ name: "WaitBeforeSlowStartHint", args: { attempt } }];

describe("the tuner machine", () => {
	describe("its first Model", () => {
		test("draws what the server draws, with the saved tuning and A4", () => {
			expect(toSnapshot(off)).toEqual(offSnapshot(DEFAULT_TUNER_PREFERENCES));
			const saved = { tuningId: "banjo-open-g", a4: 442 };
			expect(toSnapshot(init({ ...flags, ...saved }).model)).toEqual(offSnapshot(saved));
		});

		test("what the page draws while events wait for the machine is what the machine will make of them", () => {
			// The component cannot ask a machine that has not loaded, so snapshot.ts repeats the
			// little of `update` that decides "starting"; this holds the two together.
			const press: HostEvent = { _tag: "PressedPower" };
			const start: HostEvent = { _tag: "RequestedStart" };
			const enter: HostEvent = { _tag: "EnteredPage" };
			const stop = (isManual: boolean): HostEvent => ({ _tag: "RequestedStop", isManual });
			const sequences: HostEvent[][] = [
				[],
				[press],
				[press, press],
				[start],
				[enter],
				[stop(false)],
				[stop(true), enter],
				[stop(false), enter],
				[press, stop(false)],
				[press, stop(true), enter],
				[start, stop(false), press],
				[{ _tag: "ChoseTuning", tuningId: "drop-d" }],
				[{ _tag: "TypedA4", a4: 442 }, { _tag: "CommittedA4" }],
				[{ _tag: "ChoseTuning", tuningId: "drop-d" }, press],
			];
			const hovering = init({ ...flags, startOnHover: true }).model;
			const first = toSnapshot(hovering);
			for (const events of sequences) {
				const model = run(hovering, ...events.map((event) => Message.ReceivedHostEvent({ event })));
				const drawn = waitingSnapshot(first, events);
				expect(drawn.starting, JSON.stringify(events)).toBe(toSnapshot(model).starting);
				expect({ ...drawn, starting: false }, JSON.stringify(events)).toEqual(first);
			}
		});

		test("searches as low as its tuning needs and no lower: 40 Hz for a guitar, under the low B for a five-string bass", () => {
			expect(floorOf(off)).toBe(40);
			const bass = run(off, host(HostEvent.ChoseTuning({ tuningId: "bass-5" })));
			expect(floorOf(bass)).toBeLessThan(30.87 * 0.95);
			// An unknown tuning (a saved id from another version) falls back to the usual floor.
			expect(floorOf(run(off, host(HostEvent.ChoseTuning({ tuningId: "gone" }))))).toBe(40);
		});

		test("is off and asks for no input; with autostart it starts at once", () => {
			expect(off.tuner).toEqual(TunerState.Off());
			expect(Option.isNone(inputRequirements(off))).toBe(true);
			const autostarted = init({ ...flags, autostart: true });
			expect(autostarted.model.tuner).toEqual(starting(1));
			expect(named(autostarted)).toEqual(timerFor(1));
			expect(Option.isSome(inputRequirements(autostarted.model))).toBe(true);
		});
	});

	describe("On / Off", () => {
		test("starts it, is ignored while starting, and switches a listening tuner off by hand", () => {
			story(
				update,
				given(off),
				message(host(HostEvent.PressedPower())),
				model((next) => {
					expect(toSnapshot(next)).toMatchObject({ starting: true, running: false });
					expect(Option.isSome(inputRequirements(next))).toBe(true);
				}),
				Command.expectExact(WaitBeforeSlowStartHint({ attempt: 1 })),
				timerSetAside,
				message(host(HostEvent.PressedPower())),
				model((next) => expect(next.tuner).toEqual(starting(1))),
				Command.expectNone(),
				message(Message.SucceededAcquireInput()),
				model((next) => expect(toSnapshot(next)).toMatchObject({ starting: false, running: true })),
				message(host(HostEvent.PressedPower())),
				model((next) => {
					expect(next.tuner).toEqual(TunerState.Off());
					expect(next.isManuallyOff).toBe(true);
					expect(Option.isNone(inputRequirements(next))).toBe(true);
				}),
				Command.expectNone(),
			);
		});

		test("a failed start shows its sentence and stays off; the next press clears it and tries again", () => {
			story(
				update,
				given(off),
				message(host(HostEvent.PressedPower())),
				timerSetAside,
				message(Message.FailedAcquireInput({ reason: "Requested device not found" })),
				model((next) => {
					expect(toSnapshot(next)).toMatchObject({
						error: "Requested device not found",
						running: false,
						starting: false,
					});
					expect(Option.isNone(inputRequirements(next))).toBe(true);
				}),
				message(host(HostEvent.PressedPower())),
				model((next) => expect(toSnapshot(next)).toMatchObject({ starting: true, error: null })),
				Command.expectExact(WaitBeforeSlowStartHint({ attempt: 2 })),
				timerSetAside,
			);
		});
	});

	describe("the host's start() and stop()", () => {
		test("start() starts an idle tuner and changes nothing for one starting or listening", () => {
			const started = update(off, host(HostEvent.RequestedStart())).model;
			expect(started.tuner).toEqual(starting(1));
			expect(update(started, host(HostEvent.RequestedStart())).model).toBe(started);
			expect(update(listening, host(HostEvent.RequestedStart())).model).toBe(listening);
		});

		test("stop() is not a manual off, so the pointer can start it again; stop(true) is", () => {
			story(
				update,
				given(hovering),
				message(host(HostEvent.RequestedStart())),
				timerSetAside,
				message(Message.SucceededAcquireInput()),
				message(host(HostEvent.RequestedStop({ isManual: false }))),
				model((next) => {
					expect(next.tuner).toEqual(TunerState.Off());
					expect(next.isManuallyOff).toBe(false);
				}),
				message(host(HostEvent.EnteredPage())),
				model((next) => expect(next.tuner).toEqual(starting(2))),
				timerSetAside,
				message(host(HostEvent.RequestedStop({ isManual: true }))),
				message(host(HostEvent.EnteredPage())),
				model((next) => expect(next.tuner).toEqual(TunerState.Off())),
			);
		});

		test("DIFFERENCE: stop() while starting wins; an input that opens afterwards is not listened to", () => {
			// Tuner.svelte went on to open the microphone and listen once the prompt was answered.
			// Here the input's requirements are gone, so the runtime releases what opens.
			story(
				update,
				given(off),
				message(host(HostEvent.RequestedStart())),
				timerSetAside,
				message(host(HostEvent.RequestedStop({ isManual: false }))),
				model((next) => {
					expect(next.tuner).toEqual(TunerState.Off());
					expect(Option.isNone(inputRequirements(next))).toBe(true);
				}),
				message(Message.SucceededAcquireInput()),
				model((next) => expect(toSnapshot(next).running).toBe(false)),
			);
		});

		test("stop() after a failed start leaves the sentence up, as Tuner.svelte's stop() did", () => {
			const failed = run(
				off,
				host(HostEvent.PressedPower()),
				Message.FailedAcquireInput({ reason: "Requested device not found" }),
			);
			const stopped = update(failed, host(HostEvent.RequestedStop({ isManual: false }))).model;
			expect(toSnapshot(stopped).error).toBe("Requested device not found");
		});
	});

	describe("starting on hover", () => {
		test("the pointer entering the page starts it only when asked to, and never after a manual off", () => {
			expect(update(off, host(HostEvent.EnteredPage())).model).toBe(off);
			story(
				update,
				given(hovering),
				message(host(HostEvent.EnteredPage())),
				model((next) => expect(next.tuner).toEqual(starting(1))),
				timerSetAside,
				message(Message.SucceededAcquireInput()),
				message(host(HostEvent.EnteredPage())),
				model((next) => expect(toSnapshot(next).running).toBe(true)),
				message(host(HostEvent.PressedPower())),
				message(host(HostEvent.EnteredPage())),
				model((next) => expect(next.tuner).toEqual(TunerState.Off())),
			);
		});

		test("after a failed start the pointer tries again, unless it was switched off by hand", () => {
			const failed = run(
				hovering,
				host(HostEvent.EnteredPage()),
				Message.FailedAcquireInput({ reason: "Requested device not found" }),
			);
			expect(update(failed, host(HostEvent.EnteredPage())).model.tuner).toEqual(starting(2));
		});
	});

	describe("a microphone lost while listening", () => {
		test("switches the tuner off with a sentence that says so, and lets the input go", () => {
			story(
				update,
				given(run(listening, heard(110))),
				message(Message.LostInput()),
				model((next) => {
					expect(toSnapshot(next)).toMatchObject({
						running: false,
						starting: false,
						frequency: null,
						spoken: null,
						error: "The microphone was disconnected. Reconnect it, then switch the tuner on again.",
					});
					expect(Option.isNone(inputRequirements(next))).toBe(true);
					// Not a switch-off by hand: the pointer may try again.
					expect(next.isManuallyOff).toBe(false);
				}),
				message(host(HostEvent.PressedPower())),
				model((next) => expect(toSnapshot(next)).toMatchObject({ starting: true, error: null })),
				timerSetAside,
			);
		});

		test("changes nothing when the tuner is not listening", () => {
			expect(update(off, Message.LostInput()).model).toBe(off);
			const started = update(off, host(HostEvent.PressedPower())).model;
			expect(update(started, Message.LostInput()).model).toBe(started);
		});
	});

	describe("a start that waits", () => {
		test("says what it waits for once its own timer is up, and stops saying it when the start ends", () => {
			story(
				update,
				given(off),
				message(host(HostEvent.PressedPower())),
				model((next) => expect(toSnapshot(next).waiting).toBe(false)),
				Command.resolve(WaitBeforeSlowStartHint, waited(1)),
				model((next) => {
					expect(next.tuner).toEqual(starting(1, true));
					expect(toSnapshot(next)).toMatchObject({ starting: true, waiting: true });
				}),
				message(Message.SucceededAcquireInput()),
				model((next) => expect(toSnapshot(next)).toMatchObject({ running: true, waiting: false })),
			);
			const slow = run(off, host(HostEvent.PressedPower()), waited(1));
			expect(toSnapshot(run(slow, Message.FailedAcquireInput({ reason: "No." }))).waiting).toBe(
				false,
			);
			expect(
				toSnapshot(run(slow, host(HostEvent.RequestedStop({ isManual: false })))).waiting,
			).toBe(false);
		});

		test("every start is numbered, and a timer that reports after its own start has ended changes nothing", () => {
			// On, then off and on again within 1.2 s: the first timer reports during the second start.
			const second = run(
				off,
				host(HostEvent.PressedPower()),
				Message.SucceededAcquireInput(),
				host(HostEvent.PressedPower()),
				host(HostEvent.PressedPower()),
			);
			expect(second.tuner).toEqual(starting(2));
			expect(update(second, waited(1)).model).toBe(second);
			expect(update(second, waited(2)).model.tuner).toEqual(starting(2, true));
			// A timer in any other state changes nothing.
			expect(update(off, waited(1)).model).toBe(off);
			expect(update(listening, waited(1)).model).toBe(listening);
			// Each way of starting returns the timer for its attempt.
			expect(
				update(second, Message.FailedAcquireInput({ reason: "No." })).commands,
			).toBeUndefined();
			expect(named(update(off, host(HostEvent.RequestedStart())))).toEqual(timerFor(1));
			expect(named(update(hovering, host(HostEvent.EnteredPage())))).toEqual(timerFor(1));
		});
	});

	describe("the readings", () => {
		test("the needle jumps to a new note and settles on the same one", () => {
			story(
				update,
				given(listening),
				// 112 Hz is A2 +31 cents: more than 30 from a needle at rest, so it snaps.
				message(heard(112)),
				model((next) => expect(toSnapshot(next).needle).toBeCloseTo(31.2, 1)),
				// 111.5 Hz is A2 +23.4 cents, within 30 of the needle: it moves 35% of the way there.
				message(heard(111.5)),
				model((next) => expect(toSnapshot(next).needle).toBeCloseTo(28.5, 1)),
				// 110 Hz is A2 itself, 28.5 from the needle: still settling.
				message(heard(110)),
				model((next) => expect(toSnapshot(next).needle).toBeCloseTo(18.5, 1)),
			);
		});

		test("the needle reads against the chosen A4", () => {
			// 430 Hz is A4 -47.7 cents against 442 (against 440 it would be -39.8): far enough to snap.
			const at442 = run(listening, host(HostEvent.TypedA4({ a4: 442 })), heard(430));
			expect(toSnapshot(at442).needle).toBeCloseTo(-47.7, 0);
		});

		test("silence holds the last note for twelve readings while the level follows, then clears it", () => {
			const held = run(listening, heard(110), ...Array.from({ length: 12 }, () => silence(0.005)));
			expect(toSnapshot(held)).toMatchObject({ frequency: 110, needle: 0, level: 0.005 });
			const cleared = update(held, silence()).model;
			expect(toSnapshot(cleared)).toMatchObject({ frequency: null, needle: 0, running: true });
			// A note heard during the hold starts the count again.
			const renewed = run(
				listening,
				heard(110),
				...Array.from({ length: 12 }, () => silence()),
				heard(110),
				silence(),
			);
			expect(toSnapshot(renewed).frequency).toBe(110);
		});

		test("a reading that arrives when the tuner is not listening changes nothing", () => {
			expect(update(off, heard(110)).model).toBe(off);
			const starting = update(off, host(HostEvent.PressedPower())).model;
			expect(update(starting, heard(110)).model).toBe(starting);
		});

		test("switching off forgets the reading, so the next start begins at rest", () => {
			const restarted = run(
				listening,
				heard(112),
				host(HostEvent.RequestedStop({ isManual: false })),
				host(HostEvent.RequestedStart()),
				Message.SucceededAcquireInput(),
			);
			expect(toSnapshot(restarted)).toMatchObject({ frequency: null, needle: 0, level: 0 });
		});
	});

	describe("what a screen reader is told", () => {
		const times = (count: number, message: Message): Message[] =>
			Array.from({ length: count }, () => message);
		const spokenAfter = (...messages: Message[]) => toSnapshot(run(listening, ...messages)).spoken;

		test("a note and which way it is off, once the screen has shown them for seven readings in a row", () => {
			expect(toSnapshot(listening).spoken).toBeNull();
			expect(spokenAfter(...times(6, heard(110)))).toBeNull();
			expect(spokenAfter(...times(7, heard(110)))).toEqual({ midi: 45, intonation: "in tune" });
			// 112 Hz is A2 +31 cents.
			expect(spokenAfter(...times(7, heard(112)))).toEqual({ midi: 45, intonation: "sharp" });
			// 107 Hz is A2 -48 cents.
			expect(spokenAfter(...times(7, heard(107)))).toEqual({ midi: 45, intonation: "flat" });
		});

		test("a new note or state is spoken only once it has held; until then the last one stays", () => {
			const inTune = run(listening, ...times(7, heard(110)));
			// E2 (82.41 Hz), in tune: a new note.
			const e2 = frequencyOfMidi(40);
			expect(toSnapshot(run(inTune, ...times(6, heard(e2)))).spoken).toEqual({
				midi: 45,
				intonation: "in tune",
			});
			expect(toSnapshot(run(inTune, ...times(7, heard(e2)))).spoken).toEqual({
				midi: 40,
				intonation: "in tune",
			});
		});

		test("a reading that flutters between two states faster than the hold says nothing new", () => {
			// 110 and 112 Hz in turn: the needle snaps between 0 and +31 cents, in tune and sharp.
			const flutter = Array.from({ length: 40 }, (_, i) => heard(i % 2 === 0 ? 110 : 112));
			expect(spokenAfter(...flutter)).toBeNull();
			expect(spokenAfter(...times(7, heard(110)), ...flutter)).toEqual({
				midi: 45,
				intonation: "in tune",
			});
		});

		test("follows the screen through silence: held with the note, emptied when it clears, and the same note is spoken again after", () => {
			const spoken = { midi: 45, intonation: "in tune" };
			const held = [...times(7, heard(110)), ...times(12, silence())];
			expect(spokenAfter(...held)).toEqual(spoken);
			expect(spokenAfter(...held, silence())).toBeNull();
			expect(spokenAfter(...held, silence(), ...times(6, heard(110)))).toBeNull();
			expect(spokenAfter(...held, silence(), ...times(7, heard(110)))).toEqual(spoken);
		});

		test("says nothing once the tuner is off", () => {
			const stopped = run(
				listening,
				...times(7, heard(110)),
				host(HostEvent.RequestedStop({ isManual: false })),
			);
			expect(toSnapshot(stopped).spoken).toBeNull();
		});
	});

	describe("the tuning and A4", () => {
		test("choosing a tuning saves it with the A4", () => {
			story(
				update,
				given(off),
				message(host(HostEvent.ChoseTuning({ tuningId: "mandolin" }))),
				model((next) => expect(toSnapshot(next).tuningId).toBe("mandolin")),
				Command.expectExact(SavePreferences({ tuningId: "mandolin", a4: 440 })),
				Command.resolve(SavePreferences, Message.CompletedSavePreferences()),
			);
		});

		test("A4 follows the field as it is typed, and is saved only when the field is committed", () => {
			story(
				update,
				given(off),
				message(host(HostEvent.TypedA4({ a4: 44 }))),
				message(host(HostEvent.TypedA4({ a4: 442 }))),
				model((next) => expect(toSnapshot(next).a4).toBe(442)),
				Command.expectNone(),
				message(host(HostEvent.CommittedA4())),
				Command.expectExact(SavePreferences({ tuningId: "standard", a4: 442 })),
				Command.resolve(SavePreferences, Message.CompletedSavePreferences()),
			);
		});

		test("DIFFERENCE: an empty A4 field keeps the last A4, and committing it saves that A4", () => {
			// Tuner.svelte took the empty field as A4 = null: every string read 0.00 Hz, and the
			// commit saved {"a4":null}, which the next visit replaced with 440.
			story(
				update,
				given(off),
				message(host(HostEvent.TypedA4({ a4: 443 }))),
				message(host(HostEvent.TypedA4({ a4: null }))),
				model((next) => expect(toSnapshot(next).a4).toBe(443)),
				message(host(HostEvent.CommittedA4())),
				Command.expectExact(SavePreferences({ tuningId: "standard", a4: 443 })),
				Command.resolve(SavePreferences, Message.CompletedSavePreferences()),
			);
		});
	});
});
