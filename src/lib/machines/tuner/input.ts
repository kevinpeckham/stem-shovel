import { Data, Effect } from "effect";
import { ManagedResource } from "foldkit";
import { detectPitch } from "#lib/audio/pitch.js";
import { audioSession } from "#lib/utils/audioSession.js";
import { errorMessage } from "#lib/utils/errorMessage.js";

/**
 * What the tuner listens to: the microphone, or a node of another audio
 * graph the host hands in (the Practice Amp's input). Tuner.svelte's
 * `open()`, `stop()` and the measuring half of `tick()`, as the acquire,
 * release and read of a Foldkit managed resource.
 */

/** Samples read per measurement (about 85 ms at 48 kHz): enough for a low E on a bass. */
const WINDOW = 4096;

const REFUSED = "Microphone access was refused. Allow it in the browser to tune.";
const UNSUPPORTED = "This browser cannot open the microphone.";

/** A node in somebody else's audio graph to listen to in place of the microphone. */
export interface Tap {
	ctx: AudioContext;
	node: AudioNode;
}

/** The live objects the host hands the machine: they cannot be in the Model or cross a Port. */
export interface TunerLive {
	/** Asked at every start: a tap to listen to, or null to open the microphone. */
	source: () => Tap | null;
}

type InputHandle =
	| { kind: "microphone"; stream: MediaStream; ctx: AudioContext; analyser: AnalyserNode }
	| { kind: "tap"; node: AudioNode; ctx: AudioContext; analyser: AnalyserNode };

export const Input = ManagedResource.tag<InputHandle>()("TunerInput");
export type InputService = ManagedResource.ServiceOf<typeof Input>;

class InputError extends Data.TaggedError("InputError")<{ reason: string }> {}

/** The sentence for a failed start: the two the tuner has always had, or the error's own words. */
export const reasonOf = (error: unknown): string => {
	if (error instanceof InputError) {
		return error.reason;
	}
	return (error as { name?: string } | null)?.name === "NotAllowedError"
		? REFUSED
		: errorMessage(error);
};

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

/**
 * The tuner's inputs for one run of the machine. The microphone streams it
 * has open are kept where `closeAll` can reach them: a crashed Foldkit
 * runtime releases no managed resource (OK Tuner's FINDINGS, "A crash
 * releases nothing"), so the crash hook closes them by hand.
 */
export const makeInputs = (live: TunerLive | undefined) => {
	const openStreams = new Set<MediaStream>();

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
		openStreams.add(stream);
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
		}).pipe(
			Effect.onError(() =>
				Effect.sync(() => {
					stopTracks(stream);
					openStreams.delete(stream);
				}),
			),
		);
	});

	return {
		/**
		 * Listens to the host's tap when it gives one, to the microphone otherwise. The getter
		 * comes in through this closure: a managed resource's `acquire` may not ask the runtime's
		 * `resources` Layer for a service (its type allows only a Scope).
		 */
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
				openStreams.delete(handle.stream);
				void handle.ctx.close().catch(() => {});
				const session = audioSession();
				if (session && session.type === "play-and-record") {
					session.type = "auto";
				}
			}),

		/** Stops every microphone stream this run has open. For the crash hook. */
		closeAll: (): void => {
			openStreams.forEach(stopTracks);
			openStreams.clear();
		},
	};
};

/** A buffer for `readInput`, one per run of the readings. */
export const makeReadBuffer = (): Float32Array<ArrayBuffer> => new Float32Array(WINDOW);

/** How loud the input is (0 to 1) and its pitch in Hz, or null between notes: Tuner.svelte's `tick()`, measuring only. */
export const readInput = (
	handle: InputHandle,
	buffer: Float32Array<ArrayBuffer>,
): { level: number; frequency: number | null } => {
	handle.analyser.getFloatTimeDomainData(buffer);
	const sum = buffer.reduce((total, sample) => total + sample * sample, 0);
	const level = Math.min(1, Math.sqrt(sum / buffer.length) * 4);
	const pitch = level > 0.01 ? detectPitch(buffer, handle.ctx.sampleRate) : null;
	return { level, frequency: pitch?.frequency ?? null };
};
