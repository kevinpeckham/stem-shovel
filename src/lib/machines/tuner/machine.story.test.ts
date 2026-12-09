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
const listening: Model = run(off, host(HostEvent.PressedPower()), Message.SucceededAcquireInput());
/** Whether the Model asks for the input: its Subscription is running. */
const holdsInput = (model: Model) => at(model).subscriptions.includes("input");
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
			const saved = { tuningId: "banjo-open-g", a4: 442 };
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
			expect(keys).toContain("input");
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
			expect(autostarted.subscriptions).toContain("input");
		});
	});

	describe("On / Off", () => {
		test("starts it, is ignored while starting, and switches a listening tuner off by hand", () => {
			story((s) => {
				s.send(host(HostEvent.PressedPower()));
				expect(toSnapshot(s.model)).toMatchObject({ starting: true, running: false });
				expect(s.subscriptions).toEqual(["input"]);
				s.expectExact(WaitBeforeSlowStartHint.make({ attempt: 1 }));
				timerSetAside(s);
				s.send(host(HostEvent.PressedPower()));
				expect(s.model.tuner).toEqual(starting(1));
				s.expectNone();
				s.subscription("input", Message.SucceededAcquireInput());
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
					"input",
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
				s.subscription("input", Message.SucceededAcquireInput());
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
				expect(() => s.subscription("input", Message.SucceededAcquireInput())).toThrow();
				s.send(Message.SucceededAcquireInput());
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
				s.subscription("input", Message.SucceededAcquireInput());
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
					s.subscription("readings:40", Message.LostInput());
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
				s.subscription("input", Message.SucceededAcquireInput());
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
				Message.SucceededAcquireInput(),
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
				s.subscription("readings:40", heard(112));
				expect(toSnapshot(s.model).needle).toBeCloseTo(31.2, 1);
				// 111.5 Hz is A2 +23.4 cents, within 30 of the needle: it moves 35% of the way there.
				s.subscription("readings:40", heard(111.5));
				expect(toSnapshot(s.model).needle).toBeCloseTo(28.5, 1);
				// 110 Hz is A2 itself, 28.5 from the needle: still settling.
				s.subscription("readings:40", heard(110));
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
			story((s) => {
				s.send(host(HostEvent.ChoseTuning({ tuningId: "mandolin" })));
				expect(toSnapshot(s.model).tuningId).toBe("mandolin");
				s.expectExact(SavePreferences.make({ tuningId: "mandolin", a4: 440 }));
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
				s.expectExact(SavePreferences.make({ tuningId: "standard", a4: 442 }));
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
				s.expectExact(SavePreferences.make({ tuningId: "standard", a4: 443 }));
				s.resolve(SavePreferences, Message.CompletedSavePreferences());
			});
		});
	});

	describe("every order of what can happen (Story.explore)", () => {
		const moves = {
			messages: [
				host(HostEvent.PressedPower()),
				host(HostEvent.RequestedStart()),
				host(HostEvent.RequestedStop({ isManual: false })),
				host(HostEvent.RequestedStop({ isManual: true })),
				host(HostEvent.EnteredPage()),
				Message.SucceededAcquireInput(),
				Message.FailedAcquireInput({ reason: "No." }),
				Message.LostInput(),
				heard(110),
			],
			commands: [
				[
					WaitBeforeSlowStartHint,
					{ success: ({ attempt }: { attempt: number }) => [waited(attempt)] },
				],
			],
		} as const;
		const starts: Flags[] = [
			flags,
			{ ...flags, startOnHover: true },
			{ ...flags, autostart: true },
		];

		test("the input is wanted exactly while starting or listening", () => {
			for (const from of starts) {
				const explored = Story.explore(TunerLogic, from, {
					...moves,
					invariant: (current) =>
						current.subscriptions().includes("input") ===
						(current.model.tuner._tag === "Starting" || current.model.tuner._tag === "Listening"),
					depth: 8,
				});
				expect(explored.states).toBeGreaterThan(300);
			}
		});

		test("only a press, start() or a permitted hover ever asks for the input", () => {
			const asks = (before: Model, message: Message): boolean =>
				message._tag === "ReceivedHostEvent" &&
				(message.event._tag === "PressedPower" ||
					message.event._tag === "RequestedStart" ||
					(message.event._tag === "EnteredPage" && before.startsOnHover && !before.isManuallyOff));
			for (const from of starts) {
				Story.explore(TunerLogic, from, {
					...moves,
					transition: ({ before, message, after }) =>
						wantsInput(before) || !wantsInput(after) || asks(before, message),
					depth: 8,
				});
			}
		});
	});
});
