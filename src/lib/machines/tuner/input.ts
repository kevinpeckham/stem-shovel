import { Context, Data, Effect, Layer, type Scope } from "effect";
import { detectPitch } from "#lib/audio/pitch.js";
import { audioSession } from "#lib/utils/audioSession.js";
import { errorMessage } from "#lib/utils/errorMessage.js";

/**
 * What the tuner listens to: the microphone, or a node of another audio
 * graph the host hands in (the Practice Amp's input). Tuner.svelte's
 * `open()`, `stop()` and the measuring half of `tick()`, as a scoped
 * service: the machine's Subscription opens it in its own Scope, and the
 * runtime closes it when the Subscription ends, the machine stops or it crashes.
 */

/** Samples read per measurement (about 85 ms at 48 kHz): enough for a low E on a bass. */
const WINDOW = 4096;
// The lowest pitch searched for is the caller's, by the tuning chosen (utils/tunerFloorHz): 40 Hz
// for most, and under a five-string bass's low B (30.87 Hz) for that tuning, where the detector's
// default heard nothing at all. The window holds 2.6 periods of 28 Hz at 48 kHz and 2.4 at
// 44.1 kHz, over the two the method needs. Measured on 2026-12-04 (FINDINGS.md): no change to
// accuracy or noise at 28 Hz, and each reading costs about a third more, so only the tunings
// that need the lower floor get it.

const REFUSED = "Microphone access was refused. Allow it in the browser to tune.";
const UNSUPPORTED = "This browser cannot open the microphone.";
// No microphone, one another program holds, and one unplugged while listening are the
// person's situation, not a fault: each says what to do (OK Tuner's FINDINGS, "A missing,
// busy or lost microphone is not a fault"). The browser's own words for them
// ("Requested device not found") say neither.
const NOT_FOUND = "No microphone was found. Connect one, then switch the tuner on again.";
const BUSY =
	"The microphone could not be started. It may be in use by another app. Close that app, then switch the tuner on again.";
export const LOST =
	"The microphone was disconnected. Reconnect it, then switch the tuner on again.";

/** The sentence for each error `getUserMedia` names that is no fault of the app. */
const SENTENCES_BY_NAME: Record<string, string> = {
	NotAllowedError: REFUSED,
	NotFoundError: NOT_FOUND,
	NotReadableError: BUSY,
};

/** A node in somebody else's audio graph to listen to in place of the microphone. */
export interface Tap {
	ctx: AudioContext;
	node: AudioNode;
}

/** The live objects the host hands the machine: they cannot be in the Model. */
export interface TunerLive {
	/** Asked at every start: a tap to listen to, or null to open the microphone. */
	source: () => Tap | null;
}

export type InputHandle =
	| { kind: "microphone"; stream: MediaStream; ctx: AudioContext; analyser: AnalyserNode }
	| { kind: "tap"; node: AudioNode; ctx: AudioContext; analyser: AnalyserNode };

class InputError extends Data.TaggedError("InputError")<{ reason: string }> {}

/** The sentence for a failed start: the tuner's own for a refusal, no microphone or a busy one, or the error's own words. */
export const reasonOf = (error: unknown): string => {
	if (error instanceof InputError) {
		return error.reason;
	}
	const name = (error as { name?: unknown } | null)?.name;
	if (typeof name === "string" && Object.hasOwn(SENTENCES_BY_NAME, name)) {
		return SENTENCES_BY_NAME[name];
	}
	return errorMessage(error);
};

/**
 * Whether an open microphone has gone: unplugged, or its permission taken back. Its tracks
 * end and nothing else changes (the analyser goes on reading silence), so the readings ask
 * this before each one. A tap is the host's and is never lost here.
 */
export const hasEnded = (handle: InputHandle): boolean =>
	handle.kind === "microphone" &&
	handle.stream.getTracks().every((track) => track.readyState === "ended");

const toInputError = (error: unknown): InputError => new InputError({ reason: reasonOf(error) });

const analyserOn = (ctx: AudioContext, node: AudioNode): AnalyserNode => {
	const analyser = ctx.createAnalyser();
	analyser.fftSize = WINDOW;
	analyser.smoothingTimeConstant = 0;
	node.connect(analyser);
	return analyser;
};

const stopTracks = (stream: MediaStream): void => {
	stream.getTracks().forEach((track) => track.stop());
};

