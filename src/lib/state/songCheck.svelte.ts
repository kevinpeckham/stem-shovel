import { alignmentFeaturesKey } from "#lib/utils/alignmentFeaturesKey.js";
import { alignChartInBrowser, type ChartAlignment } from "#lib/audio/alignChartInBrowser.js";
import {
	analyse,
	combineFeatures,
	combineKeySegments,
	detectKeys,
	extractFeatures,
	extractKeySegments,
	type Detection,
	type KeyChange,
} from "#lib/audio/analysis.js";
import type { StemEngine } from "#lib/audio/engine.svelte.js";
import { barSecondsAt, snapToAnchor, snapToDownbeat } from "#lib/audio/measures.js";
import { songGrid } from "#lib/utils/barGridOfTiming.js";
import type { TimingMap } from "@barmark/sync";
import {
	SONG_CHANGE_KINDS,
	SONG_CHANGE_LABELS,
	type SongChangeKind,
} from "#lib/constants/songChanges.js";
import {
	askAiAboutSong,
	chartBarsOf,
	chordsKey,
	fillChanges,
	saveChanges,
	saveChartTiming,
} from "#lib/remote/songs.remote.js";
import type { AiAnswer } from "#lib/server/aiDetect.js";
import { showsSong, type SongTarget } from "#lib/utils/showsSong.js";
import { notify } from "#lib/state/notifications.svelte.js";
import type { SongChanges } from "#lib/state/songChanges.svelte.js";
import { alignedPlacements } from "#lib/utils/alignedPlacements.js";
import { alignmentFitReasons } from "#lib/utils/alignmentFitReasons.js";
import { barmarkKey } from "#lib/utils/barmarkKey.js";
import { chartAlignInput } from "#lib/utils/chartAlignInput.js";
import { timingOfText } from "#lib/utils/timingOfText.js";
import { errorMessage } from "#lib/utils/errorMessage.js";
import { formatSongChange } from "#lib/utils/formatSongChange.js";
import { keyLine } from "#lib/utils/keyLine.js";
import { keyWindows } from "#lib/utils/keyWindows.js";
import { placeAnswerByAlignment, type PlacedAnswer } from "#lib/utils/placeAnswerByAlignment.js";
import type { AlignedChart } from "#lib/utils/placedSections.js";
import { scanOffer, type ScanLadder, type ScanOffer } from "#lib/utils/scanOffer.js";
import { tempoAlternatesText, tempoRungText } from "#lib/utils/tempoRungText.js";
import type { SongChange } from "#lib/val/SongChangeSchema.js";
import * as Effect from "effect/Effect";
import * as Schedule from "effect/Schedule";

/** What the song check reads of the song (the page's data). */
export interface CheckedSong {
	id: string;
	/** The arrangement shown (null or absent for Main): a save writes its settings. Scan and detection run on Main only for now (MAIN_ONLY). */
	arrangementId?: string | null;
	changes: SongChange[];
	sections: { start: number }[];
	startAt: number | null;
	/** The chart's timing map, and whether the player's grid follows it (barGridOfTiming). */
	chartTiming?: TimingMap | null;
	useChartTiming?: boolean;
}

/** What the page supplies: functions for whatever follows its data and the player. */
export interface SongCheckOptions {
	song: () => CheckedSong;
	/** The Stem Player's engine, once it has mounted. */
	engine: () => StemEngine | null;
	/** Whether the AI is at hand for this song. */
	aiAvailable: () => boolean;
	/** The song has a chart the AI can read with the mix (a score, or its chord chart). */
	hasScore: () => boolean;
	/** The tempo, key and time signature rows a scan or an answer writes. */
	changes: SongChanges;
	/** After a save: the page's data again (refreshAll). */
	onsaved: () => Promise<void>;
	/** Show the settings' Tempo & key tab, where an answer that came unasked is offered. */
	showTab: () => void;
}

