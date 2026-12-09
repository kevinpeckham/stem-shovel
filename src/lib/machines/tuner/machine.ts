import { Duration, Effect, Option, Schema, Stream } from "effect";
import { Command, Component, Subscription, UiSchema } from "effect/ui";
import { noteFromFrequency } from "#lib/audio/pitch.js";
import { type TraceUpdate, defineMachine, untraced } from "#lib/machines/defineMachine.js";
import { TUNINGS } from "#lib/constants/tunings.js";
import { intonationOf } from "#lib/utils/intonationOf.js";
import { tunerFloorHz } from "#lib/utils/tunerFloorHz.js";
import { saveTunerPreferences } from "#lib/utils/tunerPreferences.js";
import {
	LOST,
	TunerInput,
	type TunerLive,
	hasEnded,
	makeReadBuffer,
	readInput,
	tunerInputLayer,
} from "./input.js";

/**
 * The tuner's state and every decision about it: Tuner.svelte's behavior
 * as a Model, Messages and one pure `update`, with no view: an Effect UI
 * component's logic (`Component.define(...).logic(...)`). TunerMachine.svelte
 * draws its Snapshot and sends it what the person did (HostEvent); the
 * bridge (../createMachine.svelte.ts) loads it in the browser.
 */

// CONSTANT

/** A reading more than this many cents from the needle is a new note: the needle jumps to it. */
const NEEDLE_SNAP_CENTS = 30;
/** Otherwise the needle moves this fraction of the way to each reading. */
const NEEDLE_SETTLE_RATIO = 0.35;
/** Readings in a row with no pitch before the display clears (about 0.6 s). */
const QUIET_READINGS_HELD = 12;
const READING_INTERVAL = Duration.millis(50);
/**
 * Readings in a row (0.3 s) a note and its state must be on the screen before a screen reader
 * is told: a string at the edge of in tune flips within a few readings, and the first readings
 * after a pluck are unsteady (OK Tuner's FINDINGS, "The tuner says the note and which way it is off").
 */
const ANNOUNCEMENT_HOLD_READINGS = 7;
/**
 * A start still waiting after this long says what it waits for (the permission prompt, most
 * often): a start that needs no prompt is well under it (about 0.1 s in headless Chrome).
 */
const SLOW_START_DELAY = Duration.millis(1200);

// MODEL

/** What a screen reader is told: a note and which way it is off. */
const Announcement = Schema.Struct({
	midi: Schema.Number,
	intonation: Schema.Literals(["flat", "in tune", "sharp"]),
});
type Announcement = typeof Announcement.Type;

/** What is spoken now, what the screen showed at the last reading, and for how many readings in a row. */
const Announcer = Schema.Struct({
	maybeSpoken: Schema.Option(Announcement),
	maybeCandidate: Schema.Option(Announcement),
	heldReadings: Schema.Number,
});
type Announcer = typeof Announcer.Type;

/** An audio input as the browser lists it (utils/tunerPreferences' TunerInputDevice). */
const InputDevice = Schema.Struct({ id: Schema.String, label: Schema.String });
type InputDevice = typeof InputDevice.Type;

/** What an open input is: the host's own (the Practice Amp's), or a microphone. */
const InputSource = Schema.Literals(["host", "microphone"]);

const SILENT: Announcer = {
	maybeSpoken: Option.none(),
	maybeCandidate: Option.none(),
	heldReadings: 0,
};

export const TunerState = UiSchema.TaggedEnum({
	Off: {},
	/**
	 * Between asking for the input and having it: the permission prompt and the audio context can
	 * take a while on a phone. `attempt` numbers the start, so the timer of an earlier one cannot
	 * mark this one slow; `isSlow` is set once it has lasted SLOW_START_DELAY.
	 */
	Starting: { attempt: Schema.Number, isSlow: Schema.Boolean },
	Listening: {
		level: Schema.Number,
		maybeFrequency: Schema.Option(Schema.Number),
		needle: Schema.Number,
		quietReadings: Schema.Number,
		announcer: Announcer,
		/** What is open, and for a microphone the name the browser gives it. */
		source: InputSource,
		sourceLabel: Schema.String,
	},
	Failed: { reason: Schema.String },
});
type TunerState = typeof TunerState.Type;
type Listening = Extract<TunerState, { _tag: "Listening" }>;

