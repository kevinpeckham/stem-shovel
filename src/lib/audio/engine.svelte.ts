import { playThroughSilentSwitch } from "#lib/audio/playThroughSilentSwitch.js";
import { reorderById } from "#lib/utils/reorderById.js";
import { claimPlayback, releasePlayback } from "#lib/audio/onlyOnePlays.js";
import { monoPan } from "#lib/utils/monoPan.js";
import { mediaCache } from "#lib/audio/mediaCache.js";
import { mediaCacheKey } from "#lib/utils/mediaCacheKey.js";
import { loopPlayStart } from "#lib/utils/loopPlayStart.js";
import { collapseDualMono } from "./mono";
import { computeMix, computePeaks, PEAK_BINS } from "./peaks";
import type { EngineStatus, MixSnapshot, StemSource, StemState } from "./types";
import type { StemWave } from "#lib/utils/parseStemWave.js";

/** Upper limit of a stem fader. Slight boost is handy when auditioning quiet parts. */
import { FADER_MAX } from "#lib/constants/fader.js";
import { MixHistory } from "#lib/utils/mixHistory.js";
import { STEM_MEMORY_SOFT_BYTES } from "#lib/constants/stemFormats.js";
import { formatBytes } from "#lib/utils/formatBytes.js";
import { stemMemoryBudget } from "#lib/utils/stemMemoryBudget.js";
import { METER_ZERO, nextMeter, type MeterState } from "#lib/utils/meterLevel.js";
import {
	stemPlaybackMode,
	type StemModeChoice,
	type StemPlaybackMode,
	type StemStreamingSetting,
} from "#lib/utils/stemPlaybackMode.js";
export { FADER_MAX };
/** Time constant for gain changes (seconds). ~15 ms avoids zipper noise without feeling laggy. */
const RAMP = 0.015;
/** Lead time before a scheduled start so every source.start() call lands before the deadline. */
const START_LEAD = 0.05;
/** Stems fetched + decoded at once while loading a song. */
const LOAD_CONCURRENCY = 3;
/** Streamed mode: seconds decoded ahead of the playhead per stem, and the context rate (the renditions' own). */
/** What a load is told: the listener's own choice of mode, the site's setting, and how far ahead a streamed song decodes. */
interface LoadOptions {
	choice?: StemModeChoice | null;
	site?: StemStreamingSetting;
	ahead?: number;
}

const STREAM_AHEAD = 12;
const STREAM_RATE = 48000;

/** The sessionStorage marker a load leaves until it finishes; one found at the next load of the same stems means the last did not. */
const LOAD_MARKER = "stemshovel.loading";
/** A marker older than this is a stale tab, not a crash. */
const LOAD_MARKER_FRESH_MS = 15 * 60 * 1000;

function readLoadMarker(sources: StemSource[]) {
	const key = sources
		.map((s) => s.id)
		.sort()
		.join(",");
	let died: { stems: number; bytes: number } | null = null;
	const storage = (): Storage | null => {
		try {
			return typeof sessionStorage === "undefined" ? null : sessionStorage;
		} catch {
			return null;
		}
	};
	try {
		const raw = storage()?.getItem(LOAD_MARKER);
		if (raw) {
			const m = JSON.parse(raw) as { key?: string; stems?: number; bytes?: number; at?: number };
			if (m.key === key && typeof m.at === "number" && Date.now() - m.at < LOAD_MARKER_FRESH_MS)
				died = { stems: m.stems ?? sources.length, bytes: m.bytes ?? 0 };
		}
	} catch {
		died = null;
	}
	return {
		died,
		write(stems: number, bytes: number) {
			try {
				storage()?.setItem(LOAD_MARKER, JSON.stringify({ key, stems, bytes, at: Date.now() }));
			} catch {
				// no storage: no marker
			}
		},
		clear() {
			try {
				storage()?.removeItem(LOAD_MARKER);
			} catch {
				// nothing to clear
			}
		},
	};
}

/** The pan stage after a stem's gain (see `#panners`): `set` moves it with a ramp (tau 0 sets it at once). */
function makePanner(
	ctx: BaseAudioContext,
	from: AudioNode,
	to: AudioNode,
	mono: boolean,
): { output: AudioNode; set(pan: number, tau: number): void; disconnect(): void } {
	const at = (param: AudioParam, value: number, tau: number) => {
		param.cancelScheduledValues(ctx.currentTime);
		if (tau) param.setTargetAtTime(value, ctx.currentTime, tau);
		else param.value = value;
	};
	if (!mono) {
		const panner = ctx.createStereoPanner();
		from.connect(panner);
		panner.connect(to);
		return {
			output: panner,
			set: (pan, tau) => at(panner.pan, pan, tau),
			disconnect: () => panner.disconnect(),
		};
	}
	const left = ctx.createGain();
	const right = ctx.createGain();
	const merger = ctx.createChannelMerger(2);
	from.connect(left);
	from.connect(right);
	left.connect(merger, 0, 0);
	right.connect(merger, 0, 1);
	merger.connect(to);
	return {
		output: merger,
		set: (pan, tau) => {
			const w = monoPan(pan);
			at(left.gain, w.left, tau);
			at(right.gain, w.right, tau);
		},
		disconnect: () => {
			left.disconnect();
			right.disconnect();
			merger.disconnect();
		},
	};
}

/** The stems' upload-time peaks summed and clamped, the streamed mode's stand-in for the mix waveform (no buffers to sum). */
function sumPeaks(peaks: number[][]): number[] {
	const bins = peaks.reduce((max, p) => Math.max(max, p.length), 0);
	if (!bins || peaks.some((p) => p.length !== bins)) return [];
	const out = Array.from({ length: bins }, () => 0);
	for (const p of peaks) for (let i = 0; i < bins; i++) out[i] = Math.min(1, out[i]! + (p[i] ?? 0));
	return out;
}

/** A report's text without file addresses: they name an account and a song, and a signed one carries its signature. */
const withoutUrls = (text: string) => text.replace(/https?:\/\/\S+/g, "<url>").trim();

/**
 * A stem the streamed load could not open. The message, for the listener,
 * names the stem; `detail`, for a report, is the worker's own words with no
 * name (a member's text) and no address.
 */
class StreamLoadError extends Error {
	readonly detail: string;
	constructor(label: string, message: string) {
		super(`${label}: ${message}`);
		this.detail = withoutUrls(message);
	}
}

/**
 * A stem's compressed bytes for a buffered load: a kept song's (`keep`)
 * from this device's copy when there is one, else fetched, and then kept
 * for next time.
 */
async function stemBytes(src: StemSource, keep: string | null): Promise<ArrayBuffer> {
	const key = keep ? mediaCacheKey(src.url) : null;
	const disk = key ? await mediaCache.read(key) : null;
	if (disk) return disk;
	const res = await fetch(src.url);
	if (!res.ok) throw new Error(`${src.label}: ${res.status} ${res.statusText} for ${src.url}`);
	const bytes = await res.arrayBuffer();
	// decodeAudioData detaches its buffer and the write transfers its own, so the cache
	// gets a copy (a few MB of compressed audio, briefly) and the decode the original.
	if (key && keep) void mediaCache.write(key, bytes.slice(0), keep);
	return bytes;
}

/** A warning to Sentry with what the load was carrying; the import is lazy so tests and SSR never load it. */
async function report(message: string, extra: Record<string, unknown>): Promise<void> {
	try {
		const Sentry = await import("#lib/utils/sentryBrowser.js");
		Sentry.captureMessage(message, { level: "warning", extra });
	} catch {
		// no Sentry here
	}
}
/** Waveform resolution. 1024 bins ≈ 8 KB as JSON, which is fine to store per stem. */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** One undo step of the mix: every stem's fader, pan, mute and solo, and the master. */
interface MixSnap {
	master: number;
	stems: { id: string; gain: number; pan: number; muted: boolean; soloed: boolean }[];
}