/** A scan's result for the card: what is offered (or was applied), described. */
interface ScanResult {
	detection: Detection;
	/** The keys through the song, a change each (one for a song that stays put). */
	keys: KeyChange[];
	/** The rows a Replace writes: all of them, or only those that differ when the tempo sits on the declared one's ladder. */
	values: SongChange[];
	/** The declared tempo matched on its ladder (docs/tempo-grid-plan.md), with the declared bpm; null when it did not or there is none. */
	ladder: ScanLadder | null;
	summary: string;
	/** The detection's other rungs ("or 224 counted in eighths"), when the tempo is among the values. */
	alternates: string;
	current: string;
	applied: boolean;
	/** Where the keys came from: the song's chords when they are read and sure (docs/audio-engine.md, "The key from the chords"), else the stems' pitch content. */
	keyFrom: "stems" | "chords";
	/** Who suggests the offered rows, as the card begins its sentence: "The stems", "The chords", "The stems and the chords", or "They" after a line saying the stems agree on the tempo. */
	suggester: string;
}

/** After an upload the mix renders in the background; the check waits for it this long. */
const MIX_WAIT_TRIES = 18;
const MIX_WAIT_MS = 10_000;

/** A promise as an Effect, its rejection kept as the error (not wrapped in Cause.UnknownError). */
const attempt = <A>(thunk: () => PromiseLike<A>) =>
	Effect.tryPromise({ try: thunk, catch: (e) => e });

/** 409: the mix is not rendered yet (renditions still transcoding after an upload). */
const mixPending = (e: unknown) => (e as { status?: unknown } | null)?.status === 409;

/** What a scan would write: tempo and time signature at 0:00, and the keys where each begins (spelled as barmark writes a key: the detector's "E♭ major" is "Eb"). */
function scanChanges(d: Detection, keys: KeyChange[]): SongChange[] {
	return [
		...(d.tempo.bpm
			? [{ kind: "tempo" as const, start: 0, value: String(Math.round(d.tempo.bpm)) }]
			: []),
		...keys.map((k) => ({ kind: "key" as const, start: k.start, value: barmarkKey(k.value) })),
		...(d.tempo.bpm ? [{ kind: "meter" as const, start: 0, value: d.meter.value }] : []),
	];
}
/** "counted in eighths": how the declared tempo counts the heard grid at this rung. */
const countedAs = (factor: number) => tempoRungText(0, factor).replace(/^\S+\s+/, "");
/** "112 bpm · D major · 4/4 (or 224 counted in eighths)": the summary with the tempo's other rungs. */
function withAlternates(summary: string, d: Detection): string {
	const alt = tempoAlternatesText(d.tempo);
	return alt ? `${summary} (${alt})` : summary;
}
/** The upload-time notice for a song that keeps its own settings. */
function keptNotice(summary: string, ladder: ScanLadder | null): string {
	if (!ladder) return `Detected ${summary}; the song's own settings are kept`;
	if (ladder.factor === 1) return `Detected ${summary}: it agrees with the song's settings (kept)`;
	return `Detected ${summary}: it agrees with the song's ${ladder.declared} bpm ${countedAs(ladder.factor)} (kept)`;
}
/** "Tempo, key and time signature", for the kinds among the rows. */
function kindsText(rows: SongChange[]): string {
	const names = SONG_CHANGE_KINDS.filter((k) => rows.some((r) => r.kind === k)).map((k) =>
		SONG_CHANGE_LABELS[k].toLowerCase(),
	);
	const list =
		names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
	return list.charAt(0).toUpperCase() + list.slice(1);
}
/** "120 bpm · C major (also A♭ major) · 4/4", one entry per kind. */
const describe = (rows: SongChange[]) =>
	SONG_CHANGE_KINDS.map((kind) => {
		if (kind === "key") return keyLine(rows);
		const c = rows.find((r) => r.kind === kind && r.start === 0);
		return c ? formatSongChange(c) : "";
	})
		.filter((x) => x !== "")
		.join(" · ") || "nothing";