const Model = Schema.Struct({
	tuner: TunerState,
	tuningId: Schema.String,
	/** The last A4 the field held: an empty field keeps it. */
	a4: Schema.Number,
	/** The person switched it off: the pointer entering the page does not start it again. */
	isManuallyOff: Schema.Boolean,
	startsOnHover: Schema.Boolean,
	/** How many times the tuner has been started: the number of the latest attempt. */
	startCount: Schema.Number,
	/**
	 * The input chosen by hand, with its name. None is automatic: the host's own input while
	 * it offers one (the Practice Amp, on), the browser's default microphone otherwise. Null
	 * and not an Option: Story.explore cannot merge two records that hold an Option, and one
	 * in every Model made each state it reached a new one (FINDINGS.md).
	 */
	input: Schema.NullOr(InputDevice),
	/** The audio inputs the browser has listed: none until it has allowed one, and kept when the tuner is switched off. */
	inputs: Schema.Array(InputDevice),
});
export type Model = typeof Model.Type;

// HOST: what goes out, what comes in

/** What TunerMachine.svelte draws from: Tuner.svelte's own state variables, as plain data. */
const Snapshot = Schema.Struct({
	running: Schema.Boolean,
	starting: Schema.Boolean,
	error: Schema.NullOr(Schema.String),
	level: Schema.Number,
	frequency: Schema.NullOr(Schema.Number),
	needle: Schema.Number,
	tuningId: Schema.String,
	a4: Schema.Number,
	/** What the polite live region says: a note and which way it is off, once it has held; null for nothing. */
	spoken: Schema.NullOr(Announcement),
	/** A start that has lasted long enough to say what it waits for. */
	waiting: Schema.Boolean,
	/** The input chosen by hand; null for automatic. */
	input: Schema.NullOr(InputDevice),
	/** The inputs to choose from, as far as the browser has listed them. */
	inputs: Schema.Array(InputDevice),
	/** What is listened to now: the host's own input, or a microphone and its name; null when not listening. */
	hearing: Schema.NullOr(Schema.Struct({ source: InputSource, label: Schema.String })),
});
export type Snapshot = typeof Snapshot.Type;

export const HostEvent = UiSchema.TaggedEnum({
	/** The On / Off button. */
	PressedPower: {},
	/** The host's `start()`. */
	RequestedStart: {},
	/** The host's `stop()`; `isManual` is its "manually stopped" argument. */
	RequestedStop: { isManual: Schema.Boolean },
	/** The pointer entered the page (sent only where the tuner starts on hover). */
	EnteredPage: {},
	ChoseTuning: { tuningId: Schema.String },
	/** The A4 field as typed: null while it is empty. */
	TypedA4: { a4: Schema.NullOr(Schema.Number) },
	/** The A4 field was committed (its `change` event). */
	CommittedA4: {},
	/** The Input menu: a device's id, or null for automatic. */
	ChoseInput: { inputId: Schema.NullOr(Schema.String) },
});
export type HostEvent = typeof HostEvent.Type;

const Flags = Schema.Struct({
	autostart: Schema.Boolean,
	startOnHover: Schema.Boolean,
	tuningId: Schema.String,
	a4: Schema.Number,
	/** The saved input chosen by hand, or null. */
	input: Schema.NullOr(InputDevice),
});
export type Flags = typeof Flags.Type;

const whenListening = <A>(tuner: TunerState, listening: (state: Listening) => A, otherwise: A): A =>
	tuner._tag === "Listening" ? listening(tuner) : otherwise;