/** The tuner's inputs for one run of the machine: the host's tap if it gives one, else the microphone. */
export const makeInputs = (live: TunerLive | undefined) => {
	const openMicrophone: Effect.Effect<InputHandle, InputError> = Effect.gen(function* () {
		if (!navigator.mediaDevices?.getUserMedia) {
			return yield* Effect.fail(new InputError({ reason: UNSUPPORTED }));
		}
		// WebKit captures only under "auto" or "play-and-record" (the stem player may have set "playback").
		const session = audioSession();
		if (session) {
			session.type = "play-and-record";
		}
		const stream = yield* Effect.tryPromise({
			try: () =>
				navigator.mediaDevices.getUserMedia({
					audio: {
						echoCancellation: false,
						noiseSuppression: false,
						autoGainControl: false,
						sampleRate: { ideal: 48000 },
						channelCount: { ideal: 1 },
					},
				}),
			catch: toInputError,
		});
		return yield* Effect.tryPromise({
			try: async (): Promise<InputHandle> => {
				const ctx = new AudioContext();
				// iOS can hand back a suspended context, which would read as on but silent.
				if (ctx.state !== "running") {
					await ctx.resume().catch(() => {});
				}
				return {
					kind: "microphone",
					stream,
					ctx,
					analyser: analyserOn(ctx, ctx.createMediaStreamSource(stream)),
				};
			},
			catch: toInputError,
		}).pipe(Effect.onError(() => Effect.sync(() => stopTracks(stream))));
	});

	return {
		/** Listens to the host's tap when it gives one, to the microphone otherwise; asked at every start. */
		acquire: (): Effect.Effect<InputHandle, InputError> =>
			Effect.suspend(() => {
				const tap = live?.source() ?? null;
				if (tap === null) {
					return openMicrophone;
				}
				return Effect.try({
					try: (): InputHandle => ({
						kind: "tap",
						node: tap.node,
						ctx: tap.ctx,
						analyser: analyserOn(tap.ctx, tap.node),
					}),
					catch: toInputError,
				});
			}),

		/** A tap is only let go of (its graph is the host's); the microphone and its context are closed. */
		release: (handle: InputHandle): Effect.Effect<void> =>
			Effect.sync(() => {
				if (handle.kind === "tap") {
					try {
						handle.node.disconnect(handle.analyser);
					} catch {
						// Already gone with its context.
					}
					return;
				}
				stopTracks(handle.stream);
				void handle.ctx.close().catch(() => {});
				const session = audioSession();
				if (session && session.type === "play-and-record") {
					session.type = "auto";
				}
			}),
	};
};

/** The tuner's input as the machine's Subscription asks for it: open for as long as the Scope it is opened in. */
export class TunerInput extends Context.Service<
	TunerInput,
	{
		/** Opens the input until the Scope closes. */
		readonly open: Effect.Effect<InputHandle, InputError, Scope.Scope>;
		/** The input open now, for the readings (their own Subscription, restarted when the floor changes). */
		readonly current: () => InputHandle | undefined;
	}
>()("stemshovel/TunerInput") {}

/** The service for one run of the machine, around the host's live objects. */
export const tunerInputLayer = (live: TunerLive | undefined): Layer.Layer<TunerInput> => {
	const inputs = makeInputs(live);
	let current: InputHandle | undefined;
	return Layer.succeed(TunerInput, {
		// Acquired uninterruptibly: a stop while the permission prompt is open closes the
		// microphone once it has opened.
		open: Effect.acquireRelease(
			Effect.tap(inputs.acquire(), (handle) => Effect.sync(() => void (current = handle))),
			(handle) =>
				Effect.andThen(
					Effect.sync(() => void (current = undefined)),
					inputs.release(handle),
				),
		),
		current: () => current,
	});
};

/** A buffer for `readInput`, one per run of the readings. */
export const makeReadBuffer = (): Float32Array<ArrayBuffer> => new Float32Array(WINDOW);

/** How loud the input is (0 to 1) and its pitch in Hz, or null between notes: Tuner.svelte's `tick()`, measuring only. */
export const readInput = (
	handle: InputHandle,
	buffer: Float32Array<ArrayBuffer>,
	floorHz: number,
): { level: number; frequency: number | null } => {
	handle.analyser.getFloatTimeDomainData(buffer);
	const sum = buffer.reduce((total, sample) => total + sample * sample, 0);
	const level = Math.min(1, Math.sqrt(sum / buffer.length) * 4);
	const pitch =
		level > 0.01 ? detectPitch(buffer, handle.ctx.sampleRate, { minHz: floorHz }) : null;
	return { level, frequency: pitch?.frequency ?? null };
};
