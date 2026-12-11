import { Effect, Option } from "effect";
import { Story } from "effect/ui/testing";
import { describe, expect, test } from "vite-plus/test";
import { frequencyOfMidi } from "#lib/audio/pitch.js";
import { DEFAULT_TUNER_PREFERENCES } from "#lib/utils/tunerPreferences.js";
import {
	type Flags,
	HostEvent,
	Message,
	type Model,
	SavePreferences,
	TunerLogic,
	TunerState,
	WaitBeforeSlowStartHint,
	floorOf,
	toSnapshot,
	wantsInput,
} from "./machine";
import { offSnapshot, waitingSnapshot } from "./snapshot";

/**
 * Story tests of the tuner's rules: `update` is pure, so they run in Node
 * with no browser, no microphone and no runtime: Effect UI's Story drives
 * the logic with messages and holds its Commands and Subscriptions as data.
 * Each rule is the original Tuner.svelte's (removed 2026-12-09; in the history before then), except the
 * two deliberate differences named in their tests.
 */
const flags: Flags = { autostart: false, startOnHover: false, ...DEFAULT_TUNER_PREFERENCES };
/** A cursor with no end check, for a one-line question; `story` below has the check. */
const begin = (from: Flags = flags) => Story.start(TunerLogic, from);
type Cursor = ReturnType<typeof begin>;
const at = (model: Model): Cursor => begin().given(model);
const off: Model = begin().model;
const hovering: Model = begin({ ...flags, startOnHover: true }).model;
const host = (event: HostEvent) => Message.ReceivedHostEvent({ event });
/** The input has opened: the default microphone by its name, unless told otherwise. */
const opened = (source: "host" | "microphone" = "microphone", label = "Built-in Microphone") =>
	Message.SucceededAcquireInput({ source, label });
const builtIn = { id: "built-in", label: "Built-in Microphone" };
const scarlett = { id: "interface-1", label: "Scarlett 2i2" };
const listed = Message.ListedInputs({ inputs: [builtIn, scarlett] });
const chose = (inputId: string | null) => host(HostEvent.ChoseInput({ inputId }));
const offeredNow = (isOffered: boolean) => Message.ChangedOfferedInput({ isOffered });
const heard = (frequency: number, level = 0.5) =>
	Message.MeasuredInput({ level, maybeFrequency: Option.some(frequency) });
const silence = (level = 0) => Message.MeasuredInput({ level, maybeFrequency: Option.none() });
const waited = (attempt: number) => Message.CompletedWaitBeforeSlowStartHint({ attempt });
/**
 * Settles what a step left pending with results that change nothing (a report for an attempt
 * no start has, a finished save), so the next message may be sent: a Story sends no message
 * while a Command is pending, and in the app the input usually answers before the timer.
 */
const settle = (s: Cursor): Cursor => {
	for (let next = s.pending[0]; next !== undefined; next = s.pending[0]) {
		if (next.command.name === "WaitBeforeSlowStartHint")
			s.resolve(WaitBeforeSlowStartHint, waited(-1));
		else s.resolve(SavePreferences, Message.CompletedSavePreferences());
	}
	return s;
};
/** The Model after these messages, from this one, with what each leaves pending settled. */
const run = (from: Model, ...messages: Message[]): Model =>
	messages.reduce((s, message) => settle(s.send(message)), at(from)).model;
/** The cursor after one message from this Model: its `.model`, `.pending` and `.subscriptions`. */
const after = (from: Model, message: Message): Cursor => at(from).send(message);
const listening: Model = run(off, host(HostEvent.PressedPower()), opened());
/** Listening to the host's own input (the Practice Amp's), on automatic. */
const listeningToHost: Model = run(off, host(HostEvent.PressedPower()), opened("host", ""));
/** Whether the Model asks for the input: its Subscription is running. */
const isInputKey = (key: string) => key.startsWith("input:");
const holdsInput = (model: Model) => at(model).subscriptions.some(isInputKey);
/** The key of the input's Subscription as it runs now: it carries the start's number and the input chosen. */
const inputKey = (s: Cursor) => s.subscriptions.find(isInputKey) ?? "input";
const starting = (attempt: number, isSlow = false) => TunerState.Starting({ attempt, isSlow });
/** The pending Commands, by name and arguments. */
const named = (s: Cursor) =>
	s.pending.map(({ command }) => ({ name: command.name, args: command.args }));