export const toSnapshot = (model: Model): Snapshot => ({
	running: model.tuner._tag === "Listening",
	starting: model.tuner._tag === "Starting",
	error: model.tuner._tag === "Failed" ? model.tuner.reason : null,
	level: whenListening(model.tuner, (state) => state.level, 0),
	frequency: whenListening(model.tuner, (state) => Option.getOrNull(state.maybeFrequency), null),
	needle: whenListening(model.tuner, (state) => state.needle, 0),
	tuningId: model.tuningId,
	a4: model.a4,
	spoken: whenListening(
		model.tuner,
		(state) => Option.getOrNull(state.announcer.maybeSpoken),
		null,
	),
	waiting: model.tuner._tag === "Starting" && model.tuner.isSlow,
	input: model.input,
	inputs: model.inputs,
	hearing: whenListening(
		model.tuner,
		(state) => ({ source: state.source, label: state.sourceLabel }),
		null,
	),
});

// MESSAGE

export const Message = UiSchema.TaggedEnum({
	ReceivedHostEvent: { event: HostEvent },
	/** The input is open: which kind, and a microphone's name. */
	SucceededAcquireInput: { source: InputSource, label: Schema.String },
	FailedAcquireInput: { reason: Schema.String },
	MeasuredInput: { level: Schema.Number, maybeFrequency: Schema.Option(Schema.Number) },
	/** The open microphone's tracks have all ended: unplugged, or its permission taken back. */
	LostInput: {},
	CompletedSavePreferences: {},
	/** The wait of start `attempt` is over. */
	CompletedWaitBeforeSlowStartHint: { attempt: Schema.Number },
	/** The browser's audio inputs, as listed now. */
	ListedInputs: { inputs: Schema.Array(InputDevice) },
	/** On automatic, what is open is no longer what automatic gives: the host began to offer its own input, or stopped. */
	ChangedOfferedInput: { isOffered: Schema.Boolean },
});
export type Message = typeof Message.Type;

/**
 * The component: its props are the flags. `restore: false`: nothing may start it again from a
 * saved Model (a restored Listening would open the microphone with no press).
 */
const Tuner = Component.define({
	name: "Tuner",
	props: Flags,
	model: Model,
	message: Message,
	restore: false,
});

type Update = Component.Update<Model, Message, never, Flags>;
/** What `update` returns: the Model as it is, or a step (a new Model, Commands to run). */
type UpdateReturn = Model | Component.Step<Model, Message, never>;

// COMMAND

/** Waits SLOW_START_DELAY, then reports for its attempt (named for the wait, not for the hint that may follow). */
export const WaitBeforeSlowStartHint = Command.make(
	"WaitBeforeSlowStartHint",
	{ args: { attempt: Schema.Number } },
	({ attempt }) =>
		Effect.sleep(SLOW_START_DELAY).pipe(
			Effect.as(Message.CompletedWaitBeforeSlowStartHint({ attempt })),
		),
);

/** A new start: the next attempt, and its timer. */
const startAttempt = (model: Model) => {
	const attempt = model.startCount + 1;
	return {
		model: {
			...model,
			startCount: attempt,
			tuner: TunerState.Starting({ attempt, isSlow: false }),
		},
		timer: WaitBeforeSlowStartHint.make({ attempt }),
	};
};

// INIT

/** The first Model for these flags, before any start. */
const firstModel = (flags: Flags): Model => ({
	tuner: TunerState.Off(),
	tuningId: flags.tuningId,
	a4: flags.a4,
	isManuallyOff: false,
	startsOnHover: flags.startOnHover,
	startCount: 0,
	input: flags.input,
	inputs: [],
});

const init = ($: Component.Init<Model, Message, never, Flags>) => {
	if (!$.props.autostart) return $.set(firstModel($.props));
	const started = startAttempt(firstModel($.props));
	return $.set(started.model).run(started.timer);
};

/** The same key and format as Tuner.svelte (src/lib/utils/tunerPreferences.ts). */
export const SavePreferences = Command.make(
	"SavePreferences",
	{
		args: { tuningId: Schema.String, a4: Schema.Number, input: Schema.NullOr(InputDevice) },
	},
	(preferences) =>
		Effect.sync(() => saveTunerPreferences(preferences)).pipe(
			Effect.as(Message.CompletedSavePreferences()),
			Effect.catchCause(() => Effect.succeed(Message.CompletedSavePreferences())),
		),
);

// UPDATE