/** The scan result for the card: what is offered (or was applied), described, beside the song's current rows. */
function scanResultOf(
	detection: Detection,
	keys: KeyChange[],
	offer: ScanOffer,
	applied: boolean,
	current: SongChange[],
	keyFrom: ScanResult["keyFrom"],
): ScanResult {
	const kinds = new Set(offer.values.map((r) => r.kind));
	const chords = keyFrom === "chords" && kinds.has("key");
	const suggester = !chords
		? offer.ladder
			? "They"
			: "The stems"
		: kinds.size === 1
			? "The chords"
			: "The stems and the chords";
	return {
		detection,
		keys,
		values: offer.values,
		ladder: offer.ladder,
		summary: describe(offer.values),
		alternates: kinds.has("tempo") ? tempoAlternatesText(detection.tempo) : "",
		current: applied ? "" : describe(current.filter((c) => kinds.has(c.kind))),
		applied,
		keyFrom,
		suggester,
	};
}

/** An answer's rows at 0:00: what the chart states (no row where it has no tempo mark or time signature, or marks no meter); the key as barmark spells it. */
function answerAt0(answer: AiAnswer): { kind: SongChangeKind; value: string }[] {
	return [
		...(answer.tempo === null
			? []
			: [{ kind: "tempo" as const, value: String(Math.round(answer.tempo)) }]),
		...(answer.key ? [{ kind: "key" as const, value: barmarkKey(answer.key) }] : []),
		...(answer.meter === null || answer.meter === "free"
			? []
			: [{ kind: "meter" as const, value: answer.meter }]),
	];
}

/**
 * The song settings' Tempo & key checks (SongTempoKeyTab.svelte): "Scan
 * stems" (the upload-time detector again on the player's buffers, or the AI
 * reading the chart when the song has one), "Ask AI to check" (the model
 * reads the song's score beside the rendered mix and places its keys, time
 * signature and tempo marks, src/lib/server/aiDetect.ts; docs/audio-engine.md
 * "The song-check reads the chart"), the uploader's detection, and the chart
 * aligned to the stems. Answers go into the SongChanges rows and are saved.
 */
export class SongCheck {
	scanning = $state(false);
	scanResult = $state<ScanResult | null>(null);
	aiBusy = $state(false);
	aiAnswer = $state<PlacedAnswer | null>(null);
	aiError = $state<string | null>(null);
	/** The answer came unasked: Scan stems or an upload on a song with a chart. */
	#aiAuto = false;
	#opts: SongCheckOptions;

	constructor(opts: SongCheckOptions) {
		this.#opts = opts;
	}