/**
 * Multi-stem playback engine on a single AudioContext.
 *
 * Sync strategy: every stem is decoded to an AudioBuffer up front, then on
 * play() all sources are scheduled against the same `when` timestamp on the
 * shared context clock. That is sample-accurate by construction — there is
 * no per-stem clock to drift.
 *
 * Runes ($state/$derived) make the public fields reactive so Svelte
 * components can read `engine.position` etc. directly. Everything that
 * touches Web Audio is kept in private (#) fields.
 */
export class StemEngine {
	status = $state<EngineStatus>("idle");
	error = $state<string | null>(null);
	loaded = $state(0); // stems decoded so far
	total = $state(0); // stems requested
	playing = $state(false);
	/**
	 * The song loads when the listener reaches for the player, not when the player mounts
	 * (`defer`; the home page's demo): Play is offered before anything is loaded. True from
	 * `defer` until that load has finished.
	 */
	lazy = $state(false);
	/** Play was asked for before the song was ready (`lazy`): it starts when the load finishes. A second press takes it back. */
	playWanted = $state(false);
	position = $state(0); // seconds; updated every animation frame while playing
	duration = $state(0); // longest stem, seconds
	master = $state(1);
	stems = $state<StemState[]>([]);
	/** Waveform of every stem summed, filled once all of them are decoded. */
	mixPeaks = $state.raw<number[]>([]);
	/** The mix's detail peaks, from the same pass as `mixPeaks` (buffered mode): what the Comments row draws zoomed in (audio/mixWave.ts). Streamed mode has no audio to sum and leaves it null. */
	mixWave = $state.raw<StemWave | null>(null);
	/**
	 * How the stems play (docs/stem-streaming.md): "buffered" holds every
	 * stem decoded; "streamed" decodes a window around the playhead in a
	 * worker and mixes in one worklet, so a song of any size fits.
	 */
	mode = $state<StemPlaybackMode>("buffered");
	/** Streamed and waiting for a stem's window to fill (a seek, a slow network); the counter is stopped. */
	buffering = $state(false);
	/**
	 * The meters (docs/stem-engine.md, "Meters"): each stem's level after its
	 * fader and pan, and the master's after the master gain, with a peak-hold
	 * mark and a clip memory that sticks until `resetClips`. Replaced whole
	 * every frame while playing (and a moment after), so rows read
	 * `engine.levels[id]`.
	 */
	levels = $state.raw<Record<string, MeterState>>({});
	masterLevel = $state.raw<MeterState>(METER_ZERO);