const withTuner = (model: Model, tuner: TunerState): Model => ({ ...model, tuner });

const start = ($: Update): UpdateReturn =>
	$.model.tuner._tag === "Off" || $.model.tuner._tag === "Failed"
		? (({ model, timer }) => $.set(model).run(timer))(startAttempt($.model))
		: $.model;

const isSameAnnouncement = (first: Announcement, second: Announcement): boolean =>
	first.midi === second.midi && first.intonation === second.intonation;

/**
 * The announcer after one more reading, given what the screen now shows: an empty screen
 * empties the region (which a screen reader does not read out), and a note and state is
 * spoken once it has been shown for ANNOUNCEMENT_HOLD_READINGS readings in a row.
 */
const stepAnnouncer = (announcer: Announcer, maybeShown: Option.Option<Announcement>): Announcer =>
	Option.match(maybeShown, {
		onNone: () => SILENT,
		onSome: (shown) => {
			const isCandidateAgain = Option.exists(announcer.maybeCandidate, (candidate) =>
				isSameAnnouncement(candidate, shown),
			);
			const heldReadings = isCandidateAgain
				? Math.min(announcer.heldReadings + 1, ANNOUNCEMENT_HOLD_READINGS)
				: 1;
			return {
				maybeSpoken:
					heldReadings >= ANNOUNCEMENT_HOLD_READINGS ? Option.some(shown) : announcer.maybeSpoken,
				maybeCandidate: Option.some(shown),
				heldReadings,
			};
		},
	});

/** The same listening state after a reading, with the announcer stepped on what the screen then shows. */
const listeningTo = (
	listening: Listening,
	a4: number,
	reading: Pick<Listening, "level" | "maybeFrequency" | "needle" | "quietReadings">,
): TunerState =>
	TunerState.Listening({
		...reading,
		source: listening.source,
		sourceLabel: listening.sourceLabel,
		announcer: stepAnnouncer(
			listening.announcer,
			Option.map(reading.maybeFrequency, (frequency) => ({
				midi: noteFromFrequency(frequency, a4).midi,
				intonation: intonationOf(reading.needle),
			})),
		),
	});

const hear = (
	listening: Listening,
	a4: number,
	level: number,
	maybeFrequency: Option.Option<number>,
): TunerState =>
	Option.match(maybeFrequency, {
		onSome: (frequency) => {
			const cents = noteFromFrequency(frequency, a4).cents;
			const isNewNote = Math.abs(cents - listening.needle) > NEEDLE_SNAP_CENTS;
			return listeningTo(listening, a4, {
				level,
				maybeFrequency,
				needle: isNewNote
					? cents
					: listening.needle + (cents - listening.needle) * NEEDLE_SETTLE_RATIO,
				quietReadings: 0,
			});
		},
		onNone: () => {
			const quietReadings = listening.quietReadings + 1;
			const isCleared = quietReadings > QUIET_READINGS_HELD;
			return listeningTo(listening, a4, {
				level,
				maybeFrequency: isCleared ? Option.none() : listening.maybeFrequency,
				needle: isCleared ? 0 : listening.needle,
				quietReadings,
			});
		},
	});

const stop = (model: Model, isManual: boolean): Model => ({
	...model,
	// A failed start's sentence stays up, as Tuner.svelte's stop() left it.
	tuner: model.tuner._tag === "Failed" ? model.tuner : TunerState.Off(),
	isManuallyOff: model.isManuallyOff || isManual,
});

/** The save of what the Model now holds of the person's choices. */
const save = (model: Model) =>
	SavePreferences.make({
		tuningId: model.tuningId,
		a4: model.a4,
		input: model.input,
	});

/** The device of this id: as listed, else as chosen before (a saved one, not listed yet), else by its id alone. */
const deviceOf = (model: Model, inputId: string): InputDevice =>
	model.inputs.find((input) => input.id === inputId) ??
	(model.input?.id === inputId ? model.input : { id: inputId, label: "" });

/**
 * The Input menu. The choice is saved; a tuner that is on (or starting) starts again on it,
 * and one whose start failed tries again with it: after "the chosen input is not connected",
 * choosing another is the way on. An idle tuner stays off: a choice opens no microphone.
 */