	/** Where a save goes: the song, and the arrangement shown (its own settings on an alternate). */
	#target(): SongTarget {
		const { id, arrangementId = null } = this.#opts.song();
		return { id, arrangementId };
	}

	/**
	 * Whether the page still shows the song (and arrangement) something was
	 * begun on. The song page's component is kept from one song to the next,
	 * and an upload, a scan or the AI's check outlives the visit: without
	 * this, an answer for one song was saved to whichever song was on screen
	 * when it came (a user's report, 2026-11-30: stems uploaded to one new
	 * song, the next opened while they went up, and the key landed there).
	 */
	#shows(target: SongTarget): boolean {
		return showsSong(() => this.#opts.song(), target);
	}

	/** The song the results held are for. */
	#resultsFor: string | null = null;

	/** From the page's afterNavigate: what was read for one song is dropped when the page shows another. */
	followSong = () => {
		const { id } = this.#opts.song();
		if (this.#resultsFor !== null && this.#resultsFor !== id) {
			this.scanResult = null;
			this.aiAnswer = null;
			this.aiError = null;
		}
		this.#resultsFor = id;
	};

	/** "The stems agree with your 224 bpm (heard as 112, counted in eighths)." */
	agreementText(ladder: ScanLadder, d: Detection): string {
		if (ladder.factor === 1) return `The stems agree with your ${ladder.declared} bpm.`;
		return `The stems agree with your ${ladder.declared} bpm (heard as ${Math.round(d.tempo.bpm)}, ${countedAs(ladder.factor)}).`;
	}

	/** An answer as one line: "96 bpm · C major (also A♭ major, F major) · 4/4"; tempo and meter only where the chart states them. */
	aiLine(a: AiAnswer): string {
		const keys = [a.key, ...a.keyChanges.map((c) => c.key)].filter(
			(k, i, all) => k && all.indexOf(k) === i,
		);
		const key = keys.length > 1 ? `${keys[0]} (also ${keys.slice(1).join(", ")})` : (keys[0] ?? "");
		return [
			a.tempo === null ? null : `${Math.round(a.tempo)} bpm`,
			key,
			a.meter === "free" ? "no meter" : a.meter,
		]
			.filter(Boolean)
			.join(" · ");
	}

	/**
	 * The chart aligned to the decoded stems in a worker (@barmark/listen's
	 * `alignChart`, stem-bench Study 12; no AI): its placements and the chart
	 * parser's warnings, or why it could not be aligned. A failure in the
	 * worker, or a refusal before the warping, rejects with a sentence; the
	 * callers handle it. The song's own chart, aligned, is kept as its timing
	 * map in passing.
	 */
	alignChart = async (): Promise<AlignedChart> => {
		const song = this.#opts.song();
		const chart = await chartBarsOf({ id: song.id });
		if (chart.bars === null) return { reason: chart.reason };
		const engine = this.#opts.engine();
		if (engine?.status !== "ready") return { reason: "audio" };
		const buffers = await engine.decodedBuffers();
		// The recording's features are cached per set of renditions, at the mix's rate (the first buffer's).
		const key = buffers[0]
			? alignmentFeaturesKey(engine.sourceUrls(), buffers[0].sampleRate)
			: null;
		// The package aligns the chart's text (a copy in the song's meter when the chart sets none).
		const input = chartAlignInput(chart.text, song.changes, song.startAt);
		const aligned = await alignChartInBrowser(input, buffers, key);
		if (chart.source === "chart" && input.declared) this.#keepTiming(song.id, chart.text, aligned);
		// Placed from the app's own bars of the chart (sections named in words, tempo in the song's unit).
		return {
			placements: alignedPlacements(aligned.alignment, chart.bars),
			warnings: chart.warnings,
		};
	};

	/**
	 * The aligned chart's timing map posted (`saveChartTiming`) when the
	 * package kept one: it checks against the chart, the alignment fits the
	 * recording and the song's declared bar, and the chart is this recording
	 * (the same-piece gate). Called only for a song with a tempo and a time
	 * signature (the fit's declared bar). A map the package clamped to the
	 * recording, its bars past the recording's end cut (`bars-cut`), is kept
	 * as it is: the player follows it to where the recording stops. An
	 * alignment that does not fit says why in a notice; any other failure is
	 * silent: the alignment's purpose is placing the settings, the map is a
	 * by-product. A map of a copy aligned in the song's meter is carried back
	 * to the saved `text` (`timingOfText`); none when the two do not play the
	 * same bars.
	 */
	#keepTiming(id: string, text: string, aligned: ChartAlignment) {
		if (aligned.timing) {
			const timing = timingOfText(aligned.timing, text);
			if (timing) saveChartTiming({ id, timing }).catch(() => {});
			return;
		}
		const reasons = alignmentFitReasons(aligned.refusals);
		if (reasons.length === 0) return;
		notify(
			`The chart's alignment did not fit the recording well enough to keep as bar timing: ${reasons.join("; ")}.`,
			{ kind: "info", timeout: 10000 },
		);
	}

	/**
	 * Where the keys are read: at the song's sections when it has two or more
	 * (a key change lands on a section line as a rule), else every half
	 * minute, which finds a change in a song without sections at the cost of
	 * a coarser start.
	 */
	#keyBoundaries(): number[] {
		const song = this.#opts.song();
		const sections = song.sections.map((s) => s.start).filter((t) => t > 0);
		if (sections.length >= 1 && song.sections.length >= 2) return [0, ...sections];
		return keyWindows(this.#opts.engine()?.duration ?? 0);
	}

	/** "Scan stems": fills empty settings straight away; offers to replace filled ones. */
	scanStems = async () => {
		const engine = this.#opts.engine();
		if (!engine || engine.status !== "ready") return;
		// With a chart and the AI at hand, the AI reads the chart and listens; the stems only when it cannot.
		if (await this.#chartFirst()) return;
		this.scanning = true;
		this.scanResult = null;
		try {
			await this.#scan(engine);
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
		} finally {
			this.scanning = false;
		}
	};

	/** On a song with a chart and the AI at hand: whether the AI answered in the stems' place. */
	async #chartFirst(): Promise<boolean> {
		if (!this.#opts.hasScore() || !this.#opts.aiAvailable() || this.aiBusy) return false;
		return this.askAiWithScore();
	}

	/** The detector on the player's buffers: set at once on a song without settings, else offered. */
	async #scan(engine: StemEngine) {
		// Yield first so the button repaints; the analysis blocks the thread for a moment.
		const target = this.#target();
		await new Promise((r) => setTimeout(r, 30));
		const buffers = await engine.decodedBuffers();
		// The page moved to another song while the stems decoded: this scan was the other one's.
		if (!this.#shows(target)) return;
		const combined = combineFeatures(buffers.map((b) => extractFeatures(b)));
		if (!combined) return;
		// On a song with no settings the stems' grid is saved as read; the finer-bar rule (v0.258.0) came out after Study 40 found the detector's ×2 rung the wrong octave as often as the right one.
		const fresh = this.#opts.song().changes.length === 0;
		const detection = analyse(combined);
		// The key per section (or half minute), so a song that moves through keys gets each where it begins (docs/audio-engine.md, "Several keys").
		const boundaries = this.#keyBoundaries();
		const heard = detectKeys(
			combineKeySegments(buffers.map((b) => extractKeySegments(b, boundaries))),
		);
		// The chords name a key where the stems' pitch content cannot (a part resting on the fifth): theirs when they are read and sure.
		const fromChords = await this.#chordsKeys(target);
		if (!this.#shows(target)) return;
		const keys = fromChords ?? heard;
		const keyFrom = fromChords ? "chords" : "stems";
		const values = scanChanges(detection, keys);
		if (values.length === 0) {
			notify("Nothing could be detected from these stems", { kind: "info" });
			return;
		}
		// On the declared tempo's ladder the tempo agrees: offer only what differs (docs/tempo-grid-plan.md). Read before a first fill saves the rows.
		const offer = scanOffer(detection, values, this.#opts.song().changes);
		if (fresh) {
			await saveChanges({ ...target, changes: values, fromStems: true });
			if (!this.#shows(target)) return;
			await this.#opts.onsaved();
			this.#opts.changes.reset();
			notify(
				keyFrom === "chords"
					? "Tempo and time signature set from the stems, the key from the chords"
					: "Tempo, key and time signature set from the stems",
			);
		}
		this.scanResult = scanResultOf(
			detection,
			keys,
			offer,
			fresh,
			this.#opts.song().changes,
			keyFrom,
		);
	}

	/**
	 * The song's keys as its chords give them, for a scan: null when the
	 * chords are not read for the current mix, the read is unsure, the
	 * request fails (the stems' own key stands), or the scan is an
	 * alternate arrangement's (the chords are read from Main's mix).
	 */
	async #chordsKeys(target: SongTarget): Promise<KeyChange[] | null> {
		if (target.arrangementId !== null) return null;
		try {
			const read = await chordsKey({ id: target.id });
			if (!read?.sure || read.keys.length === 0) return null;
			return read.keys.map((k) => ({ ...k, confidence: 1 }));
		} catch {
			return null;
		}
	}

	replaceFromScan = async () => {
		if (!this.scanResult) return;
		const values = this.scanResult.values;
		const replaced = values.map((r) => r.kind);
		// The scan's keys cover the whole song, so every key change goes; tempo and meter only at 0:00, as before.
		const kept = this.#opts
			.song()
			.changes.filter((c) => !(replaced.includes(c.kind) && (c.kind === "key" || c.start === 0)));
		try {
			await saveChanges({ ...this.#target(), changes: [...kept, ...values] });
			await this.#opts.onsaved();
			this.#opts.changes.reset();
			const chords = this.scanResult.keyFrom === "chords" && replaced.includes("key");
			const from = !chords
				? "the stems"
				: replaced.length === 1
					? "the chords"
					: "the stems and the chords";
			notify(`${kindsText(values)} replaced from ${from}`);
			this.scanResult = { ...this.scanResult, applied: true };
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
		}
	};

	/**
	 * What the uploader heard in a batch of stems. A song with no tempo, key
	 * or time signature yet gets them as its first changes; one that has them
	 * only hears the detection, so nothing typed is overwritten.
	 */
	applyDetection = async (d: Detection, keys: KeyChange[] = [], uploadedTo?: SongTarget) => {
		// The keys through the song where it moves (every ten seconds of the batch), else the one key the whole batch gave.
		const keyChanges = keys.length
			? keys
			: d.key.value
				? [{ start: 0, value: d.key.value, confidence: d.key.confidence }]
				: [];
		const changes = scanChanges(d, keyChanges);
		if (changes.length === 0) return;
		const summary = describe(changes);
		if (uploadedTo && !this.#shows(uploadedTo))
			return this.#applyElsewhere(uploadedTo, summary, changes);
		const song = this.#opts.song();
		if (song.changes.length > 0) {
			notify(keptNotice(summary, scanOffer(d, changes, song.changes).ladder), {
				kind: "info",
			});
			return;
		}
		const target = this.#target();
		try {
			// Nobody reviewed this: the key is the app's own, and the chords' read may take its place.
			await saveChanges({ ...target, changes, fromStems: true });
			await this.#opts.onsaved();
			// The page may have left while it saved: the rows and the chart's check are the page's, the notice is the song's.
			const here = this.#shows(target);
			if (here) this.#opts.changes.reset();
			notify(
				`Detected ${withAlternates(summary, d)} — set as the song's tempo, key and time signature. Change them in settings.`,
				{
					timeout: 12_000,
				},
			);
			if (here) void this.checkWithScore();
		} catch (e) {
			notify(`Detected ${summary}, but it could not be saved: ${errorMessage(e)}`, {
				kind: "error",
			});
		}
	};

	/**
	 * An upload's detection for a song the page has left: the server sets it
	 * as that song's tempo, key and time signature if it still has none (the
	 * page holds another song's rows now, so it cannot tell), and the notice
	 * says which song it was about.
	 */
	async #applyElsewhere(target: SongTarget, summary: string, changes: SongChange[]) {
		const where = `Detected ${summary} for the song you uploaded to`;
		try {
			const { filled } = await fillChanges({ ...target, changes, fromStems: true });
			if (filled)
				notify(`${where} — set as its tempo, key and time signature`, { timeout: 12_000 });
			else notify(`${where}; its own settings are kept`, { kind: "info" });
		} catch (e) {
			notify(`${where}, but it could not be saved: ${errorMessage(e)}`, { kind: "error" });
		}
	}

	/**
	 * The song-check: the model's answer, its key and tempo changes then placed by aligning
	 * the chart to the stems when it can (stem-bench Study 12). The alignment never breaks the
	 * check: when it cannot run or fails, the model's placement stays. An Effect whose error
	 * is the AI call's rejection as it came (a 409 while the mix renders), so it can be retried.
	 */
	#checkSong(target: SongTarget): Effect.Effect<PlacedAnswer, unknown> {
		return Effect.gen({ self: this }, function* () {
			const answer = yield* attempt(() => askAiAboutSong({ id: target.id }));
			// The chart is aligned to the player's stems: only while the page still shows this song.
			if (!this.#opts.hasScore() || !this.#shows(target)) return answer;
			return yield* attempt(() => this.#placed(answer)).pipe(Effect.orElseSucceed(() => answer));
		});
	}

	/** The answer's changes placed by the chart aligned to the stems; as it came when the chart has no placements. */
	async #placed(answer: AiAnswer): Promise<PlacedAnswer> {
		const aligned = await this.alignChart();
		return "placements" in aligned ? placeAnswerByAlignment(answer, aligned.placements) : answer;
	}

	/** The song-check once, as a promise for the button handlers (it rejects with the AI call's error). */
	#checkOnce = (target: SongTarget) => Effect.runPromise(this.#checkSong(target));

	/** "Ask AI to check": "Use these" puts the answer into the rows and saves them. */
	askAi = async () => {
		this.#aiAuto = false;
		this.aiBusy = true;
		this.aiError = null;
		const target = this.#target();
		try {
			const answer = await this.#checkOnce(target);
			if (this.#shows(target)) this.aiAnswer = answer;
		} catch (e) {
			if (this.#shows(target)) this.aiError = errorMessage(e);
		} finally {
			this.aiBusy = false;
		}
	};

	/**
	 * "Scan stems" on a song with a score: the AI reads the chart and listens
	 * to the mix, and the answer is set at once when the song has no settings
	 * yet, else offered under the rows. False when it could not answer (the
	 * mix not rendered yet, the gateway down), so the stems are scanned instead.
	 */
	askAiWithScore = async (): Promise<boolean> => {
		notify("This song has a chart; asking the AI to read it and listen", { kind: "info" });
		this.#aiAuto = true;
		this.aiBusy = true;
		this.aiError = null;
		const target = this.#target();
		try {
			const answer = await this.#checkOnce(target);
			// The page moved to another song while the model read: answered, for a song no longer shown.
			if (!this.#shows(target)) return true;
			this.aiAnswer = answer;
			this.#opts.showTab();
			if (answer.warnings?.length)
				// A doubtful read anchors nothing unasked (stem-bench Study 5): the card shows what looked wrong.
				notify(
					`The AI's reading of the chart looks off: ${answer.warnings[0]} Open settings to review it.`,
					{ kind: "error" },
				);
			else if (this.#opts.song().changes.length === 0) await this.useAiAnswer();
			else
				notify(`The AI read the chart: ${this.aiLine(answer)}; open settings to use its answer`, {
					kind: "info",
					timeout: 12_000,
				});
			return true;
		} catch (e) {
			// On another song by now: nothing to say here, and its stems are not the ones to scan instead.
			if (!this.#shows(target)) return true;
			const status = (e as { status?: unknown }).status;
			notify(
				status === 409
					? "The mix is still rendering; scanning the stems meanwhile"
					: `${errorMessage(e)}; scanning the stems instead`,
				{ kind: "info" },
			);
			this.#aiAuto = false;
			return false;
		} finally {
			this.aiBusy = false;
		}
	};

	/**
	 * After the detector has set an uploaded song's settings and the song has
	 * a chart: the AI reads the chart beside the mix once it is rendered, and
	 * its answer replaces the detector's (the detector's replaced nothing: the
	 * song had no settings before this upload). The old close-call check on a
	 * scoreless song is gone: blind, the model only read the detector's meter
	 * back (docs/audio-engine.md, "The song-check reads the chart").
	 */
	checkWithScore = async () => {
		if (!this.#opts.aiAvailable() || this.aiBusy || !this.#opts.hasScore()) return;
		notify("This song has a chart; asking the AI to read it and listen", { kind: "info" });
		this.#aiAuto = true;
		this.aiBusy = true;
		this.aiError = null;
		const target = this.#target();
		try {
			await this.#checkOnceMixed(target);
		} catch (e) {
			const status = (e as { status?: unknown }).status;
			this.#aiAuto = false;
			// The page shows another song by now: its notices are not this one's.
			if (!this.#shows(target)) return;
			if (status === 409) {
				notify("The mix is still rendering; use Ask AI to check once it is ready", {
					kind: "info",
				});
			} else this.aiError = errorMessage(e);
		} finally {
			this.aiBusy = false;
		}
	};

	/**
	 * The song-check, waiting for the mix to render a while: an Effect retry
	 * while the error is a 409, every MIX_WAIT_MS up to MIX_WAIT_TRIES attempts
	 * in all; any other error, or the last 409, rejects as it came. Its answer
	 * then used at once.
	 */
	async #checkOnceMixed(target: SongTarget) {
		const answer = await Effect.runPromise(
			this.#checkSong(target).pipe(
				Effect.retry({
					schedule: Schedule.spaced(MIX_WAIT_MS),
					times: MIX_WAIT_TRIES - 1,
					// Not for a song the page has left.
					while: (e) => mixPending(e) && this.#shows(target),
				}),
			),
		);
		// The wait for the mix can run minutes: the answer is the song's it was asked about, and only shown there.
		if (!this.#shows(target)) return;
		this.aiAnswer = answer;
		this.#opts.showTab();
		this.aiBusy = false;
		await this.useAiAnswer();
	}

	/** Fill the rows from the model's answer and save at once (a bug report: filling alone looked like nothing happened). */
	useAiAnswer = async () => {
		const answer = this.aiAnswer;
		if (!answer) return;
		const changes = this.#opts.changes;
		const editPos = changes.editPos;
		const song = this.#opts.song();
		// Rows at 0:00 for what the chart states, plus a tempo row at each of its later marks; other rows stay.
		const at0 = answerAt0(answer);
		const replaced = at0.map((r) => r.kind);
		// The model places a change by ear, often a beat early (a chord on the "and" of four); snap each to the bar
		// line on the grid the answer itself makes, or the chart's timing map's when the song follows it
		// (docs/audio-engine.md, "Snapped to the bar").
		const grid = songGrid(
			[
				...at0.map((r) => ({ ...r, start: 0 })),
				...answer.tempoChanges.map((c) => ({
					kind: "tempo" as const,
					start: c.at,
					value: String(Math.round(c.bpm)),
				})),
			],
			song.startAt,
			song.chartTiming ?? null,
			song.useChartTiming ?? false,
		);
		// … and a key change within a bar of a section's start belongs to that section (they line up in practice).
		const sectionStarts = song.sections.map((s) => s.start);
		const snap = (at: number) => {
			if (!grid) return at;
			const bar = snapToDownbeat(grid, at);
			return snapToAnchor(bar, sectionStarts, barSecondsAt(grid, bar));
		};
		// Every earlier key change goes when the model names the keys through the song; the later tempo
		// rows go only when the chart spoke about tempo at all (its tempo is null otherwise, and the song's own rows stay).
		const keysToo = answer.keyChanges.length > 0;
		const tempoToo = answer.tempo !== null;
		const rows = changes.rows.filter(
			(r) =>
				!(
					(r.seconds === 0 && replaced.includes(r.kind)) ||
					(tempoToo && r.kind === "tempo" && r.seconds !== 0) ||
					(keysToo && r.kind === "key")
				),
		);
		for (const { kind, value } of at0) {
			rows.push({ time: editPos(0), shown: editPos(0), seconds: 0, kind, value });
		}
		for (const c of answer.tempoChanges) {
			const at = snap(c.at);
			rows.push({
				time: editPos(at),
				shown: editPos(at),
				seconds: at,
				kind: "tempo",
				value: String(Math.round(c.bpm)),
			});
		}
		for (const c of answer.keyChanges) {
			const at = snap(c.at);
			rows.push({
				time: editPos(at),
				shown: editPos(at),
				seconds: at,
				kind: "key",
				value: barmarkKey(c.key),
			});
		}
		const line = this.aiLine(answer);
		const fromScore = this.#aiAuto;
		changes.rows = rows;
		await changes.save();
		if (changes.error)
			notify(`Could not apply the AI's answer: ${changes.error}`, { kind: "error" });
		else {
			this.aiAnswer = null;
			if (fromScore)
				notify(`The AI read the chart: ${line} — saved to the song's settings`, {
					timeout: 12_000,
				});
		}
	};
}