	anySolo = $derived(this.stems.some((s) => s.soloed));
	decodedBytes = $derived(this.stems.reduce((sum, s) => sum + s.decodedBytes, 0));
	/** What the stems will take once decoded: the manifest's duration and channels until each has decoded, then the real figure. */
	estimatedBytes = $derived(
		this.mode === "streamed"
			? this.stems.length * (STREAM_AHEAD + 1) * STREAM_RATE * 2 * 4
			: this.stems.reduce(
					(sum, s) =>
						sum +
						(s.decoded
							? s.decodedBytes
							: (s.duration ?? 0) * (s.channels ?? 0) * this.#sampleRate * 4),
					0,
				),
	);
	/**
	 * The last attempt to load these same stems in this tab never finished
	 * (docs/audio-engine.md, "When the browser runs out of memory"): the marker
	 * `load()` writes to sessionStorage was still there when it began again,
	 * which is what a tab killed for memory and reloaded looks like.
	 */
	lastLoadDied = $state<{ stems: number; bytes: number } | null>(null);
	/** Clears the marker of the buffered load in flight; set only while one is. */
	#loadLeft: (() => void) | null = null;
	/** The load `defer` holds until the listener reaches for the player, and what it will load with. */
	#held: (() => Promise<void>) | null = null;
	#heldOptions: LoadOptions = {};
	/**
	 * The selected stretch of the song (a section, or a hand-drawn range),
	 * highlighted on every row, and whether playback loops it (the whole
	 * song when nothing is selected). Not part of the mix or its undo.
	 */
	loop = $state<{ start: number; end: number } | null>(null);
	looping = $state(false);
	/**
	 * Something to sound before the stems start (the click's count-in,
	 * stemClick.svelte.ts): given the context and the moment the stems would
	 * start, it schedules itself and says how long to hold them, with a way
	 * to drop it on a pause. Null when nothing counts in.
	 */
	prelude: ((ctx: AudioContext, at: number) => { seconds: number; cancel(): void } | null) | null =
		null;
	#prelude: { seconds: number; cancel(): void } | null = null;
	#streamPlayTimer: ReturnType<typeof setTimeout> | null = null;
	/** Streamed: the context time playback was asked to start at, until the worklet's counter confirms it (the click plans on it). */
	#streamStartAt: number | null = null;
	/**
	 * Undo for the mix (utils/mixHistory.ts): one step per gesture over the
	 * faders, pans, mutes, solos and master, from the rows, the Stage or the
	 * keys alike. Cleared by a load (the local mix put on top of a fresh
	 * load is the starting point, not a move).
	 */
	canUndoMix = $state(false);
	canRedoMix = $state(false);
	/**
	 * The song whose playback renditions this device keeps (audio/mediaCache.ts,
	 * "keep on this device"), set by the player before `load` when the song is
	 * kept: a buffered load then reads each stem from disk first and keeps
	 * what it had to fetch. Null when the song is not kept.
	 */
	keepSong = $state<string | null>(null);
	/** A keep in progress (`keepOnDevice`): renditions written of those it had to fetch. */
	keeping = $state<{ done: number; total: number } | null>(null);
	#mixHistory = new MixHistory<MixSnap>();
	/** Set while a snapshot is being restored, so the setters do not record it. */
	#restoringMix = false;

	#ctx: AudioContext | null = null;
	#masterNode: GainNode | null = null;
	#buffers = new Map<string, AudioBuffer>();
	#gains = new Map<string, GainNode>();
	/**
	 * Buffered mode's pan after each stem's gain (the worklet pans itself when
	 * streamed): a StereoPannerNode for a stereo buffer; for a mono one a pair
	 * of gains into a merger, so it sits at unity in both channels at center
	 * as it did before pans (a StereoPannerNode would drop it 3 dB) and the
	 * far channel falls away on a sine as it turns (`monoPan`).
	 */
	#panners = new Map<
		string,
		{ output: AudioNode; set(pan: number, tau: number): void; disconnect(): void }
	>();
	/**
	 * Buffered playback runs in passes (docs/stem-engine.md, "Loop"): each
	 * pass schedules every stem's source from `from` at context time `when`,
	 * stopping at `to` when the pass is a loop's; the next pass is queued
	 * half a second before the end so the seam is sample-exact. Playing
	 * straight through is one pass with no `to`.
	 */
	#passes: {
		when: number;
		from: number;
		to: number | null;
		sources: Map<string, AudioBufferSourceNode>;
		chained: boolean;
	}[] = [];
	#startedAt = 0; // ctx.currentTime at which the current run was scheduled
	#offset = 0; // track position (s) the current run started from, or the paused position
	#raf = 0;
	readonly #sampleRate: number;
	// The streamed mode's parts (docs/stem-streaming.md): the decode worker, the mixer worklet, and the
	// playhead as the worklet last reported it (in its samples, with the context time of the report).
	#worker: Worker | null = null;
	#mixer: AudioWorkletNode | null = null;
	#generation = 0;
	#streamSample = 0;
	#streamReportedAt = 0;
	/** The worklet has reported its counter moving since play or the last seek: only then does the clock run it forward. */
	#streamRunning = false;
	#manifest: StemSource[] = [];
	#analyser: AnalyserNode | null = null;
	/** Buffered mode: an analyser per stem after its pan; streamed mode: the worklet's last reported peaks. */
	#stemAnalysers = new Map<string, AnalyserNode>();
	#streamPeaks: {
		stems: Record<string, number>;
		master: number;
		rms: Record<string, number>;
		masterRms: number;
	} = { stems: {}, master: 0, rms: {}, masterRms: 0 };
	#meterFrame = 0;
	#meterAt = 0;
	#meterBuf: Float32Array<ArrayBuffer> | null = null;

	/**
	 * @param sampleRate Context rate. decodeAudioData resamples into it, so 32 kHz
	 * roughly quarters the memory of 44.1 kHz stereo while sounding fine for review.
	 */
	constructor(sampleRate = 32000) {
		this.#sampleRate = sampleRate;
	}

	/** Lazily create the context — must not run during SSR. */
	#context(sampleRate = this.#sampleRate): AudioContext {
		if (this.#ctx) return this.#ctx;
		const ctx = new AudioContext({ sampleRate, latencyHint: "playback" });
		const master = ctx.createGain();
		master.connect(ctx.destination);
		// The output meter (meter()): made here so a first reading is not an empty frame.
		const analyser = ctx.createAnalyser();
		analyser.fftSize = 2048;
		master.connect(analyser);
		this.#analyser = analyser;
		this.#ctx = ctx;
		this.#masterNode = master;
		return ctx;
	}

	/**
	 * Fill the rows from the manifest alone (label, duration, peaks, gain, pan,
	 * tint, the default mix's mute), nothing decoded and the status untouched. Synchronous and free of
	 * browser APIs, so the player can call it at creation and the server
	 * renders the rows; `load` starts with it.
	 */
	prepare(sources: StemSource[]): void {
		this.total = sources.length;
		this.#manifest = sources;
		this.stems = sources.map((src) => ({
			id: src.id,
			label: src.label,
			gain: clamp(src.gain ?? 1, 0, FADER_MAX),
			pan: clamp(src.pan ?? 0, -1, 1),
			tint: src.tint ?? null,
			muted: src.muted ?? false,
			soloed: false,
			duration: src.duration ?? 0,
			channels: src.channels ?? 0,
			collapsed: false,
			decodedBytes: 0,
			peaks: src.peaks ?? [],
			waveUrl: src.waveUrl ?? null,
			decoded: false,
		}));
		this.duration = this.stems.reduce((max, s) => Math.max(max, s.duration), 0);
	}

	/**
	 * Load the stems: the rows appear at once from what the manifest knows,
	 * then either every file is fetched and decoded (buffered) or a worker
	 * and a worklet stream them (docs/stem-streaming.md), as the listener's
	 * choice, the site's setting and the device's budget decide
	 * (utils/stemPlaybackMode). A streamed load that fails before it is
	 * ready falls back to buffered.
	 */
	async load(sources: StemSource[], options: LoadOptions = {}): Promise<void> {
		// A load asked for outright replaces one that was being held.
		this.#held = null;
		try {
			await this.#loadAs(sources, options);
		} finally {
			this.#loadDone();
		}
	}

	/**
	 * Holds a load until the listener reaches for the player (`want`), where a page should not
	 * fetch a song nobody asked for: `start` is the player's own load, `options` what it will be
	 * loaded with (they decide the context's rate when Play is pressed first). The rows are
	 * there already, from `prepare`.
	 */
	defer(start: () => Promise<void>, options: LoadOptions = {}): void {
		this.#held = start;
		this.#heldOptions = options;
		this.lazy = true;
		// The summed waveform a page draws beside the rows (the Comments row), from the stored peaks until the song is in.
		this.mixPeaks = sumPeaks(this.stems.map((s) => s.peaks));
	}

	/** Starts the held load, once: the listener reached for the player. */
	want(): void {
		const start = this.#held;
		this.#held = null;
		if (start) void start();
	}

	/**
	 * Inside a user gesture, ahead of a load that gesture asks for: the context made at the rate
	 * the load will want, and started now. A browser starts a context only from a gesture (iOS
	 * most strictly), and by the time the song is in, the gesture is over.
	 */
	unlock(): void {
		if (!this.lazy || typeof AudioContext === "undefined") return;
		const streamed = this.#modeFor(this.#heldOptions).mode === "streamed";
		const ctx = this.#context(streamed ? STREAM_RATE : undefined);
		playThroughSilentSwitch();
		if (ctx.state !== "running") void ctx.resume().catch(() => {});
	}

	/** After a load has settled: a Play that was waiting for it starts, and the player is no longer lazy. */
	#loadDone(): void {
		// A later load is under way: this one was left behind.
		if (this.status === "loading") return;
		const play = this.playWanted && this.status === "ready";
		this.playWanted = false;
		this.lazy = false;
		if (play) void this.play();
	}

	/** Which way a song would be played with these options, and the figures that decide it. */
	#modeFor(options: LoadOptions): { mode: StemPlaybackMode; estimate: number; budget: number } {
		const capable =
			typeof AudioDecoder !== "undefined" &&
			typeof AudioWorkletNode !== "undefined" &&
			typeof Worker !== "undefined" &&
			typeof MessageChannel !== "undefined";
		// What the song takes held whole, and what this device can be expected to hold.
		const estimate = this.estimatedBytes;
		const budget = stemMemoryBudget(
			typeof navigator === "undefined"
				? null
				: (navigator as { deviceMemory?: number }).deviceMemory,
		);
		const mode = stemPlaybackMode({
			estimate,
			budget,
			choice: options.choice ?? null,
			site: options.site ?? "auto",
			capable,
		});
		return { mode, estimate, budget };
	}

	async #loadAs(sources: StemSource[], options: LoadOptions): Promise<void> {
		// A load still in flight is left on purpose: its marker goes before this one looks for one.
		this.#loadLeft?.();
		this.#reset();
		this.status = "loading";
		this.loaded = 0;
		// Rows appear immediately from what the manifest knows (duration, peaks
		// recorded at upload); each is filled in as its file decodes. Playback
		// waits for all of them — a partial mix is not the song.
		this.prepare(sources);
		// A lazy player was drawing the summed waveform from the stored peaks: it stays while the song comes in.
		if (this.lazy) this.mixPeaks = sumPeaks(this.stems.map((s) => s.peaks));

		this.mode = "buffered";
		const { mode, estimate, budget } = this.#modeFor(options);
		if (mode === "streamed") {
			this.mode = "streamed";
			try {
				await this.#loadStreamed(sources, options.ahead ?? STREAM_AHEAD);
				return;
			} catch (e) {
				if (!this.#fallBackToBuffered(e, sources.length, estimate, budget)) return;
			}
		}
		await this.#loadBuffered(sources);
	}

	/**
	 * After a streamed load failed: back to buffered for a song this device can hold whole
	 * (true), and nothing for one it cannot (false, with the error set). Held whole, a song over
	 * the budget ends the tab, and the next visit streams, fails and ends it again (a 57-stem song
	 * on a phone, after one stem's file was gone: Sentry STEM-SHOVEL-7J), so the listener is told
	 * and can reload.
	 */
	#fallBackToBuffered(e: unknown, stems: number, estimate: number, budget: number): boolean {
		const message = e instanceof Error ? e.message : String(e);
		const detail = e instanceof StreamLoadError ? e.detail : withoutUrls(message);
		this.#teardownStream();
		if (estimate > budget) {
			this.status = "error";
			this.error = `${message}. The song is too large to load whole on this device (about ${formatBytes(estimate)} once decoded), so that was not tried. Reload the page to try again.`;
			void report(`Streamed load failed, too large to fall back: ${detail}`, {
				stems,
				bytes: estimate,
			});
			return false;
		}
		void report(`Streamed load fell back to buffered: ${detail}`, { stems });
		this.mode = "buffered";
		for (const stem of this.stems) stem.decoded = false;
		this.loaded = 0;
		return true;
	}

	/**
	 * The unfinished-load marker, held so a load left on purpose takes it away: the player closed
	 * (`dispose`), or the page left or reloaded (`pagehide`, which a tab that died never fires). A
	 * song of thirty stems takes a while to load, and leaving it mid-load read as "out of memory"
	 * on the next visit. `clear` also lets go of the listener.
	 */
	#watchLoad(marker: ReturnType<typeof readLoadMarker>): ReturnType<typeof readLoadMarker> {
		const clear = () => {
			marker.clear();
			if (typeof window !== "undefined") window.removeEventListener("pagehide", clear);
			if (this.#loadLeft === clear) this.#loadLeft = null;
		};
		this.#loadLeft = clear;
		if (typeof window !== "undefined") window.addEventListener("pagehide", clear);
		return { ...marker, clear };
	}

	/**
	 * Fetch and decode every stem, LOAD_CONCURRENCY at a time. A few in flight
	 * overlaps network with decoding; more only raises peak memory (compressed +
	 * decoded data is held for every file in flight) without finishing sooner.
	 */
	async #loadBuffered(sources: StemSource[]): Promise<void> {
		const ctx = this.#context();
		const master = this.#masterNode as GainNode;
		const marker = this.#watchLoad(readLoadMarker(sources));
		if (marker.died) {
			this.lastLoadDied = { stems: marker.died.stems, bytes: marker.died.bytes };
			void report("Stem load did not finish last time (likely out of memory)", {
				stems: marker.died.stems,
				bytes: marker.died.bytes,
			});
		}
		marker.write(sources.length, this.estimatedBytes);

		// A kept song's stems come from disk first. Only a kept song is asked
		// about: nothing else ever writes the cache, so for any other song the
		// read is a sure miss that would cost a worker's start and its timeout.
		const keep = this.keepSong;
		const loadOne = async (src: StemSource) => {
			const decoded = await ctx.decodeAudioData(await stemBytes(src, keep));
			// Dual-mono files keep one channel; the decoded original is released.
			const buffer = collapseDualMono(decoded, ctx);

			const gain = ctx.createGain();
			const panner = makePanner(ctx, gain, master, buffer.numberOfChannels === 1);
			panner.set(this.stems.find((s) => s.id === src.id)?.pan ?? 0, 0);
			this.#buffers.set(src.id, buffer);
			this.#gains.set(src.id, gain);
			this.#panners.set(src.id, panner);
			// The stem's meter taps the pan's output: what this stem puts into the sum.
			const analyser = ctx.createAnalyser();
			analyser.fftSize = 1024;
			panner.output.connect(analyser);
			this.#stemAnalysers.set(src.id, analyser);

			const stem = this.stems.find((s) => s.id === src.id);
			if (stem) {
				stem.duration = buffer.duration;
				stem.channels = buffer.numberOfChannels;
				stem.collapsed = decoded.numberOfChannels === 2 && buffer.numberOfChannels === 1;
				stem.decodedBytes = buffer.length * buffer.numberOfChannels * 4;
				stem.peaks = Array.from(computePeaks(buffer, PEAK_BINS));
				stem.decoded = true;
			}
			this.duration = this.stems.reduce((max, s) => Math.max(max, s.duration), 0);
			this.loaded += 1;
		};

		try {
			const queue = [...sources];
			const workers = Array.from({ length: Math.min(LOAD_CONCURRENCY, queue.length) }, async () => {
				for (let src = queue.shift(); src; src = queue.shift()) await loadOne(src);
			});
			await Promise.all(workers);
			const mix = computeMix([...this.#buffers.values()], PEAK_BINS);
			this.mixPeaks = Array.from(mix.peaks);
			this.mixWave = mix.wave;
			this.#applyGains(true);
			this.status = "ready";
			marker.clear();
		} catch (e) {
			marker.clear();
			this.status = "error";
			const message = e instanceof Error ? e.message : String(e);
			// A decode that fails with nothing wrong with the file, on a big song, is the browser out of memory.
			const memory =
				e instanceof RangeError ||
				/memory|allocat/i.test(message) ||
				this.estimatedBytes > STEM_MEMORY_SOFT_BYTES;
			this.error = memory
				? `${message}. The browser may have run out of memory: ${sources.length} stems, about ${formatBytes(this.estimatedBytes)} once decoded. Try it on a computer, or with fewer stems.`
				: message;
			void report(`Stem load failed: ${message}`, {
				stems: sources.length,
				bytes: this.estimatedBytes,
				loaded: this.loaded,
				memory,
			});
		}
	}

	/**
	 * The streamed mode (docs/stem-streaming.md): the mixer worklet on the
	 * context, the decode worker, and a MessageChannel between them for the
	 * chunks; this thread only steers. Resolves when every stem has opened
	 * (its rendition's index read, its decoder found), and primes the first
	 * window so play is instant. Throws when a stem cannot be streamed here.
	 */
	async #loadStreamed(sources: StemSource[], ahead: number): Promise<void> {
		const ctx = this.#context(STREAM_RATE);
		const master = this.#masterNode as GainNode;
		await ctx.audioWorklet.addModule("/worklets/stem-mixer.js");
		const mixer = new AudioWorkletNode(ctx, "stem-mixer", {
			numberOfInputs: 0,
			numberOfOutputs: 1,
			outputChannelCount: [2],
		});
		mixer.connect(master);
		mixer.port.onmessage = (e) => this.#fromMixer(e.data);
		this.#mixer = mixer;
		const worker = new Worker(new URL("./streamWorker.ts", import.meta.url), { type: "module" });
		this.#worker = worker;
		const channel = new MessageChannel();
		mixer.port.postMessage({ type: "port", port: channel.port1 }, [channel.port1]);
		worker.postMessage({ type: "port", port: channel.port2 }, [channel.port2]);
		mixer.port.postMessage({ type: "stems", ids: sources.map((s) => s.id) });
		this.#applyGains(true);
		const stems = sources.map((s) => ({ id: s.id, url: s.url, key: mediaCacheKey(s.url) }));
		// The stream worker reads a kept file straight from disk and never touches the index, so the
		// cache is told the song was used (a stat marks its file), which keeps it from eviction.
		if (this.keepSong) for (const s of stems) if (s.key) void mediaCache.stat(s.key);
		await new Promise<void>((resolve, reject) => {
			let ready = false;
			worker.onmessage = (e: MessageEvent) => {
				const m = e.data;
				if (m.type === "stem") {
					const stem = this.stems.find((s) => s.id === m.id);
					if (stem) {
						stem.duration = m.duration;
						stem.channels = m.channels;
						stem.decoded = true;
					}
					this.duration = this.stems.reduce((max, s) => Math.max(max, s.duration), 0);
					this.loaded += 1;
				} else if (m.type === "ready") {
					ready = true;
					resolve();
				} else if (m.type === "error") {
					const label = this.stems.find((s) => s.id === m.id)?.label ?? "a stem";
					if (!ready) reject(new StreamLoadError(label, String(m.message)));
					else {
						// Mid-play: the network or the decoder gave out; stop rather than play a partial mix.
						this.pause();
						this.error = `${label}: ${m.message}`;
						void report(`Stream failed: ${m.message}`, { stems: sources.length });
					}
				}
			};
			worker.onerror = (ev) => {
				if (!ready) reject(new Error(ev.message || "The decode worker failed"));
			};
			worker.postMessage({
				type: "load",
				rate: ctx.sampleRate,
				ahead,
				stems,
			});
		});
		this.mixPeaks = sumPeaks(this.stems.map((s) => s.peaks));
		this.mixWave = null;
		this.status = "ready";
		// From where the listener put the playhead while the song came in (`seek`), else the start.
		this.#offset = Math.min(this.#offset, this.duration);
		this.position = this.#offset;
		this.#seekStream(this.#offset);
	}

	#fromMixer(m: { type: string; sample?: number; generation?: number; buffering?: boolean }): void {
		const ctx = this.#ctx;
		if (!ctx) return;
		if (m.type === "position") {
			if (m.generation !== this.#generation) return;
			if (this.playing && (m.sample ?? 0) > this.#streamSample) this.#streamRunning = true;
			this.#streamSample = m.sample ?? 0;
			this.#streamReportedAt = ctx.currentTime;
		} else if (m.type === "levels") {
			const levels = m as unknown as {
				stems: Record<string, number>;
				master: number;
				rms?: Record<string, number>;
				masterRms?: number;
			};
			// The highest since the last frame read it: a transient between frames still lights the clip.
			for (const [id, peak] of Object.entries(levels.stems))
				this.#streamPeaks.stems[id] = Math.max(this.#streamPeaks.stems[id] ?? 0, peak);
			for (const [id, rms] of Object.entries(levels.rms ?? {}))
				this.#streamPeaks.rms[id] = Math.max(this.#streamPeaks.rms[id] ?? 0, rms);
			this.#streamPeaks.masterRms = Math.max(this.#streamPeaks.masterRms, levels.masterRms ?? 0);
			this.#streamPeaks.master = Math.max(this.#streamPeaks.master, levels.master);
		} else if (m.type === "state") {
			this.buffering = !!m.buffering;
			if (this.buffering) this.#streamReportedAt = ctx.currentTime;
		} else if (m.type === "ended") {
			const region = this.#region();
			if (region) {
				this.seek(region.start);
				return;
			}
			releasePlayback(this.#transport);
			cancelAnimationFrame(this.#raf);
			this.playing = false;
			this.#offset = this.duration;
			this.position = this.duration;
		}
	}

	#seekStream(seconds: number): void {
		const ctx = this.#ctx;
		if (!ctx || !this.#mixer || !this.#worker) return;
		this.#generation += 1;
		const sample = Math.round(seconds * ctx.sampleRate);
		this.#streamSample = sample;
		this.#streamReportedAt = ctx.currentTime;
		this.#streamRunning = false;
		this.#mixer.port.postMessage({ type: "seek", sample, generation: this.#generation });
		this.#worker.postMessage({ type: "seek", seconds, generation: this.#generation });
	}

	#teardownStream(): void {
		this.#worker?.postMessage({ type: "dispose" });
		this.#worker?.terminate();
		this.#worker = null;
		this.#mixer?.port.postMessage({ type: "pause" });
		this.#mixer?.disconnect();
		this.#mixer = null;
		this.buffering = false;
	}

	/** This player as the page's one transport (onlyOnePlays): starting it stops the drums or the metronome. */
	#transport = { stop: () => this.pause() };

	/**
	 * Play. With a stretch looping (a selection and Loop on) and the playhead
	 * outside it, playback goes to the stretch's start: Play is the loop
	 * (Kevin, 2026-12-08).
	 */
	async play(): Promise<void> {
		return this.#start(true);
	}
	/** `fresh`: the listener's own Play, not the restart a seek or a re-plan makes (those go where they were sent). */
	async #start(fresh: boolean): Promise<void> {
		if (this.status !== "ready" || this.playing) return;
		claimPlayback(this.#transport);
		const ctx = this.#context();
		// iOS plays media through the ring/silent switch but not Web Audio: ask for the media rules.
		playThroughSilentSwitch();
		// Browsers (iOS especially) start contexts suspended until a user gesture.
		if (ctx.state !== "running") await ctx.resume();
		if (this.#offset >= this.duration) this.#offset = 0;
		if (fresh) {
			// Before the count-in is planned: it counts into where the stems enter.
			this.#offset = loopPlayStart(this.#offset, this.#region());
			this.position = this.#offset;
		}
		// The count-in, when there is one: the stems hold for its length.
		this.#prelude = this.prelude?.(ctx, ctx.currentTime + START_LEAD) ?? null;
		const lead = this.#prelude?.seconds ?? 0;
		if (this.mode === "streamed") {
			// The worklet primes from where it is (a seek or the load already asked the worker to decode there).
			if (this.#streamSample !== Math.round(this.#offset * ctx.sampleRate))
				this.#seekStream(this.#offset);
			this.#streamRunning = false;
			const go = () => {
				this.#streamPlayTimer = null;
				this.#mixer?.port.postMessage({ type: "play" });
			};
			this.#streamStartAt = ctx.currentTime + lead;
			if (lead > 0) this.#streamPlayTimer = setTimeout(go, lead * 1000);
			else go();
			this.playing = true;
			this.#tick();
			this.#startMeters();
			return;
		}

		const when = ctx.currentTime + START_LEAD + lead;
		const region = this.#region();
		// A loop's pass stops at the region's end; from past the end, the song plays out as usual.
		const to = region && this.#offset < region.end ? region.end : null;
		this.#startPass(ctx, this.#offset, when, to);
		this.#startedAt = when;
		this.playing = true;
		this.#tick();
		this.#startMeters();
	}
	/** Every stem's source from `from`, started together at `when` and, for a loop's pass, stopped at `to`. */
	#startPass(ctx: AudioContext, from: number, when: number, to: number | null): void {
		const sources = new Map<string, AudioBufferSourceNode>();
		for (const stem of this.stems) {
			const buffer = this.#buffers.get(stem.id);
			const gain = this.#gains.get(stem.id);
			if (!buffer || !gain) continue;
			// A shorter stem that has already ended at this offset simply doesn't play.
			if (from >= buffer.duration) continue;
			// Source nodes are one-shot: a fresh one per pass.
			const source = ctx.createBufferSource();
			source.buffer = buffer;
			source.connect(gain);
			source.start(when, from);
			if (to !== null) source.stop(when + (to - from));
			sources.set(stem.id, source);
		}
		this.#passes.push({ when, from, to, sources, chained: false });
	}
	/** The pass sounding now (the last one that has begun), or the one about to. */
	#activePass() {
		const ctx = this.#ctx;
		if (!ctx || this.#passes.length === 0) return null;
		return this.#passes.findLast((p) => p.when <= ctx.currentTime) ?? this.#passes[0]!;
	}
	/** The stretch playback loops, when it does: the selection, else the whole song. Clamped to the song. */
	#region(): { start: number; end: number } | null {
		if (!this.looping) return null;
		const start = clamp(this.loop?.start ?? 0, 0, this.duration);
		const end = clamp(this.loop?.end ?? this.duration, 0, this.duration);
		return end - start > 0.05 ? { start, end } : { start: 0, end: this.duration };
	}

	/** Select a stretch of the song (null clears it); while looping and playing, the passes are planned again from here. */
	setLoop(region: { start: number; end: number } | null): void {
		this.loop =
			region && region.end > region.start
				? { start: Math.max(0, region.start), end: region.end }
				: null;
		if (this.looping && this.playing) this.seek(this.#currentPosition());
	}
	/**
	 * The drag that selected a stretch has ended: the playhead goes to the
	 * stretch's start, as a click on a section's block does, so Play (the
	 * Space bar) starts there with Loop on or off, and a song that is
	 * playing goes there now (Kevin, 2026-12-08).
	 */
	goToSelection(): void {
		if (this.loop) this.seek(this.loop.start);
	}
	/** Loop the selection (or the whole song). Turned on with the playhead outside the selection, playback goes to its start. */
	setLooping(on: boolean): void {
		if (this.looping === on) return;
		this.looping = on;
		const region = this.#region();
		const pos = this.#currentPosition();
		const from = loopPlayStart(pos, region);
		if (from !== pos || this.playing) this.seek(from);
	}
	toggleLooping(): void {
		this.setLooping(!this.looping);
	}

	pause(): void {
		if (!this.playing) return;
		releasePlayback(this.#transport);
		this.#prelude?.cancel();
		this.#prelude = null;
		this.#streamStartAt = null;
		if (this.#streamPlayTimer) {
			clearTimeout(this.#streamPlayTimer);
			this.#streamPlayTimer = null;
		}
		this.#offset = this.#currentPosition();
		if (this.mode === "streamed") this.#mixer?.port.postMessage({ type: "pause" });
		this.#stopSources();
		cancelAnimationFrame(this.#raf);
		this.playing = false;
		this.position = this.#offset;
	}

	/** The rows in a new order (a member's drag, or a refreshed manifest); the audio graph does not care. */
	reorder(ids: string[]): void {
		const next = reorderById(this.stems, ids);
		if (next.some((s, i) => s !== this.stems[i])) this.stems = next;
	}

	toggle(): void {
		if (this.playing) this.pause();
		else if (this.status === "ready") void this.play();
		else if (this.lazy) this.#askToPlay();
	}

	/** Play pressed on a lazy player before the song is in: it is loaded and plays when ready; pressed again, it only loads. */
	#askToPlay(): void {
		this.playWanted = !this.playWanted;
		if (!this.playWanted) return;
		this.unlock();
		this.want();
	}

	/**
	 * Seeking = stop every source and reschedule from the new offset. While
	 * the song loads, the spot is kept for when it is in.
	 * `deselect` lets go of the selection first (a click on a row's timeline),
	 * so what plays on is planned once, without it.
	 */
	seek(seconds: number, opts: { deselect?: boolean } = {}): void {
		if (this.status === "loading") {
			// The rows are up from the manifest and take a click or a drag before the song is in:
			// where the playhead was put is kept, and Play starts there. (Dropped, a stretch selected
			// while a long song loaded showed its band and then played from the beginning.)
			if (opts.deselect) this.loop = null;
			this.#offset = clamp(seconds, 0, this.duration);
			this.position = this.#offset;
			return;
		}
		if (this.status !== "ready") return;
		if (opts.deselect) this.loop = null;
		const target = clamp(seconds, 0, this.duration);
		if (this.mode === "streamed") {
			// The worklet re-primes and runs on if it was playing; the generation drops the old chunks.
			this.#offset = target;
			this.position = target;
			this.#seekStream(target);
			return;
		}
		const wasPlaying = this.playing;
		if (wasPlaying) {
			this.#prelude?.cancel();
			this.#prelude = null;
			this.#stopSources();
			cancelAnimationFrame(this.#raf);
			this.playing = false;
		}
		this.#offset = target;
		this.position = target;
		if (wasPlaying) void this.#start(false);
	}

	/** Pan a stem, -1 (left) to 1 (right); the same 15 ms ramp as the faders. */
	setPan(id: string, value: number): void {
		const stem = this.stems.find((s) => s.id === id);
		if (!stem) return;
		this.#rememberMix();
		stem.pan = clamp(value, -1, 1);
		const ctx = this.#ctx;
		if (!ctx) return;
		if (this.mode === "streamed") {
			this.#mixer?.port.postMessage({ type: "pan", id, value: stem.pan });
			return;
		}
		this.#panners.get(id)?.set(stem.pan, RAMP);
	}

	setGain(id: string, value: number): void {
		const stem = this.stems.find((s) => s.id === id);
		if (!stem) return;
		this.#rememberMix();
		stem.gain = clamp(value, 0, FADER_MAX);
		this.#applyGains();
	}

	toggleMute(id: string): void {
		const stem = this.stems.find((s) => s.id === id);
		if (!stem) return;
		this.#rememberMix();
		stem.muted = !stem.muted;
		this.#applyGains();
	}

	toggleSolo(id: string): void {
		const stem = this.stems.find((s) => s.id === id);
		if (!stem) return;
		this.#rememberMix();
		stem.soloed = !stem.soloed;
		this.#applyGains();
	}

	setMaster(value: number): void {
		this.#rememberMix();
		this.master = clamp(value, 0, 1);
		const ctx = this.#ctx;
		const node = this.#masterNode;
		if (!ctx || !node) return;
		node.gain.cancelScheduledValues(ctx.currentTime);
		node.gain.setTargetAtTime(this.master, ctx.currentTime, RAMP);
	}

	#rememberMix(): void {
		if (this.#restoringMix) return;
		if (this.#mixHistory.remember(() => this.#mixSnap(), performance.now())) this.#syncMixHistory();
	}
	#mixSnap(): MixSnap {
		return {
			master: this.master,
			stems: this.stems.map((s) => ({
				id: s.id,
				gain: s.gain,
				pan: s.pan,
				muted: s.muted,
				soloed: s.soloed,
			})),
		};
	}
	#applyMixSnap(snap: MixSnap): void {
		this.#restoringMix = true;
		try {
			for (const m of snap.stems) {
				const stem = this.stems.find((s) => s.id === m.id);
				if (!stem) continue;
				this.setGain(m.id, m.gain);
				this.setPan(m.id, m.pan);
				if (stem.muted !== m.muted) this.toggleMute(m.id);
				if (stem.soloed !== m.soloed) this.toggleSolo(m.id);
			}
			this.setMaster(snap.master);
		} finally {
			this.#restoringMix = false;
		}
	}
	#syncMixHistory(): void {
		this.canUndoMix = this.#mixHistory.canUndo;
		this.canRedoMix = this.#mixHistory.canRedo;
	}
	/** The mix as it was before the last gesture (a drag, a knob turn, a mute…). */
	undoMix(): void {
		const snap = this.#mixHistory.undo(() => this.#mixSnap());
		if (snap) this.#applyMixSnap(snap);
		this.#syncMixHistory();
	}
	redoMix(): void {
		const snap = this.#mixHistory.redo(() => this.#mixSnap());
		if (snap) this.#applyMixSnap(snap);
		this.#syncMixHistory();
	}
	/** Forget the mix's history: after a load, once the listener's own mix is on it. */
	clearMixHistory(): void {
		this.#mixHistory.clear();
		this.#syncMixHistory();
	}

	/** A stem's decoded audio, for a zoomed row's detail (docs/stem-engine.md "Zoom"); null when streamed or not decoded yet. */
	bufferOf(id: string): AudioBuffer | null {
		return this.mode === "buffered" ? (this.#buffers.get(id) ?? null) : null;
	}

	/**
	 * Drop one stem without touching the others: its source (if playing), gain
	 * and buffer go, the track length shrinks if it was the longest. Used when
	 * a stem is removed on the server so the rest need not be decoded again.
	 */
	remove(id: string): void {
		for (const pass of this.#passes) {
			const source = pass.sources.get(id);
			if (!source) continue;
			try {
				source.stop();
			} catch {
				// never started / already ended
			}
			source.disconnect();
			pass.sources.delete(id);
		}
		this.#gains.get(id)?.disconnect();
		this.#gains.delete(id);
		this.#panners.get(id)?.disconnect();
		this.#panners.delete(id);
		this.#stemAnalysers.get(id)?.disconnect();
		this.#stemAnalysers.delete(id);
		this.#buffers.delete(id);
		// Either mode: the manifest is what a keep on this device keeps.
		this.#manifest = this.#manifest.filter((s) => s.id !== id);
		if (this.mode === "streamed") {
			this.#mixer?.port.postMessage({ type: "remove", id });
			this.#worker?.postMessage({ type: "remove", id });
		}
		this.stems = this.stems.filter((s) => s.id !== id);
		this.duration = this.stems.reduce((max, s) => Math.max(max, s.duration), 0);
		if (this.#offset > this.duration) this.seek(this.duration);
		this.#applyGains();
	}

	/** The decoded stems, for analysis (tempo, key) without fetching anything again. Empty until ready, and in streamed mode. */
	buffers(): AudioBuffer[] {
		return [...this.#buffers.values()];
	}

	/**
	 * The rendition URLs of the stems `decodedBuffers` answers with: in
	 * buffered mode the decoded stems' (a stem that failed to decode is in
	 * neither), in streamed mode the manifest's. The alignment features'
	 * cache key is built from them (utils/alignmentFeaturesKey.ts).
	 */
	sourceUrls(): string[] {
		const sources =
			this.mode === "streamed"
				? this.#manifest
				: this.#manifest.filter((s) => this.#buffers.has(s.id));
		return sources.map((s) => s.url);
	}

	/**
	 * Every stem decoded, for the analyses that need whole buffers (Scan
	 * stems, Detect chords): the held buffers when buffered; in streamed mode
	 * each rendition is fetched and decoded now, at the buffered rate, held
	 * only as long as the caller keeps them (docs/stem-streaming.md).
	 */
	async decodedBuffers(): Promise<AudioBuffer[]> {
		if (this.mode !== "streamed") return this.buffers();
		const out: AudioBuffer[] = [];
		for (const src of this.#manifest) {
			const res = await fetch(src.url);
			if (!res.ok) throw new Error(`${src.label}: ${res.status} ${res.statusText}`);
			const scratch = new OfflineAudioContext(1, 1, this.#sampleRate);
			out.push(await scratch.decodeAudioData(await res.arrayBuffer()));
		}
		return out;
	}

	/**
	 * What this device keeps of the song (audio/mediaCache.ts): its files'
	 * size, and how many of the loaded stems' renditions it lacks (a stem
	 * replaced since the keep, or one that would not fit); complete when
	 * none. Asked before a load there are no stems yet to lack. Null when it keeps nothing of the song, or the cache did not
	 * answer within `timeoutMs` (the player asks before a load and will not
	 * wait long).
	 */
	async keptOnDevice(
		songId: string,
		options: { timeoutMs?: number } = {},
	): Promise<{ bytes: number; complete: boolean; missing: number } | null> {
		const song = (await mediaCache.songs(options.timeoutMs)).find((s) => s.song === songId);
		if (!song) return null;
		const held = new Set(song.keys);
		const missing = this.#manifest.filter((s) => {
			const key = mediaCacheKey(s.url);
			return !key || !held.has(key);
		}).length;
		return { bytes: song.bytes, complete: missing === 0, missing };
	}

	/**
	 * Keep the song on this device ("keep on this device"): every loaded
	 * stem's rendition this device lacks is fetched, LOAD_CONCURRENCY at a
	 * time, and written under the song, then the song's other files (a
	 * replaced stem's old rendition) are dropped. From now on a load of the
	 * song reads its stems from disk. Throws when a fetch fails, or when the
	 * cache would not keep every stem (no room); `keeping` counts meanwhile
	 * and is cleared either way.
	 */
	async keepOnDevice(songId: string): Promise<{ bytes: number }> {
		this.keepSong = songId;
		const sources = this.#manifest.map((s) => ({ src: s, key: mediaCacheKey(s.url) }));
		// A stem without a key has no rendition name to keep under: say so, rather than the budget's message after a fetch of nothing.
		const unkeyed = sources.filter((s) => !s.key);
		if (unkeyed.length > 0)
			throw new Error(
				`${unkeyed.map((s) => s.src.label).join(", ")}: no playback file to keep on this device yet.`,
			);
		const held = new Set((await mediaCache.songs()).find((s) => s.song === songId)?.keys ?? []);
		const queue = sources.filter(
			(s): s is { src: StemSource; key: string } => !!s.key && !held.has(s.key),
		);
		this.keeping = { done: 0, total: queue.length };
		try {
			const workers = Array.from({ length: Math.min(LOAD_CONCURRENCY, queue.length) }, async () => {
				for (let next = queue.shift(); next; next = queue.shift()) {
					const res = await fetch(next.src.url);
					if (!res.ok) throw new Error(`${next.src.label}: ${res.status} ${res.statusText}`);
					await mediaCache.write(next.key, await res.arrayBuffer(), songId);
					if (this.keeping) this.keeping = { ...this.keeping, done: this.keeping.done + 1 };
				}
			});
			await Promise.all(workers);
			await mediaCache.prune(
				songId,
				sources.flatMap((s) => (s.key ? [s.key] : [])),
			);
		} finally {
			this.keeping = null;
		}
		const kept = await this.keptOnDevice(songId);
		if (!kept?.complete)
			throw new Error(
				"This device would not keep every stem of the song; its storage may be full.",
			);
		return { bytes: kept.bytes };
	}

	/** Stop keeping the song on this device: its files go, and later loads fetch every stem. */
	async forgetDevice(songId: string): Promise<void> {
		await mediaCache.forgetSong(songId);
		if (this.keepSong === songId) this.keepSong = null;
	}

	/**
	 * What is audible right now, for a server mixdown: each stem's effective
	 * gain (fader, mute and solo folded in; silent stems left out) and master.
	 */
	mix(): MixSnapshot {
		return {
			master: this.master,
			stems: this.stems
				.map((s) => ({ id: s.id, gain: this.#effectiveGain(s), pan: s.pan }))
				.filter((s) => s.gain > 0),
		};
	}

	/**
	 * The output's peak over the last analyser frame, 0 to 1: what is coming
	 * out of the master, whichever mode plays it (the browser tests check the
	 * streamed mode makes sound). The analyser is made on first use.
	 */
	meter(): number {
		if (!this.#analyser) return 0;
		const data = new Float32Array(this.#analyser.fftSize);
		this.#analyser.getFloatTimeDomainData(data);
		let peak = 0;
		for (const v of data) peak = Math.max(peak, Math.abs(v));
		return peak;
	}

	/** Forget a stem's clip (or every stem's and the master's, with no id); the lights go out. */
	resetClips(id?: string): void {
		const next: Record<string, MeterState> = {};
		for (const [k, v] of Object.entries(this.levels))
			next[k] = id === undefined || k === id ? { ...v, clipped: false } : v;
		this.levels = next;
		if (id === undefined) this.masterLevel = { ...this.masterLevel, clipped: false };
	}

	/**
	 * The meter loop: each frame, every stem's peak since the last (the
	 * analyser's latest frame when buffered, the worklet's reports when
	 * streamed) and the master's, through `nextMeter` for the fall, the hold
	 * and the clip memory. Runs while playing and for two seconds after, so
	 * the bars fall to rest; the clips stay.
	 */
	#startMeters(): void {
		cancelAnimationFrame(this.#meterFrame);
		this.#meterAt = performance.now();
		this.#meterFrame = requestAnimationFrame(this.#meterStep);
	}
	#meterStep = (): void => {
		const ctx = this.#ctx;
		if (!ctx) return;
		const now = performance.now();
		const dt = Math.min(0.1, (now - this.#meterAt) / 1000);
		this.#meterAt = now;
		const t = now / 1000;
		const buf = (this.#meterBuf ??= new Float32Array(2048));
		/** The analyser's latest frame: its peak and its RMS (the Stage's halo), linear. */
		const readOf = (analyser: AnalyserNode | undefined): { peak: number; rms: number } => {
			if (!analyser) return { peak: 0, rms: 0 };
			analyser.getFloatTimeDomainData(buf);
			let peak = 0;
			let sq = 0;
			const n = analyser.fftSize;
			for (let i = 0; i < n; i++) {
				const x = buf[i]!;
				const v = Math.abs(x);
				if (v > peak) peak = v;
				sq += x * x;
			}
			return { peak, rms: Math.sqrt(sq / n) };
		};
		const NONE = { peak: 0, rms: 0 };
		const next: Record<string, MeterState> = {};
		let moving = false;
		for (const stem of this.stems) {
			const read = !this.playing
				? NONE
				: this.mode === "streamed"
					? {
							peak: this.#streamPeaks.stems[stem.id] ?? 0,
							rms: this.#streamPeaks.rms[stem.id] ?? 0,
						}
					: readOf(this.#stemAnalysers.get(stem.id));
			const state = nextMeter(this.levels[stem.id] ?? METER_ZERO, read.peak, t, dt, read.rms);
			next[stem.id] = state;
			if (state.level > 0 || state.hold > 0 || state.rms > 1e-4) moving = true;
		}
		this.levels = next;
		const masterRead = !this.playing
			? NONE
			: this.mode === "streamed"
				? {
						peak: this.#streamPeaks.master * this.master,
						rms: this.#streamPeaks.masterRms * this.master,
					}
				: readOf(this.#analyser ?? undefined);
		this.masterLevel = nextMeter(this.masterLevel, masterRead.peak, t, dt, masterRead.rms);
		this.#streamPeaks = { stems: {}, master: 0, rms: {}, masterRms: 0 };
		if (this.playing || moving || this.masterLevel.level > 0)
			this.#meterFrame = requestAnimationFrame(this.#meterStep);
	};

	/** The label is display-only; changing it never needs a reload. */
	relabel(id: string, label: string): void {
		const stem = this.stems.find((s) => s.id === id);
		if (stem) stem.label = label;
	}

	/** The tint is display-only too (constants/stemTints.ts). */
	retint(id: string, tint: string | null): void {
		const stem = this.stems.find((s) => s.id === id);
		if (stem) stem.tint = tint;
	}

	/** Release everything, including the AudioContext. Call from component teardown. */
	dispose(): void {
		// Closed on purpose, mid-load or not: the next load is not to read this one as a tab that died.
		this.#loadLeft?.();
		this.#held = null;
		this.lazy = false;
		this.playWanted = false;
		this.#reset();
		this.#teardownStream();
		if (this.#ctx) void this.#ctx.close();
		this.#ctx = null;
		this.#masterNode = null;
		this.#analyser = null;
		this.status = "idle";
	}

	// ---- internals ---------------------------------------------------------

	/**
	 * The context's time at which song second `seconds` sounds, while
	 * playing: the click (stemClick.svelte.ts) schedules its beats on it, so
	 * they land with the stems' samples. Null when paused, or streamed while
	 * the counter is not running (buffering, or before the worklet's first
	 * report after a seek).
	 */
	clockAt(seconds: number): number | null {
		const ctx = this.#ctx;
		if (!ctx || !this.playing) return null;
		if (this.mode === "streamed") {
			if (this.buffering) return null;
			// Before the counter confirms it ran, the start it was asked for: a count-in's beats land on it.
			if (!this.#streamRunning)
				return this.#streamStartAt === null ? null : this.#streamStartAt + (seconds - this.#offset);
			return this.#streamReportedAt + (seconds - this.#streamSample / ctx.sampleRate);
		}
		const pass = this.#activePass();
		return pass ? pass.when + (seconds - pass.from) : this.#startedAt + (seconds - this.#offset);
	}
	/**
	 * Where the playhead is this instant, read from the context clock:
	 * `position` is the same value as of the last animation frame, which is
	 * stale between frames and stops moving in a background tab. Anything that
	 * plans against the clock (the click, at a loop's turn) reads this.
	 */
	playhead(): number {
		return this.#currentPosition();
	}
	/** The engine's own context, for anything that must sound on its clock (the click); null before the first load. */
	get audioContext(): AudioContext | null {
		return this.#ctx;
	}

	#currentPosition(): number {
		const ctx = this.#ctx;
		if (!ctx || !this.playing) return this.#offset;
		if (this.mode === "streamed") {
			// The worklet's counter as last reported, run forward on the context clock unless it is buffering.
			const since =
				this.buffering || !this.#streamRunning
					? 0
					: Math.max(0, ctx.currentTime - this.#streamReportedAt);
			return Math.min(this.duration, this.#streamSample / ctx.sampleRate + since);
		}
		// Before `when` has elapsed, currentTime < when; clamp so we never go backwards.
		const pass = this.#activePass();
		if (!pass) return this.#offset + Math.max(0, ctx.currentTime - this.#startedAt);
		return Math.min(pass.to ?? this.duration, pass.from + Math.max(0, ctx.currentTime - pass.when));
	}

	#tick = (): void => {
		const pos = this.#currentPosition();
		const region = this.#region();
		const ctx = this.#ctx;
		if (this.mode === "streamed") {
			// Streamed, the seam is a seek: the worklet re-primes at the start (a short gap).
			if (region && pos >= region.end - 0.02) {
				this.seek(region.start);
				this.#raf = requestAnimationFrame(this.#tick);
				return;
			}
		} else if (ctx) {
			const last = this.#passes.at(-1);
			if (region && last && last.to !== null && !last.chained) {
				const ends = last.when + (last.to - last.from);
				if (ctx.currentTime > ends - 0.5) {
					this.#startPass(ctx, region.start, ends, region.end);
					last.chained = true;
				}
			}
			if (pos >= this.duration && !(last && last.to !== null)) {
				// Reached the end: stop cleanly and park at the end so play() restarts from 0.
				this.#stopSources();
				this.playing = false;
				this.#offset = this.duration;
				this.position = this.duration;
				return;
			}
			// Passes that have ended are let go (their sources stopped themselves).
			if (this.#passes.length > 2) {
				const active = this.#activePass();
				this.#passes = this.#passes.filter((p) => p === active || p.when > ctx.currentTime);
			}
		}
		this.position = pos;
		this.#raf = requestAnimationFrame(this.#tick);
	};

	#stopSources(): void {
		for (const pass of this.#passes)
			for (const source of pass.sources.values()) {
				try {
					source.stop();
				} catch {
					// stop() throws if the source never started or already ended — harmless
				}
				source.disconnect();
			}
		this.#passes = [];
	}

	/** Mute wins; otherwise any solo silences everything not soloed. */
	#effectiveGain(stem: StemState): number {
		if (stem.muted) return 0;
		if (this.anySolo && !stem.soloed) return 0;
		return stem.gain;
	}

	/**
	 * Push fader/mute/solo state into the GainNodes.
	 * @param immediate Set values directly (initial load) instead of ramping.
	 */
	#applyGains(immediate = false): void {
		const ctx = this.#ctx;
		if (!ctx) return;
		if (this.mode === "streamed") {
			for (const stem of this.stems) {
				this.#mixer?.port.postMessage({
					type: "gain",
					id: stem.id,
					value: this.#effectiveGain(stem),
					immediate,
				});
				this.#mixer?.port.postMessage({ type: "pan", id: stem.id, value: stem.pan, immediate });
			}
			return;
		}
		const now = ctx.currentTime;
		for (const stem of this.stems) {
			const node = this.#gains.get(stem.id);
			if (!node) continue;
			const target = this.#effectiveGain(stem);
			if (immediate) {
				node.gain.value = target;
			} else {
				// Ramp instead of jumping to avoid clicks when muting mid-note.
				node.gain.cancelScheduledValues(now);
				node.gain.setTargetAtTime(target, now, RAMP);
			}
		}
	}

	#reset(): void {
		this.pause();
		this.loop = null;
		this.looping = false;
		cancelAnimationFrame(this.#raf);
		this.#teardownStream();
		this.#manifest = [];
		for (const node of this.#gains.values()) node.disconnect();
		this.#gains.clear();
		for (const node of this.#panners.values()) node.disconnect();
		this.#panners.clear();
		for (const node of this.#stemAnalysers.values()) node.disconnect();
		this.#stemAnalysers.clear();
		cancelAnimationFrame(this.#meterFrame);
		this.levels = {};
		this.masterLevel = METER_ZERO;
		this.#buffers.clear();
		this.stems = [];
		this.mixPeaks = [];
		this.mixWave = null;
		this.duration = 0;
		this.position = 0;
		this.#offset = 0;
		this.error = null;
	}
}