const chooseInput = ($: Update, inputId: string | null): UpdateReturn => {
	const model = $.model;
	if (inputId === (model.input?.id ?? null)) {
		return model;
	}
	const chosen: Model = {
		...model,
		input: inputId === null ? null : deviceOf(model, inputId),
	};
	if (model.tuner._tag === "Off") {
		return $.set(chosen).run(save(chosen));
	}
	const started = startAttempt(chosen);
	return $.set(started.model).run(started.timer, save(chosen));
};

/**
 * What is open is not what automatic would open now. The host's input, newly offered,
 * replaces the microphone (a new start, which closes it). The host's input withdrawn
 * switches the tuner off: it opens no microphone that nobody asked for.
 */
const followHost = ($: Update, isOffered: boolean): UpdateReturn => {
	const model = $.model;
	if (model.tuner._tag !== "Listening" || model.input !== null) {
		return model;
	}
	if (isOffered && model.tuner.source === "microphone") {
		const started = startAttempt(model);
		return $.set(started.model).run(started.timer);
	}
	return !isOffered && model.tuner.source === "host" ? withTuner(model, TunerState.Off()) : model;
};

const updateFromHost = ($: Update, event: HostEvent): UpdateReturn => {
	const model = $.model;
	return HostEvent.match(event, {
		PressedPower: (): UpdateReturn =>
			TunerState.match(model.tuner, {
				Off: () => start($),
				// The button is disabled while starting.
				Starting: () => model,
				Listening: () => stop(model, true),
				Failed: () => start($),
			}),
		RequestedStart: () => start($),
		RequestedStop: ({ isManual }) => stop(model, isManual),
		EnteredPage: () => (model.startsOnHover && !model.isManuallyOff ? start($) : model),
		ChoseTuning: ({ tuningId }) => $.set({ ...model, tuningId }).run(save({ ...model, tuningId })),
		TypedA4: ({ a4 }) => (a4 === null ? model : { ...model, a4 }),
		CommittedA4: () => $.set(model).run(save(model)),
		ChoseInput: ({ inputId }) => chooseInput($, inputId),
	});
};

const update = Tuner.update({
	ReceivedHostEvent: ($, { event }) => updateFromHost($, event),
	SucceededAcquireInput: ($, { source, label }) =>
		$.model.tuner._tag === "Starting"
			? withTuner(
					$.model,
					TunerState.Listening({
						level: 0,
						maybeFrequency: Option.none(),
						needle: 0,
						quietReadings: 0,
						announcer: SILENT,
						source,
						sourceLabel: label,
					}),
				)
			: $.model,
	FailedAcquireInput: ($, { reason }) =>
		$.model.tuner._tag === "Starting" ? withTuner($.model, TunerState.Failed({ reason })) : $.model,
	MeasuredInput: ($, { level, maybeFrequency }) =>
		whenListening(
			$.model.tuner,
			(listening) => withTuner($.model, hear(listening, $.model.a4, level, maybeFrequency)),
			$.model,
		),
	// Failed holds no input, so its Subscription ends and the runtime closes what is left of the microphone.
	LostInput: ($) =>
		whenListening(
			$.model.tuner,
			() => withTuner($.model, TunerState.Failed({ reason: LOST })),
			$.model,
		),
	CompletedSavePreferences: ($) => $.model,
	// Only the start this timer belongs to, and only while it still waits.
	CompletedWaitBeforeSlowStartHint: ($, { attempt }) =>
		$.model.tuner._tag === "Starting" && $.model.tuner.attempt === attempt
			? withTuner($.model, TunerState.Starting({ attempt, isSlow: true }))
			: $.model,
	ListedInputs: ($, { inputs }) => ({ ...$.model, inputs }),
	ChangedOfferedInput: ($, { isOffered }) => followHost($, isOffered),
});

// SUBSCRIPTION

/** The input is held exactly while the tuner is starting or listening. */
export const wantsInput = (model: Model): boolean =>
	model.tuner._tag === "Starting" || model.tuner._tag === "Listening";