const timerFor = (attempt: number) => [{ name: "WaitBeforeSlowStartHint", args: { attempt } }];
/** A Story with the end check: nothing may be left pending or unacknowledged when it ends. */
const story = (steps: (s: Cursor) => void, from: Model = off) =>
	Effect.runSync(
		Effect.scoped(
			Effect.map(Story.make(TunerLogic, flags), (s) => steps(s.given(from) as unknown as Cursor)),
		),
	);
const timerSetAside = (s: Cursor) => s.resolve(WaitBeforeSlowStartHint, waited(-1));

describe("the tuner machine", () => {
	describe("its first Model", () => {
		test("draws what the server draws, with the saved tuning and A4", () => {
			expect(toSnapshot(off)).toEqual(offSnapshot(DEFAULT_TUNER_PREFERENCES));
			const saved = { tuningId: "banjo-open-g", a4: 442, input: scarlett };
			expect(toSnapshot(begin({ ...flags, ...saved }).model)).toEqual(offSnapshot(saved));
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
				[{ _tag: "ChoseInput", inputId: "interface-1" }],
				[{ _tag: "ChoseInput", inputId: null }, press],
				[press, { _tag: "ChoseInput", inputId: "interface-1" }],
			];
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
			// The readings are keyed by the floor: a new tuning while listening restarts them, not the input.
			const keys = at(listening).send(
				host(HostEvent.ChoseTuning({ tuningId: "bass-5" })),
			).subscriptions;
			expect(keys.some(isInputKey)).toBe(true);
			expect(keys.find((key) => key.startsWith("readings"))).not.toBe(
				at(listening).subscriptions.find((key) => key.startsWith("readings")),
			);
		});

		test("is off and asks for no input; with autostart it starts at once", () => {
			expect(off.tuner).toEqual(TunerState.Off());
			expect(holdsInput(off)).toBe(false);
			const autostarted = begin({ ...flags, autostart: true });
			expect(autostarted.model.tuner).toEqual(starting(1));
			expect(named(autostarted)).toEqual(timerFor(1));
			expect(autostarted.subscriptions).toEqual(["input:1,null"]);
		});
	});

	describe("On / Off", () => {
		test("starts it, is ignored while starting, and switches a listening tuner off by hand", () => {
			story((s) => {
				s.send(host(HostEvent.PressedPower()));
				expect(toSnapshot(s.model)).toMatchObject({ starting: true, running: false });
				expect(s.subscriptions).toEqual(["input:1,null"]);
				s.expectExact(WaitBeforeSlowStartHint.make({ attempt: 1 }));
				timerSetAside(s);
				s.send(host(HostEvent.PressedPower()));
				expect(s.model.tuner).toEqual(starting(1));
				s.expectNone();
				s.subscription(inputKey(s), opened());
				expect(toSnapshot(s.model)).toMatchObject({ starting: false, running: true });
				s.send(host(HostEvent.PressedPower()));
				expect(s.model.tuner).toEqual(TunerState.Off());
				expect(s.model.isManuallyOff).toBe(true);
				expect(s.subscriptions).toEqual([]);
				s.expectNone();
			});
		});

		test("a failed start shows its sentence and stays off; the next press clears it and tries again", () => {
			story((s) => {
				s.send(host(HostEvent.PressedPower()));
				timerSetAside(s);
				s.subscription(
					inputKey(s),
					Message.FailedAcquireInput({ reason: "Requested device not found" }),
				);
				expect(toSnapshot(s.model)).toMatchObject({
					error: "Requested device not found",
					running: false,
					starting: false,
				});
				expect(s.subscriptions).toEqual([]);
				s.send(host(HostEvent.PressedPower()));
				expect(toSnapshot(s.model)).toMatchObject({ starting: true, error: null });
				s.expectExact(WaitBeforeSlowStartHint.make({ attempt: 2 }));
				timerSetAside(s);
			});
		});
	});

	describe("the host's start() and stop()", () => {
		test("start() starts an idle tuner and changes nothing for one starting or listening", () => {
			const started = after(off, host(HostEvent.RequestedStart())).model;
			expect(started.tuner).toEqual(starting(1));
			expect(after(started, host(HostEvent.RequestedStart())).model).toBe(started);
			expect(after(listening, host(HostEvent.RequestedStart())).model).toBe(listening);
		});

		test("stop() is not a manual off, so the pointer can start it again; stop(true) is", () => {
			story((s) => {
				s.send(host(HostEvent.RequestedStart()));
				timerSetAside(s);
				s.subscription(inputKey(s), opened());
				s.send(host(HostEvent.RequestedStop({ isManual: false })));
				expect(s.model.tuner).toEqual(TunerState.Off());
				expect(s.model.isManuallyOff).toBe(false);
				s.send(host(HostEvent.EnteredPage()));
				expect(s.model.tuner).toEqual(starting(2));
				timerSetAside(s);
				s.send(host(HostEvent.RequestedStop({ isManual: true })));
				s.send(host(HostEvent.EnteredPage()));
				expect(s.model.tuner).toEqual(TunerState.Off());
			}, hovering);
		});

		test("DIFFERENCE: stop() while starting wins; an input that opens afterwards is not listened to", () => {
			// Tuner.svelte went on to open the microphone and listen once the prompt was answered.
			// Here the input's Subscription is gone, so the runtime closes what opens.
			story((s) => {
				s.send(host(HostEvent.RequestedStart()));
				timerSetAside(s);
				s.send(host(HostEvent.RequestedStop({ isManual: false })));
				expect(s.model.tuner).toEqual(TunerState.Off());
				expect(s.subscriptions).toEqual([]);
				// The Subscription has ended, so its message can only arrive late: it changes nothing.
				expect(() => s.subscription(inputKey(s), opened())).toThrow();
				s.send(opened());
				expect(toSnapshot(s.model).running).toBe(false);
			});
		});

		test("stop() after a failed start leaves the sentence up, as Tuner.svelte's stop() did", () => {
			const failed = run(
				off,
				host(HostEvent.PressedPower()),
				Message.FailedAcquireInput({ reason: "Requested device not found" }),
			);
			const stopped = after(failed, host(HostEvent.RequestedStop({ isManual: false }))).model;
			expect(toSnapshot(stopped).error).toBe("Requested device not found");
		});
	});

	describe("starting on hover", () => {
		test("the pointer entering the page starts it only when asked to, and never after a manual off", () => {
			expect(after(off, host(HostEvent.EnteredPage())).model).toBe(off);
			story((s) => {
				s.send(host(HostEvent.EnteredPage()));
				expect(s.model.tuner).toEqual(starting(1));
				timerSetAside(s);
				s.subscription(inputKey(s), opened());
				s.send(host(HostEvent.EnteredPage()));
				expect(toSnapshot(s.model).running).toBe(true);
				s.send(host(HostEvent.PressedPower()));
				s.send(host(HostEvent.EnteredPage()));
				expect(s.model.tuner).toEqual(TunerState.Off());
			}, hovering);
		});

		test("after a failed start the pointer tries again, unless it was switched off by hand", () => {
			const failed = run(
				hovering,
				host(HostEvent.EnteredPage()),
				Message.FailedAcquireInput({ reason: "Requested device not found" }),
			);
			expect(after(failed, host(HostEvent.EnteredPage())).model.tuner).toEqual(starting(2));
		});
	});

	describe("a microphone lost while listening", () => {
		test("switches the tuner off with a sentence that says so, and lets the input go", () => {
			story(
				(s) => {
					s.subscription("readings:40,true", Message.LostInput());
					expect(toSnapshot(s.model)).toMatchObject({
						running: false,
						starting: false,
						frequency: null,
						spoken: null,
						error: "The microphone was disconnected. Reconnect it, then switch the tuner on again.",
					});
					expect(s.subscriptions).toEqual([]);
					// Not a switch-off by hand: the pointer may try again.
					expect(s.model.isManuallyOff).toBe(false);
					s.send(host(HostEvent.PressedPower()));
					expect(toSnapshot(s.model)).toMatchObject({ starting: true, error: null });
					timerSetAside(s);
				},
				run(listening, heard(110)),
			);
		});

		test("changes nothing when the tuner is not listening", () => {
			expect(after(off, Message.LostInput()).model).toBe(off);
			const started = run(off, host(HostEvent.PressedPower()));
			expect(after(started, Message.LostInput()).model).toBe(started);
		});
	});

	describe("a start that waits", () => {
		test("says what it waits for once its own timer is up, and stops saying it when the start ends", () => {
			story((s) => {
				s.send(host(HostEvent.PressedPower()));
				expect(toSnapshot(s.model).waiting).toBe(false);
				s.resolve(WaitBeforeSlowStartHint, waited(1));
				expect(s.model.tuner).toEqual(starting(1, true));
				expect(toSnapshot(s.model)).toMatchObject({ starting: true, waiting: true });
				s.subscription(inputKey(s), opened());
				expect(toSnapshot(s.model)).toMatchObject({ running: true, waiting: false });
			});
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
				opened(),
				host(HostEvent.PressedPower()),
				host(HostEvent.PressedPower()),
			);
			expect(second.tuner).toEqual(starting(2));
			expect(after(second, waited(1)).model).toBe(second);
			expect(after(second, waited(2)).model.tuner).toEqual(starting(2, true));
			// A timer in any other state changes nothing.
			expect(after(off, waited(1)).model).toBe(off);
			expect(after(listening, waited(1)).model).toBe(listening);
			// Each way of starting returns the timer for its attempt.
			after(second, Message.FailedAcquireInput({ reason: "No." })).expectNone();
			expect(named(after(off, host(HostEvent.RequestedStart())))).toEqual(timerFor(1));
			expect(named(after(hovering, host(HostEvent.EnteredPage())))).toEqual(timerFor(1));
		});
	});

	describe("the readings", () => {
		test("the needle jumps to a new note and settles on the same one", () => {
			story((s) => {
				// 112 Hz is A2 +31 cents: more than 30 from a needle at rest, so it snaps.
				s.subscription("readings:40,true", heard(112));
				expect(toSnapshot(s.model).needle).toBeCloseTo(31.2, 1);
				// 111.5 Hz is A2 +23.4 cents, within 30 of the needle: it moves 35% of the way there.
				s.subscription("readings:40,true", heard(111.5));
				expect(toSnapshot(s.model).needle).toBeCloseTo(28.5, 1);
				// 110 Hz is A2 itself, 28.5 from the needle: still settling.
				s.subscription("readings:40,true", heard(110));
				expect(toSnapshot(s.model).needle).toBeCloseTo(18.5, 1);
			}, listening);
		});

		test("the needle reads against the chosen A4", () => {
			// 430 Hz is A4 -47.7 cents against 442 (against 440 it would be -39.8): far enough to snap.
			const at442 = run(listening, host(HostEvent.TypedA4({ a4: 442 })), heard(430));
			expect(toSnapshot(at442).needle).toBeCloseTo(-47.7, 0);
		});

		test("silence holds the last note for twelve readings while the level follows, then clears it", () => {
			const held = run(listening, heard(110), ...Array.from({ length: 12 }, () => silence(0.005)));
			expect(toSnapshot(held)).toMatchObject({ frequency: 110, needle: 0, level: 0.005 });
			const cleared = after(held, silence()).model;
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
			expect(after(off, heard(110)).model).toBe(off);
			const starting = run(off, host(HostEvent.PressedPower()));
			expect(after(starting, heard(110)).model).toBe(starting);
		});

		test("switching off forgets the reading, so the next start begins at rest", () => {
			const restarted = run(
				listening,
				heard(112),
				host(HostEvent.RequestedStop({ isManual: false })),
				host(HostEvent.RequestedStart()),
				opened(),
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
			story((s) => {
				s.send(host(HostEvent.ChoseTuning({ tuningId: "mandolin" })));
				expect(toSnapshot(s.model).tuningId).toBe("mandolin");
				s.expectExact(SavePreferences.make({ tuningId: "mandolin", a4: 440, input: null }));
				s.resolve(SavePreferences, Message.CompletedSavePreferences());
			});
		});

		test("A4 follows the field as it is typed, and is saved only when the field is committed", () => {
			story((s) => {
				s.send(host(HostEvent.TypedA4({ a4: 44 })));
				s.send(host(HostEvent.TypedA4({ a4: 442 })));
				expect(toSnapshot(s.model).a4).toBe(442);
				s.expectNone();
				s.send(host(HostEvent.CommittedA4()));
				s.expectExact(SavePreferences.make({ tuningId: "standard", a4: 442, input: null }));
				s.resolve(SavePreferences, Message.CompletedSavePreferences());
			});
		});

		test("DIFFERENCE: an empty A4 field keeps the last A4, and committing it saves that A4", () => {
			// Tuner.svelte took the empty field as A4 = null: every string read 0.00 Hz, and the
			// commit saved {"a4":null}, which the next visit replaced with 440.
			story((s) => {
				s.send(host(HostEvent.TypedA4({ a4: 443 })));
				s.send(host(HostEvent.TypedA4({ a4: null })));
				expect(toSnapshot(s.model).a4).toBe(443);
				s.send(host(HostEvent.CommittedA4()));
				s.expectExact(SavePreferences.make({ tuningId: "standard", a4: 443, input: null }));
				s.resolve(SavePreferences, Message.CompletedSavePreferences());
			});
		});
	});

	describe("the input", () => {
		test("with none chosen by hand a start asks for automatic; with one chosen, for that device", () => {
			expect(toSnapshot(off)).toMatchObject({ input: null, inputs: [], hearing: null });
			expect(after(off, host(HostEvent.PressedPower())).subscriptions).toEqual(["input:1,null"]);
			const saved = begin({ ...flags, input: scarlett });
			expect(toSnapshot(saved.model).input).toEqual(scarlett);
			expect(saved.send(host(HostEvent.PressedPower())).subscriptions).toEqual([
				'input:1,"interface-1"',
			]);
		});

		test("once open, the tuner says what it hears: a microphone by its name, or the host's own input", () => {
			expect(toSnapshot(listening).hearing).toEqual({
				source: "microphone",
				label: "Built-in Microphone",
			});
			expect(toSnapshot(listeningToHost).hearing).toEqual({ source: "host", label: "" });
			const stopped = run(listening, host(HostEvent.PressedPower()));
			expect(toSnapshot(stopped).hearing).toBeNull();
		});

		test("the browser's inputs are listed while it listens, and the list is kept when it is switched off", () => {
			expect(at(off).subscriptions).not.toContain("inputs");
			expect(at(listening).subscriptions).toContain("inputs");
			const withList = run(listening, listed);
			expect(toSnapshot(withList).inputs).toEqual([builtIn, scarlett]);
			const stopped = run(withList, host(HostEvent.PressedPower()));
			expect(toSnapshot(stopped).inputs).toEqual([builtIn, scarlett]);
			expect(at(stopped).subscriptions).toEqual([]);
		});

		test("choosing an input while listening saves it with its name and starts again on it", () => {
			story(
				(s) => {
					s.send(chose("interface-1"));
					expect(s.model.tuner).toEqual(starting(2));
					expect(toSnapshot(s.model).input).toEqual(scarlett);
					expect(s.subscriptions).toEqual(['input:2,"interface-1"']);
					expect(named(s)).toEqual([
						...timerFor(2),
						{
							name: "SavePreferences",
							args: { tuningId: "standard", a4: 440, input: scarlett },
						},
					]);
					s.resolve(SavePreferences, Message.CompletedSavePreferences());
					timerSetAside(s);
					s.subscription(inputKey(s), opened("microphone", "Scarlett 2i2"));
					expect(toSnapshot(s.model).hearing).toEqual({
						source: "microphone",
						label: "Scarlett 2i2",
					});
				},
				run(listening, listed),
			);
		});

		test("choosing automatic again forgets the device and starts again on whatever automatic gives", () => {
			const chosen = run(
				listening,
				listed,
				chose("interface-1"),
				opened("microphone", "Scarlett 2i2"),
			);
			const back = after(chosen, chose(null));
			expect(toSnapshot(back.model).input).toBeNull();
			expect(back.model.tuner).toEqual(starting(3));
			expect(back.subscriptions).toEqual(["input:3,null"]);
		});

		test("choosing the input it already has changes nothing and starts nothing", () => {
			expect(after(listening, chose(null)).model).toBe(listening);
			const chosen = run(
				listening,
				listed,
				chose("interface-1"),
				opened("microphone", "Scarlett 2i2"),
			);
			expect(after(chosen, chose("interface-1")).model).toBe(chosen);
		});

		test("choosing an input while off only saves it: no microphone is opened by the choice", () => {
			story(
				(s) => {
					s.send(chose("interface-1"));
					expect(s.model.tuner).toEqual(TunerState.Off());
					expect(s.subscriptions).toEqual([]);
					s.expectExact(SavePreferences.make({ tuningId: "standard", a4: 440, input: scarlett }));
					s.resolve(SavePreferences, Message.CompletedSavePreferences());
				},
				run(listening, listed, host(HostEvent.PressedPower())),
			);
		});

		test("after a start that failed, choosing another input is the next try", () => {
			const failed = run(
				begin({ ...flags, input: scarlett }).model,
				host(HostEvent.PressedPower()),
				Message.FailedAcquireInput({ reason: "The chosen input is not connected." }),
			);
			const next = after(failed, chose(null));
			expect(next.model.tuner).toEqual(starting(2));
			expect(next.subscriptions).toEqual(["input:2,null"]);
		});

		test("an input the list does not have is kept by its id, with the name it was saved with or none", () => {
			const saved = begin({ ...flags, input: scarlett }).model;
			expect(toSnapshot(run(saved, chose("unlisted"))).input).toEqual({
				id: "unlisted",
				label: "",
			});
			// A list that no longer has the chosen input leaves the choice, and its name, alone.
			expect(toSnapshot(run(saved, Message.ListedInputs({ inputs: [builtIn] }))).input).toEqual(
				scarlett,
			);
		});

		test("on automatic, the host offering its own input while a microphone is open moves the tuner to it", () => {
			const moved = after(listening, offeredNow(true));
			expect(moved.model.tuner).toEqual(starting(2));
			expect(moved.subscriptions).toEqual(["input:2,null"]);
			expect(named(moved)).toEqual(timerFor(2));
			// Already on the host's input: nothing to move to.
			expect(after(listeningToHost, offeredNow(true)).model).toBe(listeningToHost);
		});

		test("on automatic, the host withdrawing its input switches the tuner off, and not by hand: no microphone is opened unasked", () => {
			const withdrawn = after(listeningToHost, offeredNow(false));
			expect(withdrawn.model.tuner).toEqual(TunerState.Off());
			expect(withdrawn.model.isManuallyOff).toBe(false);
			expect(withdrawn.subscriptions).toEqual([]);
			// Listening to a microphone, there was nothing of the host's to lose.
			expect(after(listening, offeredNow(false)).model).toBe(listening);
		});

		test("with an input chosen by hand, or when not listening, what the host offers changes nothing", () => {
			const chosen = run(
				listening,
				listed,
				chose("interface-1"),
				opened("microphone", "Scarlett 2i2"),
			);
			expect(after(chosen, offeredNow(true)).model).toBe(chosen);
			expect(after(off, offeredNow(true)).model).toBe(off);
			const startingNow = after(off, host(HostEvent.PressedPower())).model;
			expect(run(startingNow, offeredNow(true))).toEqual(startingNow);
		});

		test("the readings watch what the host offers only on automatic: choosing a device starts them again without the watch", () => {
			const readingsKey = (model: Model) =>
				at(model).subscriptions.find((key) => key.startsWith("readings"));
			expect(readingsKey(listening)).toBe("readings:40,true");
			const chosen = run(
				listening,
				listed,
				chose("interface-1"),
				opened("microphone", "Scarlett 2i2"),
			);
			expect(readingsKey(chosen)).toBe("readings:40,false");
		});
	});

	// Each walks thousands of states: about a second alone, and once past the default five in a full run on a busy
	// machine (2026-12-11), as a timeout and not a wrong answer.
	describe("every order of what can happen (Story.explore)", { timeout: 20_000 }, () => {
		const moves = {
			messages: [
				host(HostEvent.PressedPower()),
				host(HostEvent.RequestedStart()),
				host(HostEvent.RequestedStop({ isManual: false })),
				host(HostEvent.RequestedStop({ isManual: true })),
				host(HostEvent.EnteredPage()),
				opened(),
				Message.FailedAcquireInput({ reason: "No." }),
				Message.LostInput(),
				heard(110),
			],
			commands: [
				[
					WaitBeforeSlowStartHint,
					{ success: ({ attempt }: { attempt: number }) => [waited(attempt)] },
				],
				[SavePreferences, { success: () => [Message.CompletedSavePreferences()] }],
			],
		} as const;
		/** The same with the input's own moves: more of them, so explored less deep. */
		const inputMoves = {
			...moves,
			messages: [
				...moves.messages,
				opened("host", ""),
				listed,
				chose("interface-1"),
				chose(null),
				offeredNow(true),
				offeredNow(false),
			],
		} as const;
		const explorations = [
			{ ...moves, depth: 8 },
			{ ...inputMoves, depth: 5 },
		];
		const starts: Flags[] = [
			flags,
			{ ...flags, startOnHover: true },
			{ ...flags, autostart: true },
		];

		test("the input is wanted exactly while starting or listening", () => {
			for (const from of starts)
				for (const exploration of explorations) {
					const explored = Story.explore(TunerLogic, from, {
						...exploration,
						invariant: (current) =>
							current.subscriptions().some(isInputKey) ===
							(current.model.tuner._tag === "Starting" || current.model.tuner._tag === "Listening"),
					});
					expect(explored.states).toBeGreaterThan(300);
				}
		});

		test("only a press, start() or a permitted hover ever asks for the input", () => {
			const asks = (before: Model, message: Message): boolean =>
				message._tag === "ReceivedHostEvent" &&
				(message.event._tag === "PressedPower" ||
					message.event._tag === "RequestedStart" ||
					(message.event._tag === "EnteredPage" && before.startsOnHover && !before.isManuallyOff) ||
					// Choosing another input is the way out of a start that failed on the one chosen.
					(message.event._tag === "ChoseInput" && before.tuner._tag === "Failed"));
			for (const from of starts)
				for (const exploration of explorations)
					Story.explore(TunerLogic, from, {
						...exploration,
						transition: ({ before, message, after }) =>
							wantsInput(before) || !wantsInput(after) || asks(before, message),
					});
		});
	});
});