/** The lowest pitch searched for with the Model's tuning and A4 (utils/tunerFloorHz). */
export const floorOf = (model: Model): number =>
	tunerFloorHz(TUNINGS.find((tuning) => tuning.id === model.tuningId)?.notes ?? [], model.a4);

/**
 * The input, open for as long as this Subscription runs: its first and only element says it is
 * open (or why it could not be). A Subscription's Stream cannot fail, so a failed start is an element.
 */
const holdInput = (inputId: string | null): Stream.Stream<Message, never, TunerInput> =>
	Stream.unwrap(
		Effect.gen(function* () {
			const input = yield* TunerInput;
			const handle = yield* input.open(inputId);
			const opened = Message.SucceededAcquireInput({
				source: handle.kind === "tap" ? "host" : "microphone",
				label: handle.label,
			});
			return Stream.concat(Stream.succeed<Message>(opened), Stream.never);
		}).pipe(
			Effect.catchTag("InputError", ({ reason }) =>
				Effect.succeed(Stream.succeed<Message>(Message.FailedAcquireInput({ reason }))),
			),
		),
	);

/**
 * One reading of the open input every READING_INTERVAL. On automatic (`followsHost`) each
 * first asks whether what is open is still what automatic would open: the host's input
 * switched on or off (the Practice Amp) is told to `update` in place of a reading.
 */
const readings = (
	floorHz: number,
	followsHost: boolean,
): Stream.Stream<Message, never, TunerInput> =>
	Stream.unwrap(
		Effect.gen(function* () {
			const input = yield* TunerInput;
			const buffer = makeReadBuffer();
			return Stream.tick(READING_INTERVAL).pipe(
				Stream.map(() => input.current()),
				Stream.filter((handle) => handle !== undefined),
				Stream.map((handle) => {
					// A lost microphone reads as silence, so it is asked about before each reading.
					if (hasEnded(handle)) {
						return Message.LostInput();
					}
					const isOffered = input.offered();
					if (followsHost && isOffered !== (handle.kind === "tap")) {
						return Message.ChangedOfferedInput({ isOffered });
					}
					const { level, frequency } = readInput(handle, buffer, floorHz);
					return Message.MeasuredInput({ level, maybeFrequency: Option.fromNullishOr(frequency) });
				}),
			);
		}),
	);

/** The browser's inputs, now and as they change, for the Input menu. */
const listings: Stream.Stream<Message, never, TunerInput> = Stream.unwrap(
	Effect.map(TunerInput, (input) =>
		Stream.map(input.devices, (inputs) => Message.ListedInputs({ inputs })),
	),
);

/**
 * The input is keyed by the start and by the device chosen: every new start closes what
 * the last one opened before it opens its own (a choice of input, the host's input
 * arriving). The detector's floor follows the tuning (and A4): the readings start again
 * when it changes, and the input stays open. The list of inputs is read only while one is
 * open, since a browser names its devices only once it has allowed one.
 */
const subscriptions = ({ model }: { readonly model: Model }) => [
	wantsInput(model) &&
		Subscription.make("input", [model.startCount, model.input?.id ?? null], ([, inputId]) =>
			holdInput(inputId),
		),
	model.tuner._tag === "Listening" &&
		Subscription.make(
			"readings",
			[floorOf(model), model.input === null],
			([floorHz, followsHost]) => readings(floorHz, followsHost),
		),
	model.tuner._tag === "Listening" && Subscription.make("inputs", listings),
];

// PROGRAM

/** The logic; `trace` is the bridge's, for a crash report. */
const logic = (trace: TraceUpdate) => Tuner.logic({ init, update: trace(update), subscriptions });

/** The tuner's logic as it is, for its Story tests. */
export const TunerLogic = logic(untraced);

/** The tuner with no view: what TunerMachine.svelte loads and starts. */
export const startTuner = defineMachine({
	logic,
	Snapshot,
	HostEvent,
	toSnapshot,
	fromHostEvent: (event: HostEvent) => Message.ReceivedHostEvent({ event }),
	live: (live: TunerLive | undefined) => tunerInputLayer(live),
});
