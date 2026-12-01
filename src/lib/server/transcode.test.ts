import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Writable } from "node:stream";

/**
 * The ffmpeg invocations behind the playback renditions, with ffmpeg, the
 * file system, Blob and the data layer doubled: what argv each rendition
 * runs with, which rows are claimed, finished or failed, what is written
 * to Blob under which name and store, and that the temporary directory
 * goes whatever happens. No audio is processed.
 */
const h = vi.hoisted(() => ({
	/** Every execFile call's argv; a handler decides what ffmpeg "answers". */
	runs: [] as string[][],
	/** Each execFile child's stdin, by the index of its run in `runs`. */
	stdins: new Map<unknown, number>(),
	answer: vi.fn<(args: string[]) => { stderr: string } | Error>(),
	/** What a spawned ffmpeg (a decode to PCM on its stdout) exits with. */
	spawnExit: 0,
	data: {
		claimPlayback: vi.fn(),
		finishPlayback: vi.fn(),
		failPlayback: vi.fn(),
		unsharedStemBlobs: vi.fn(async (urls: string[]) => urls),
		claimStemWave: vi.fn(),
		finishStemWave: vi.fn(),
		claimDemoPlayback: vi.fn(),
		finishDemoPlayback: vi.fn(),
		failDemoPlayback: vi.fn(),
		claimMixPlayback: vi.fn(),
		finishMixPlayback: vi.fn(),
		failMixPlayback: vi.fn(),
		claimRecordingPlayback: vi.fn(),
		stemForMetadata: vi.fn(),
		finishStemMetadata: vi.fn(),
		claimSessionPlayback: vi.fn(),
		finishRecordingPlayback: vi.fn(),
		finishSessionPlayback: vi.fn(),
		failRecordingPlayback: vi.fn(),
		failSessionPlayback: vi.fn(),
		replaceRecordingSource: vi.fn(),
		studioSourceForTranscode: vi.fn(),
		replaceStudioSourceFile: vi.fn(),
		claimSessionSpectrum: vi.fn(),
		finishSessionSpectrum: vi.fn(),
	},
	blob: {
		readBlob: vi.fn(),
		putBlob: vi.fn(),
		deleteBlobs: vi.fn(),
		playbackPathname: vi.fn((p: string) => p.replace(/\.[a-z0-9]+$/i, "") + ".play-x.m4a"),
	},
	mix: { ensureOriginalMix: vi.fn() },
	chords: { ensureSongChords: vi.fn() },
	notes: { ensureSongNotes: vi.fn() },
	fs: { removed: [] as string[], written: new Map<string, Buffer>() },
	ffmpegPath: "/opt/ffmpeg" as string | null,
	reportError: vi.fn(),
}));

vi.mock("ffmpeg-static", () => ({
	get default() {
		return h.ffmpegPath;
	},
}));
vi.mock("node:child_process", () => ({
	/** The peaks pass (measurePeaks): ffmpeg writes PCM to its stdout; here a second of silence with one loud sample, then exit 0. */
	spawn: (_file: string, args: string[]) => {
		h.runs.push(args);
		const listeners: Record<string, ((...a: unknown[]) => void)[]> = {};
		const on =
			(map: Record<string, ((...a: unknown[]) => void)[]>) =>
			(ev: string, fn: (...a: unknown[]) => void) => {
				(map[ev] ??= []).push(fn);
				return undefined;
			};
		const stdout = { on: on(listeners) };
		const errListeners: Record<string, ((...a: unknown[]) => void)[]> = {};
		const stderr = { on: on(errListeners) };
		const child = { stdout, stderr, on: on(listeners) };
		queueMicrotask(() => {
			const pcm = Buffer.alloc(8000 * 2);
			pcm.writeInt16LE(16384, 4000 * 2);
			for (const fn of listeners.data ?? []) fn(pcm);
			for (const fn of listeners.close ?? []) fn(h.spawnExit);
		});
		return child;
	},
	execFile: (
		_file: string,
		args: string[],
		_opts: unknown,
		cb: (e: Error | null, stdout: string, stderr: string) => void,
	) => {
		h.runs.push(args);
		const a = h.answer(args);
		// execFile's own callback shape: the error, then stdout and stderr (a probe's answer is in stderr).
		if (a instanceof Error) cb(a, "", (a as { stderr?: string }).stderr ?? "");
		else cb(null, "", a?.stderr ?? "");
		const stdin = new Writable({ write: (_c, _e, done) => done() });
		h.stdins.set(stdin, h.runs.length - 1);
		return { kill: () => {}, stdin };
	},
}));
vi.mock("node:fs", () => ({
	createWriteStream: () => new Writable({ write: (_c, _e, done) => done() }),
}));
vi.mock("node:fs/promises", () => ({
	mkdtemp: vi.fn(async (prefix: string) => `${prefix}abc`),
	readFile: vi.fn(
		async (file: string) => h.fs.written.get(file) ?? Buffer.from(`bytes of ${file}`),
	),
	stat: vi.fn(async () => ({ size: 4321 })),
	rm: vi.fn(async (dir: string) => {
		h.fs.removed.push(dir);
	}),
}));
vi.mock("node:stream/promises", () => ({ pipeline: vi.fn(async () => {}) }));
vi.mock("#lib/server/data.js", () => h.data);
vi.mock("#lib/server/blob.js", () => h.blob);
vi.mock("#lib/server/mix.js", () => h.mix);
vi.mock("#lib/server/chords.js", () => h.chords);
vi.mock("#lib/server/notes.js", () => h.notes);
vi.mock("#lib/server/reportError.js", () => ({ reportError: h.reportError }));

const { renderStems, renderDemos, renderRecordings, renderSessions, flacStudioSources } =
	await import("./transcode");
const { pipeline } = await import("node:stream/promises");
/** The runs whose stdin was fed a source (`Ffmpeg.run`'s `input`), by index in `h.runs`. */
const pipedRuns = () =>
	vi
		.mocked(pipeline)
		.mock.calls.filter((c) => h.stdins.has(c[1]))
		.map((c) => h.stdins.get(c[1]));

const PUBLIC = "https://store.public.blob.vercel-storage.com";
const PRIVATE = "https://store.private.blob.vercel-storage.com";
const stemClaim = (over: Record<string, unknown> = {}) => ({
	url: `${PUBLIC}/accounts/a/songs/s/stem1.wav`,
	pathname: "accounts/a/songs/s/stem1.wav",
	channels: 2,
	playbackUrl: null,
	songId: "song-1",
	...over,
});
const takeClaim = (over: Record<string, unknown> = {}) => ({
	url: `${PRIVATE}/accounts/a/recordings/r1/take.webm`,
	pathname: "accounts/a/recordings/r1/take.webm",
	playbackUrl: null,
	contentType: "audio/webm",
	codec: "pcm",
	trimSilence: false,
	...over,
});
/** The argv of the ffmpeg run that wrote `output` (its last argument). */
const runFor = (output: RegExp) => h.runs.find((r) => output.test(r[r.length - 1]));
const silenceLog = [
	"  Duration: 00:00:10.00, start: 0.000000, bitrate: 1536 kb/s",
	"[silencedetect] silence_start: 0",
	"[silencedetect] silence_end: 1.5 | silence_duration: 1.5",
	"[silencedetect] silence_start: 8.2",
	"size=N/A time=00:00:10.00 bitrate=N/A speed= 500x",
].join("\n");

/** A fresh body per fetch: a Response's stream can be read once. */
const fetched = () => new Response(new Blob(["audio"]), { status: 200, statusText: "OK" });
/** One id's failure is reported (src/lib/server/eachJob.ts) under the job's kind, not thrown. */
const expectReported = (kind: string, id: string, message: string) =>
	expect(h.reportError).toHaveBeenCalledWith(
		expect.objectContaining({ message: expect.stringContaining(message) }),
		{ job: kind },
		{ id },
	);
beforeEach(() => {
	vi.resetAllMocks();
	vi.spyOn(console, "error").mockImplementation(() => {});
	h.runs.length = 0;
	h.stdins.clear();
	vi.mocked(pipeline).mockImplementation(async () => {});
	h.fs.removed.length = 0;
	h.fs.written.clear();
	h.ffmpegPath = "/opt/ffmpeg";
	h.spawnExit = 0;
	h.answer.mockReturnValue({ stderr: "" });
	// No other arrangement shares a file unless a test says so.
	h.data.unsharedStemBlobs.mockImplementation(async (urls: string[]) => urls);
	h.blob.playbackPathname.mockImplementation(
		(p: string) => p.replace(/\.[a-z0-9]+$/i, "") + ".play-x.m4a",
	);
	h.blob.readBlob.mockImplementation(async () => fetched());
	h.blob.putBlob.mockImplementation(
		async (pathname: string, _b: Buffer, _t: string, access = "public") => ({
			url: `${access === "private" ? PRIVATE : PUBLIC}/${pathname}`,
		}),
	);
});

describe("renderStems", () => {
	it("makes a 192k AAC rendition of a stereo stem at 48 kHz with the metadata stripped, then the song's mix and notes", async () => {
		h.data.claimPlayback.mockResolvedValue(stemClaim());
		await renderStems(["stem-1"]);
		expect(h.data.claimPlayback).toHaveBeenCalledWith("stem-1");
		// The encode, then the rendition decoded once for its detail peaks.
		expect(h.runs).toHaveLength(2);
		const args = h.runs[0];
		expect(args.slice(0, 5)).toEqual(["-hide_banner", "-loglevel", "error", "-y", "-i"]);
		expect(args[5]).toMatch(/\/stem-abc\/source$/);
		expect(args.slice(6)).toEqual([
			"-vn",
			"-map_metadata",
			"-1",
			"-ar",
			"48000",
			"-c:a",
			"aac",
			"-b:a",
			"192k",
			"-movflags",
			"+faststart",
			expect.stringMatching(/\/playback\.m4a$/),
		]);
		expect(h.blob.putBlob).toHaveBeenCalledWith(
			"accounts/a/songs/s/stem1.play-x.m4a",
			expect.any(Buffer),
			"audio/mp4",
			"public",
		);
		expect(h.data.finishPlayback).toHaveBeenCalledWith("stem-1", {
			url: `${PUBLIC}/accounts/a/songs/s/stem1.play-x.m4a`,
			pathname: "accounts/a/songs/s/stem1.play-x.m4a",
			bytes: expect.any(Number),
			waveUrl: `${PUBLIC}/accounts/a/songs/s/stem1.play-x.wave`,
		});
		expect(h.blob.deleteBlobs).not.toHaveBeenCalled();
		expect(h.mix.ensureOriginalMix).toHaveBeenCalledWith("song-1");
		expect(h.notes.ensureSongNotes).toHaveBeenCalledWith("song-1");
		expect(h.fs.removed).toEqual([expect.stringMatching(/stem-abc$/)]);
	});
	it("makes the rendition's detail peaks from the rendition itself: both channels at 48 kHz, folded to a file beside it in the same store", async () => {
		h.data.claimPlayback.mockResolvedValue(
			stemClaim({ url: `${PRIVATE}/accounts/a/songs/s/stem1.wav` }),
		);
		await renderStems(["stem-1"]);
		const args = h.runs[1];
		expect(args.slice(0, 4)).toEqual(["-hide_banner", "-loglevel", "error", "-i"]);
		expect(args[4]).toMatch(/\/playback\.m4a$/);
		expect(args.slice(5)).toEqual(["-vn", "-ac", "2", "-ar", "48000", "-f", "s16le", "-"]);
		const put = h.blob.putBlob.mock.calls.find((c) => String(c[0]).endsWith(".wave"));
		expect(put?.[0]).toBe("accounts/a/songs/s/stem1.play-x.wave");
		expect(put?.slice(2)).toEqual(["application/octet-stream", "private"]);
		// The double's PCM is 4,000 stereo frames with one loud sample: 16 bins of 256 behind the header.
		const file = new Uint8Array(put?.[1] as Buffer);
		expect(String.fromCharCode(...file.subarray(0, 4))).toBe("SSW1");
		expect(file).toHaveLength(16 + 16 * 2);
		expect(Math.max(...new Int8Array(file.buffer, file.byteOffset + 16))).toBe(64);
	});
	it("a rendition whose detail peaks could not be made is still the rendition: recorded without them, to be asked for again", async () => {
		h.data.claimPlayback.mockResolvedValue(stemClaim());
		h.spawnExit = 1;
		await renderStems(["stem-1"]);
		expect(h.data.finishPlayback).toHaveBeenCalledWith(
			"stem-1",
			expect.objectContaining({ waveUrl: null }),
		);
		expect(h.data.failPlayback).not.toHaveBeenCalled();
		expect(h.blob.putBlob).toHaveBeenCalledTimes(1);
		expect(h.mix.ensureOriginalMix).toHaveBeenCalledWith("song-1");
	});
	it("downmixes a mono stem to one channel at 128k, keeps the store private, and retires the old rendition with its detail peaks", async () => {
		h.data.claimPlayback.mockResolvedValue(
			stemClaim({
				channels: 1,
				url: `${PRIVATE}/accounts/a/songs/s/stem1.wav`,
				playbackUrl: `${PRIVATE}/accounts/a/songs/s/stem1.play-old.m4a`,
				waveUrl: `${PRIVATE}/accounts/a/songs/s/stem1.play-old.wave`,
			}),
		);
		await renderStems(["stem-1"]);
		const args = h.runs[0];
		expect(args).toContain("-ac");
		expect(args[args.indexOf("-ac") + 1]).toBe("1");
		expect(args[args.indexOf("-b:a") + 1]).toBe("128k");
		expect(h.blob.putBlob).toHaveBeenCalledWith(
			expect.any(String),
			expect.any(Buffer),
			"audio/mp4",
			"private",
		);
		expect(h.blob.deleteBlobs).toHaveBeenCalledWith([
			`${PRIVATE}/accounts/a/songs/s/stem1.play-old.m4a`,
			`${PRIVATE}/accounts/a/songs/s/stem1.play-old.wave`,
		]);
	});
	it("keeps the old rendition while another arrangement's copy of the stem still plays it", async () => {
		const old = `${PUBLIC}/accounts/a/songs/s/stem1.play-old.m4a`;
		h.data.claimPlayback.mockResolvedValue(stemClaim({ playbackUrl: old }));
		h.data.unsharedStemBlobs.mockResolvedValue([]);
		await renderStems(["stem-1"]);
		expect(h.data.unsharedStemBlobs).toHaveBeenCalledWith([old]);
		expect(h.data.finishPlayback).toHaveBeenCalled();
		expect(h.blob.deleteBlobs).not.toHaveBeenCalled();
	});
	it("renders stems one at a time and refreshes each song once", async () => {
		h.data.claimPlayback
			.mockResolvedValueOnce(stemClaim({ songId: "song-1" }))
			.mockResolvedValueOnce(null)
			.mockResolvedValueOnce(
				stemClaim({ songId: "song-1", pathname: "accounts/a/songs/s/stem3.wav" }),
			)
			.mockResolvedValueOnce(stemClaim({ songId: "song-2" }));
		await renderStems(["a", "b", "c", "d"]);
		// An encode and a detail peaks pass each.
		expect(h.runs).toHaveLength(6);
		expect(h.mix.ensureOriginalMix.mock.calls).toEqual([["song-1"], ["song-2"]]);
		expect(h.chords.ensureSongChords.mock.calls).toEqual([["song-1"], ["song-2"]]);
		expect(h.notes.ensureSongNotes.mock.calls).toEqual([["song-1"], ["song-2"]]);
	});
	it("does nothing for a stem another job holds", async () => {
		h.data.claimPlayback.mockResolvedValue(null);
		await renderStems(["stem-1"]);
		expect(h.runs).toEqual([]);
		expect(h.blob.readBlob).not.toHaveBeenCalled();
		expect(h.mix.ensureOriginalMix).not.toHaveBeenCalled();
	});
	it("fails the row and reports when ffmpeg exits with an error, removing the temporary directory", async () => {
		h.data.claimPlayback.mockResolvedValue(stemClaim());
		h.answer.mockReturnValue(
			Object.assign(new Error("ffmpeg exited 1"), { stderr: "Invalid data" }),
		);
		await renderStems(["stem-1"]);
		expectReported("stem-playback", "stem-1", "ffmpeg failed: Invalid data");
		expect(h.data.failPlayback).toHaveBeenCalledWith("stem-1");
		expect(h.data.finishPlayback).not.toHaveBeenCalled();
		expect(h.blob.putBlob).not.toHaveBeenCalled();
		expect(h.fs.removed).toHaveLength(1);
	});
	it("fails the row when the source cannot be fetched", async () => {
		h.data.claimPlayback.mockResolvedValue(stemClaim());
		h.blob.readBlob.mockResolvedValue(new Response(null, { status: 404, statusText: "Not Found" }));
		await renderStems(["stem-1"]);
		expectReported("stem-playback", "stem-1", "answered 404");
		expect(h.data.failPlayback).toHaveBeenCalledWith("stem-1");
		expect(h.runs).toEqual([]);
	});
	it("fails the row and reports when there is no ffmpeg binary", async () => {
		h.ffmpegPath = null;
		h.data.claimPlayback.mockResolvedValue(stemClaim());
		await renderStems(["stem-1"]);
		expectReported("stem-playback", "stem-1", "ffmpeg binary is not available");
		expect(h.data.failPlayback).toHaveBeenCalledWith("stem-1");
		expect(h.blob.readBlob).not.toHaveBeenCalled();
	});
	it("a failed stem leaves the others, and their songs' mix and notes, to run", async () => {
		h.data.claimPlayback.mockImplementation(async (id: string) =>
			stemClaim({ songId: id === "stem-1" ? "song-1" : "song-2" }),
		);
		h.blob.readBlob
			.mockResolvedValueOnce(new Response(null, { status: 404, statusText: "Not Found" }))
			.mockImplementation(async () => fetched());
		h.blob.putBlob.mockResolvedValue({ url: `${PUBLIC}/x.m4a` });
		await renderStems(["stem-1", "stem-2"]);
		expectReported("stem-playback", "stem-1", "answered 404");
		expect(h.data.finishPlayback).toHaveBeenCalledTimes(1);
		expect(h.mix.ensureOriginalMix.mock.calls).toEqual([["song-2"]]);
		expect(h.notes.ensureSongNotes.mock.calls).toEqual([["song-2"]]);
	});
});

describe("measureStemWaves", () => {
	const rendition = `${PRIVATE}/accounts/a/songs/s/stem1.play-x.m4a`;
	const claim = () => ({
		id: "stem-1",
		url: rendition,
		pathname: "accounts/a/songs/s/stem1.play-x.m4a",
	});
	it("fetches a rendition made earlier, folds it to its detail peaks beside it and records them against that rendition", async () => {
		const { measureStemWaves } = await import("./transcode");
		h.data.claimStemWave.mockResolvedValueOnce(claim()).mockResolvedValueOnce(null);
		h.data.finishStemWave.mockResolvedValue(true);
		await measureStemWaves(["stem-1", "stem-held"]);
		expect(h.blob.readBlob).toHaveBeenCalledTimes(1);
		expect(h.blob.readBlob).toHaveBeenCalledWith(rendition);
		expect(h.runs).toHaveLength(1);
		expect(h.runs[0].slice(-8)).toEqual(["-vn", "-ac", "2", "-ar", "48000", "-f", "s16le", "-"]);
		expect(h.blob.putBlob).toHaveBeenCalledWith(
			"accounts/a/songs/s/stem1.play-x.wave",
			expect.anything(),
			"application/octet-stream",
			"private",
		);
		expect(h.data.finishStemWave).toHaveBeenCalledWith(
			rendition,
			`${PRIVATE}/accounts/a/songs/s/stem1.play-x.wave`,
		);
		expect(h.blob.deleteBlobs).not.toHaveBeenCalled();
		expect(h.fs.removed).toHaveLength(1);
	});
	it("drops the file when no row plays that rendition any more", async () => {
		const { measureStemWaves } = await import("./transcode");
		h.data.claimStemWave.mockResolvedValue(claim());
		h.data.finishStemWave.mockResolvedValue(false);
		await measureStemWaves(["stem-1"]);
		expect(h.blob.deleteBlobs).toHaveBeenCalledWith([
			`${PRIVATE}/accounts/a/songs/s/stem1.play-x.wave`,
		]);
	});
	it("a decode that fails is reported and writes nothing; the claim stands until it is stale", async () => {
		const { measureStemWaves } = await import("./transcode");
		h.data.claimStemWave.mockResolvedValue(claim());
		h.spawnExit = 1;
		await measureStemWaves(["stem-1"]);
		expect(h.reportError).toHaveBeenCalled();
		expect(h.blob.putBlob).not.toHaveBeenCalled();
		expect(h.data.finishStemWave).not.toHaveBeenCalled();
	});
});

describe("measureStemMetadata", () => {
	it("fetches the stem, reads the channels from the probe and the length and peaks from the PCM pass, and fills the row", async () => {
		const { measureStemMetadata } = await import("./transcode");
		h.data.stemForMetadata.mockResolvedValueOnce({
			id: "stem-1",
			url: `${PUBLIC}/accounts/a/songs/s/stem-1.wav`,
			playbackUrl: null,
			peaks: null,
			durationSeconds: null,
			channels: null,
		});
		h.answer.mockImplementation((args) =>
			args.length === 3
				? Object.assign(new Error("exit 1"), {
						stderr:
							"  Stream #0:0: Audio: pcm_s16le ([1][0][0][0] / 0x0001), 44100 Hz, mono, s16, 705 kb/s",
					})
				: { stderr: "" },
		);
		await measureStemMetadata(["stem-1", "stem-gone"]);
		expect(h.data.finishStemMetadata).toHaveBeenCalledTimes(1);
		expect(h.data.finishStemMetadata).toHaveBeenCalledWith("stem-1", {
			channels: 1,
			sampleRate: 44100,
			durationSeconds: 1,
			peaks: expect.arrayContaining([0.5]),
		});
		expect(h.blob.putBlob).not.toHaveBeenCalled();
		h.answer.mockReset();
	});
});

describe("renderDemos", () => {
	it("makes a 192k MP3 at 44.1 kHz, mono or stereo, under a .play-<stamp>.mp3 name", async () => {
		h.data.claimDemoPlayback.mockResolvedValue({
			url: `${PUBLIC}/accounts/a/songs/s/demos/d1.m4a`,
			pathname: "accounts/a/songs/s/demos/d1.m4a",
			playbackUrl: null,
		});
		await renderDemos(["demo-1"]);
		// The first run is the left-only check (astats over the source), the second the MP3.
		expect(h.runs[0].slice(-5)).toEqual([
			"-af",
			"astats=measure_overall=none:measure_perchannel=Peak_level",
			"-f",
			"null",
			"-",
		]);
		const args = h.runs[1];
		expect(args.slice(6)).toEqual([
			"-vn",
			"-map_metadata",
			"-1",
			"-af",
			"aformat=channel_layouts=mono|stereo",
			"-ar",
			"44100",
			"-c:a",
			"libmp3lame",
			"-b:a",
			"192k",
			"-id3v2_version",
			"3",
			expect.stringMatching(/\/demo\.mp3$/),
		]);
		expect(h.blob.putBlob).toHaveBeenCalledWith(
			expect.stringMatching(/^accounts\/a\/songs\/s\/demos\/d1\.play-[a-z0-9]+\.mp3$/),
			expect.any(Buffer),
			"audio/mpeg",
			"public",
		);
		// The waveform and the length, measured from the MP3 by another ffmpeg (the peaks pass is the third run).
		expect(h.runs).toHaveLength(3);
		expect(h.runs[2].slice(-7)).toEqual(
			["-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"].slice(-7),
		);
		expect(h.data.finishDemoPlayback).toHaveBeenCalledWith("demo-1", {
			url: expect.stringMatching(/d1\.play-[a-z0-9]+\.mp3$/),
			pathname: expect.stringMatching(/d1\.play-[a-z0-9]+\.mp3$/),
			bytes: expect.any(Number),
			durationSeconds: 1,
			peaks: expect.arrayContaining([0.5]),
		});
		// A demo is never probed for raw PCM or silence.
		expect(h.data.replaceRecordingSource).not.toHaveBeenCalled();
	});
	it("folds a recording with sound on the left channel only to a mono MP3", async () => {
		h.data.claimDemoPlayback.mockResolvedValue({
			url: `${PUBLIC}/accounts/a/songs/s/demos/d1.m4a`,
			pathname: "accounts/a/songs/s/demos/d1.m4a",
			playbackUrl: null,
		});
		h.answer.mockImplementation((args) =>
			args.includes("astats=measure_overall=none:measure_perchannel=Peak_level")
				? {
						stderr: [
							"[Parsed_astats_0 @ 0x7f] Channel: 1",
							"[Parsed_astats_0 @ 0x7f] Peak level dB: -12.5",
							"[Parsed_astats_0 @ 0x7f] Channel: 2",
							"[Parsed_astats_0 @ 0x7f] Peak level dB: -inf",
						].join("\n"),
					}
				: { stderr: "" },
		);
		await renderDemos(["demo-1"]);
		const mp3 = runFor(/\/demo\.mp3$/)!;
		expect(mp3.slice(mp3.indexOf("-af"), mp3.indexOf("-af") + 2)).toEqual([
			"-af",
			"pan=mono|c0=c0",
		]);
		expect(h.data.finishDemoPlayback).toHaveBeenCalled();
	});
	it("an uploaded MP3 is its own rendition: no encode, the source recorded, the waveform measured from it", async () => {
		h.data.claimDemoPlayback.mockResolvedValue({
			url: `${PUBLIC}/accounts/a/songs/s/demos/d1.mp3`,
			pathname: "accounts/a/songs/s/demos/d1.mp3",
			playbackUrl: `${PUBLIC}/accounts/a/songs/s/demos/d1.play-old.mp3`,
		});
		h.answer.mockImplementation((args) =>
			args.length === 3
				? Object.assign(new Error("exit 1"), {
						stderr: "  Stream #0:0: Audio: mp3, 44100 Hz, stereo, fltp, 192 kb/s",
					})
				: { stderr: "" },
		);
		await renderDemos(["demo-1"]);
		// The probe, then the peaks pass; no libmp3lame run and nothing written to Blob.
		expect(h.runs).toHaveLength(2);
		expect(h.runs.flat()).not.toContain("libmp3lame");
		expect(h.blob.putBlob).not.toHaveBeenCalled();
		expect(h.data.finishDemoPlayback).toHaveBeenCalledWith("demo-1", {
			url: `${PUBLIC}/accounts/a/songs/s/demos/d1.mp3`,
			pathname: "accounts/a/songs/s/demos/d1.mp3",
			bytes: 4321,
			durationSeconds: 1,
			peaks: expect.arrayContaining([0.5]),
		});
		// The earlier rendition goes; the source, which is now the rendition, stays.
		expect(h.blob.deleteBlobs).toHaveBeenCalledWith([
			`${PUBLIC}/accounts/a/songs/s/demos/d1.play-old.mp3`,
		]);
		h.answer.mockReset();
	});
	it("fails the demo and reports an ffmpeg error", async () => {
		h.data.claimDemoPlayback.mockResolvedValue({
			url: `${PUBLIC}/x/d1.caf`,
			pathname: "x/d1.caf",
			playbackUrl: null,
		});
		h.answer.mockReturnValue(new Error("boom"));
		await renderDemos(["demo-1"]);
		expectReported("demo-playback", "demo-1", "boom");
		expect(h.data.failDemoPlayback).toHaveBeenCalledWith("demo-1");
	});
});

describe("renderSessions", () => {
	const ASTATS = "astats=measure_overall=none:measure_perchannel=Peak_level";
	const MEASURE = "ebur128=peak=true";
	const DECLIP = "adeclip=window=30:overlap=50:arorder=4";
	const LIMIT = "alimiter=limit=0.891:level=false:attack=5:release=50";
	/** The stats pass's stderr: ffmpeg's report of the input, then astats' per-channel peaks. */
	const stats = (duration: string, peak: string, right = peak) =>
		[
			`  Duration: ${duration}, start: 0.000000, bitrate: 1411 kb/s`,
			"[Parsed_astats_0 @ 0x7f] Channel: 1",
			`[Parsed_astats_0 @ 0x7f] Peak level dB: ${peak}`,
			"[Parsed_astats_0 @ 0x7f] Channel: 2",
			`[Parsed_astats_0 @ 0x7f] Peak level dB: ${right}`,
		].join("\n");
	/** The measurement's stderr: ebur128's summary (-19.5 LUFS, -6.0 dBFS true peak: the full gain of +5.5 dB). */
	const measured = (integrated = "-19.5", peak = "-6.0") =>
		[
			"[Parsed_ebur128_1 @ 0x7f] t: 599.9  TARGET:-23 LUFS    M: -20.1 S: -19.8     I: -19.5 LUFS",
			"[Parsed_ebur128_1 @ 0x7f] Summary:",
			"",
			"  Integrated loudness:",
			`    I:         ${integrated} LUFS`,
			"    Threshold: -29.6 LUFS",
			"",
			"  Loudness range:",
			"    LRA:         7.2 LU",
			"    Threshold: -39.6 LUFS",
			"    LRA low:   -24.0 LUFS",
			"    LRA high:  -16.8 LUFS",
			"",
			"  True peak:",
			`    Peak:       ${peak} dBFS`,
		].join("\n");
	const afOf = (args: string[]) => args[args.indexOf("-af") + 1];
	/** The stats pass answers `astatsStderr`, the measurement `measurement` (nothing when absent). */
	const answers = (astatsStderr: string, measurement = "") =>
		h.answer.mockImplementation((args) => {
			if (args.includes(ASTATS)) return { stderr: astatsStderr };
			if (afOf(args)?.includes(MEASURE)) return { stderr: measurement };
			return { stderr: "" };
		});
	beforeEach(() => {
		h.data.claimSessionPlayback.mockResolvedValue({
			url: `${PRIVATE}/accounts/a/sessions/s/r1.m4a`,
			pathname: "accounts/a/sessions/s/r1.m4a",
			playbackUrl: null,
		});
	});
	it("levels a set: the stats pass, an ebur128 measurement after the same shape, then the encode with a gain and the limiter", async () => {
		answers(stats("00:38:12.00", "-6.2"), measured());
		await renderSessions(["r1"]);
		const measure = h.runs.find((r) => afOf(r)?.includes(MEASURE))!;
		expect(afOf(measure)).toBe(`aformat=channel_layouts=mono|stereo,${MEASURE}`);
		expect(measure.slice(-3)).toEqual(["-f", "null", "-"]);
		expect(afOf(runFor(/\/demo\.mp3$/)!)).toBe(
			`aformat=channel_layouts=mono|stereo,volume=5.5dB,${LIMIT}`,
		);
		expect(h.data.finishSessionPlayback).toHaveBeenCalled();
	});
	it("a peaky set's gain is held back to 3 dB into the limiter, and a hot set comes down", async () => {
		answers(stats("00:38:12.00", "-1.5"), measured("-24.0", "-2.0"));
		await renderSessions(["r1"]);
		expect(afOf(runFor(/\/demo\.mp3$/)!)).toBe(
			`aformat=channel_layouts=mono|stereo,volume=4.0dB,${LIMIT}`,
		);
		h.runs.length = 0;
		answers(stats("00:38:12.00", "-1.5"), measured("-11.7", "-0.5"));
		await renderSessions(["r1"]);
		expect(afOf(runFor(/\/demo\.mp3$/)!)).toBe(
			`aformat=channel_layouts=mono|stereo,volume=-2.3dB,${LIMIT}`,
		);
	});
	it("declips a capture that hit full scale, measured before the declipper", async () => {
		answers(stats("00:10:00.00", "-0.0"), measured());
		await renderSessions(["r1"]);
		const measure = h.runs.find((r) => afOf(r)?.includes(MEASURE))!;
		expect(afOf(measure)).toBe(`aformat=channel_layouts=mono|stereo,${MEASURE}`);
		expect(afOf(runFor(/\/demo\.mp3$/)!)).toBe(
			`aformat=channel_layouts=mono|stereo,${DECLIP},volume=5.5dB,${LIMIT}`,
		);
	});
	it("a long clipped set is declipped too, and over 90 minutes takes the limiter without a measurement", async () => {
		answers(stats("01:30:01.00", "-0.0"), measured());
		await renderSessions(["r1"]);
		expect(h.runs.some((r) => afOf(r)?.includes(MEASURE))).toBe(false);
		expect(afOf(runFor(/\/demo\.mp3$/)!)).toBe(
			`aformat=channel_layouts=mono|stereo,${DECLIP},${LIMIT}`,
		);
	});
	it("a left-only phone capture is folded, then measured and leveled as mono", async () => {
		answers(stats("00:10:00.00", "-12.5", "-inf"), measured());
		await renderSessions(["r1"]);
		const measure = h.runs.find((r) => afOf(r)?.includes(MEASURE))!;
		expect(afOf(measure)).toBe(`pan=mono|c0=c0,${MEASURE}`);
		expect(afOf(runFor(/\/demo\.mp3$/)!)).toBe(`pan=mono|c0=c0,volume=5.5dB,${LIMIT}`);
	});
	it("a measurement that prints nothing usable gets the limiter alone", async () => {
		answers(stats("00:10:00.00", "-6.2"), measured("-70.0", "-inf"));
		await renderSessions(["r1"]);
		expect(h.runs.some((r) => afOf(r)?.includes(MEASURE))).toBe(true);
		expect(afOf(runFor(/\/demo\.mp3$/)!)).toBe(`aformat=channel_layouts=mono|stereo,${LIMIT}`);
		expect(h.data.finishSessionPlayback).toHaveBeenCalled();
	});
	it("a set over 90 minutes is not measured and takes the limiter alone", async () => {
		answers(stats("01:30:01.00", "-6.2"), measured());
		await renderSessions(["r1"]);
		expect(h.runs.some((r) => afOf(r)?.includes(MEASURE))).toBe(false);
		expect(afOf(runFor(/\/demo\.mp3$/)!)).toBe(`aformat=channel_layouts=mono|stereo,${LIMIT}`);
	});
	it("demos are never leveled", async () => {
		h.data.claimDemoPlayback.mockResolvedValue({
			url: `${PUBLIC}/accounts/a/songs/s/demos/d1.m4a`,
			pathname: "accounts/a/songs/s/demos/d1.m4a",
			playbackUrl: null,
		});
		answers(stats("00:03:00.00", "-0.0"), measured());
		await renderDemos(["demo-1"]);
		expect(h.runs.some((r) => afOf(r)?.includes(MEASURE))).toBe(false);
		expect(afOf(runFor(/\/demo\.mp3$/)!)).toBe("aformat=channel_layouts=mono|stereo");
	});
	describe("a source over the disk budget", () => {
		const BIG = 650 * 1024 * 1024;
		const URL_PUBLIC = `${PUBLIC}/accounts/a/sessions/s/r1.flac`;
		/** The argv's input: what follows `-i`. */
		const inputOf = (args: string[]) => args[args.indexOf("-i") + 1];
		const bigClaim = (over: Record<string, unknown> = {}) => ({
			url: URL_PUBLIC,
			pathname: "accounts/a/sessions/s/r1.flac",
			playbackUrl: null,
			sizeBytes: BIG,
			...over,
		});
		beforeEach(() => {
			vi.spyOn(console, "log").mockImplementation(() => {});
		});
		it("is piped from Blob into the stats, measurement and encode passes, never downloaded", async () => {
			h.data.claimSessionPlayback.mockResolvedValue(bigClaim());
			answers(stats("00:38:12.00", "-6.2"), measured());
			await renderSessions(["r1"]);
			const statsRun = h.runs.findIndex((r) => r.includes(ASTATS));
			const measure = h.runs.findIndex((r) => afOf(r)?.includes(MEASURE));
			const encode = h.runs.findIndex((r) => r[r.length - 1].endsWith("/demo.mp3"));
			// Each pass reads the file afresh from Blob; none is written to the temporary directory.
			expect(pipedRuns()).toEqual([statsRun, measure, encode]);
			expect(h.blob.readBlob.mock.calls).toEqual([[URL_PUBLIC], [URL_PUBLIC], [URL_PUBLIC]]);
			for (const i of [statsRun, measure, encode]) expect(inputOf(h.runs[i])).toBe("pipe:0");
			expect(h.runs[encode].slice(0, 7)).toEqual([
				"-hide_banner",
				"-loglevel",
				"error",
				"-xerror",
				"-y",
				"-i",
				"pipe:0",
			]);
			expect(afOf(h.runs[encode])).toBe(
				`aformat=channel_layouts=mono|stereo,volume=5.5dB,${LIMIT}`,
			);
			expect(h.blob.putBlob).toHaveBeenCalledWith(
				expect.stringMatching(/^accounts\/a\/sessions\/s\/r1\.play-[a-z0-9]+\.mp3$/),
				expect.anything(),
				"audio/mpeg",
				"public",
			);
			expect(h.data.finishSessionPlayback).toHaveBeenCalledWith(
				"r1",
				expect.objectContaining({ pathname: expect.stringMatching(/\.mp3$/) }),
			);
			expect(h.data.failSessionPlayback).not.toHaveBeenCalled();
			expect(console.log).toHaveBeenCalledWith(
				`[jobs] session-playback r1 streamed ${BIG} bytes from Blob`,
			);
		});
		it("a private WAV is read through the store, and without a printed duration is measured by its size over its bitrate", async () => {
			const url = `${PRIVATE}/accounts/a/sessions/s/r1.wav`;
			// 40 minutes of 96 kHz 16-bit stereo.
			h.data.claimSessionPlayback.mockResolvedValue(
				bigClaim({ url, pathname: "accounts/a/sessions/s/r1.wav", sizeBytes: 40 * 60 * 384_000 }),
			);
			const piped = stats("00:00:00.00", "-6.2").replace(
				/Duration: [^\n]*/,
				"Duration: N/A, bitrate: 3072 kb/s",
			);
			answers(piped, measured());
			await renderSessions(["r1"]);
			expect(h.blob.readBlob).toHaveBeenCalledWith(url);
			expect(h.runs.some((r) => afOf(r)?.includes(MEASURE))).toBe(true);
			expect(afOf(runFor(/\/demo\.mp3$/)!)).toBe(
				`aformat=channel_layouts=mono|stereo,volume=5.5dB,${LIMIT}`,
			);
			expect(h.blob.putBlob).toHaveBeenCalledWith(
				expect.any(String),
				expect.anything(),
				"audio/mpeg",
				"private",
			);
		});
		it("a failed Blob read fails the row", async () => {
			h.data.claimSessionPlayback.mockResolvedValue(bigClaim());
			h.blob.readBlob.mockImplementation(async () => new Response(null, { status: 404 }));
			await renderSessions(["r1"]);
			expect(runFor(/\/demo\.mp3$/)).toBeUndefined();
			expect(h.data.failSessionPlayback).toHaveBeenCalledWith("r1");
			expect(h.data.finishSessionPlayback).not.toHaveBeenCalled();
		});
		it("a source within the budget is still downloaded and read from the temporary directory", async () => {
			h.data.claimSessionPlayback.mockResolvedValue(bigClaim({ sizeBytes: 200 * 1024 * 1024 }));
			await renderSessions(["r1"]);
			expect(h.blob.readBlob.mock.calls).toEqual([[URL_PUBLIC]]);
			expect(pipedRuns()).toEqual([]);
			const encode = runFor(/\/demo\.mp3$/)!;
			expect(inputOf(encode)).toMatch(/\/demo-abc\/source$/);
			expect(encode).not.toContain("-xerror");
			expect(h.data.finishSessionPlayback).toHaveBeenCalled();
		});
	});
});

describe("measureSessionSpectra", () => {
	const BANDS = ["31.5", "63", "125", "250", "500", "1000", "2000", "4000", "8000", "16000"];
	const LEVELS = [-30, -22, -20, -19, -21, -24, -27, -31, -36, -91];
	/** volumedetect's stderr, bands printed last to first as ffmpeg does. */
	const stderr = LEVELS.map(
		(v, i) => `[Parsed_volumedetect_${3 + 3 * i} @ 0x7f] mean_volume: ${v.toFixed(1)} dB`,
	)
		.reverse()
		.join("\n");
	const claim = { id: "r1", url: `${PRIVATE}/accounts/a/sessions/r1.play-x.mp3` };

	it("measures the MP3 in one pass through ten octave bandpasses and stores the levels lowest band first", async () => {
		const { measureSessionSpectra } = await import("./transcode");
		h.data.claimSessionSpectrum.mockResolvedValue(claim);
		h.answer.mockReturnValue({ stderr });
		await measureSessionSpectra(["r1"]);
		expect(h.blob.readBlob).toHaveBeenCalledWith(claim.url);
		const args = h.runs.find((r) => r.includes("-filter_complex"));
		const graph = args?.[args.indexOf("-filter_complex") + 1] ?? "";
		const stages = [...graph.matchAll(/bandpass=f=([\d.]+):width_type=o:w=1,volumedetect/g)];
		expect(stages.map((m) => m[1])).toEqual(BANDS);
		expect(graph).toMatch(/^aformat=channel_layouts=mono,asplit=11/);
		expect(args?.slice(-5)).toEqual(["-map", "[out]", "-f", "null", "-"]);
		expect(h.data.finishSessionSpectrum).toHaveBeenCalledWith("r1", LEVELS);
		expect(h.fs.removed).toEqual([expect.stringMatching(/spectrum-abc$/)]);
	});
	it("leaves the row unmeasured when the pass prints too few bands, and skips a row already claimed", async () => {
		const { measureSessionSpectra } = await import("./transcode");
		h.data.claimSessionSpectrum.mockResolvedValueOnce(claim).mockResolvedValueOnce(null);
		h.answer.mockReturnValue({ stderr: stderr.split("\n").slice(0, 4).join("\n") });
		await measureSessionSpectra(["r1", "r2"]);
		expect(h.runs).toHaveLength(1);
		expect(h.data.finishSessionSpectrum).not.toHaveBeenCalled();
	});
});

describe("renderRecordings", () => {
	/** ffmpeg's probe (`-i file` with no output) exits 1 with the stream line in stderr. */
	const probeSays = (codecLine: string, silence = "") =>
		h.answer.mockImplementation((args) => {
			const last = args[args.length - 1];
			if (last === "-") return { stderr: silence }; // the silencedetect pass
			if (args.length === 3) return Object.assign(new Error("exit 1"), { stderr: codecLine }); // the probe
			return { stderr: "" };
		});
	it("probes a take, and a compressed one with no trim goes straight to the MP3", async () => {
		h.data.claimRecordingPlayback.mockResolvedValue(takeClaim({ codec: "opus" }));
		probeSays("  Stream #0:0: Audio: opus, 48000 Hz, stereo");
		await renderRecordings(["take-1"]);
		expect(h.runs.map((r) => r[r.length - 1])).toEqual([
			expect.stringMatching(/\/source$/), // the probe
			"-", // the left-only check
			expect.stringMatching(/\/demo\.mp3$/),
		]);
		expect(h.data.replaceRecordingSource).not.toHaveBeenCalled();
		expect(h.data.finishRecordingPlayback).toHaveBeenCalledWith("take-1", {
			url: expect.stringMatching(/^https:\/\/store\.private\..*take\.play-[a-z0-9]+\.mp3$/),
			pathname: expect.stringMatching(/^accounts\/a\/recordings\/r1\/take\.play-[a-z0-9]+\.mp3$/),
			bytes: expect.any(Number),
		});
	});
	it("turns Chrome's raw PCM take into FLAC, replaces the source with it and makes the MP3 from the FLAC", async () => {
		h.data.claimRecordingPlayback.mockResolvedValue(takeClaim());
		probeSays("  Stream #0:0: Audio: pcm_f32le, 48000 Hz, stereo, flt, 3072 kb/s");
		await renderRecordings(["take-1"]);
		const flac = runFor(/\/source\.flac$/)!;
		expect(flac.slice(6)).toEqual([
			"-vn",
			"-map_metadata",
			"-1",
			"-c:a",
			"flac",
			"-compression_level",
			"5",
			expect.stringMatching(/\/source\.flac$/),
		]);
		expect(h.blob.putBlob).toHaveBeenCalledWith(
			"accounts/a/recordings/r1/take.flac",
			expect.any(Buffer),
			"audio/flac",
			"private",
		);
		expect(h.data.replaceRecordingSource).toHaveBeenCalledWith("take-1", {
			url: `${PRIVATE}/accounts/a/recordings/r1/take.flac`,
			pathname: "accounts/a/recordings/r1/take.flac",
			filename: "take.flac",
			contentType: "audio/flac",
			sizeBytes: expect.any(Number),
			codec: "flac",
		});
		// The WebM original goes; the MP3 is made from the FLAC.
		expect(h.blob.deleteBlobs).toHaveBeenCalledWith([takeClaim().url]);
		const mp3 = runFor(/\/demo\.mp3$/)!;
		expect(mp3[mp3.indexOf("-i") + 1]).toMatch(/\/source\.flac$/);
	});
	it("cuts the silence off a raw PCM take while making the FLAC, and reports the new length", async () => {
		h.data.claimRecordingPlayback.mockResolvedValue(takeClaim({ trimSilence: true }));
		probeSays("  Stream #0:0: Audio: pcm_s24le, 48000 Hz, stereo", silenceLog);
		await renderRecordings(["take-1"]);
		const detect = h.runs.find((r) => r[r.length - 1] === "-")!;
		expect(detect).toEqual([
			"-hide_banner",
			"-i",
			expect.stringMatching(/\/source$/),
			"-vn",
			"-af",
			expect.stringMatching(/^silencedetect=noise=-?\d+dB:d=[\d.]+$/),
			"-f",
			"null",
			"-",
		]);
		const flac = runFor(/\/source\.flac$/)!;
		const ss = flac.indexOf("-ss");
		expect(ss).toBeGreaterThan(flac.indexOf("-i")); // after the input: cut to the sample
		expect(flac[ss + 2]).toBe("-to");
		const start = Number(flac[ss + 1]);
		const end = Number(flac[ss + 3]);
		expect(start).toBeGreaterThanOrEqual(0);
		expect(start).toBeLessThan(1.5);
		expect(end).toBeGreaterThan(8.2);
		expect(end).toBeLessThanOrEqual(10);
		expect(h.data.replaceRecordingSource).toHaveBeenCalledWith(
			"take-1",
			expect.objectContaining({ codec: "flac", durationSeconds: expect.closeTo(end - start, 3) }),
		);
	});
	it("trims a lossless (ALAC) take by re-encoding it and a compressed one by stream copy, under a -t<stamp> name", async () => {
		h.data.claimRecordingPlayback.mockResolvedValue(
			takeClaim({
				trimSilence: true,
				codec: "alac",
				contentType: "audio/mp4",
				url: `${PRIVATE}/accounts/a/recordings/r1/take.m4a`,
				pathname: "accounts/a/recordings/r1/take.m4a",
			}),
		);
		probeSays("  Stream #0:0: Audio: alac, 48000 Hz, stereo", silenceLog);
		await renderRecordings(["take-1"]);
		const trimmed = runFor(/\/trimmed\.m4a$/)!;
		expect(trimmed[trimmed.indexOf("-c:a") + 1]).toBe("alac");
		expect(trimmed).toContain("-ss");
		expect(h.blob.putBlob).toHaveBeenCalledWith(
			expect.stringMatching(/^accounts\/a\/recordings\/r1\/take-t[a-z0-9]+\.m4a$/),
			expect.any(Buffer),
			"audio/mp4",
			"private",
		);
		expect(h.data.replaceRecordingSource).toHaveBeenCalledWith(
			"take-1",
			expect.objectContaining({
				codec: "alac",
				contentType: "audio/mp4",
				filename: expect.stringMatching(/^take-t[a-z0-9]+\.m4a$/),
				durationSeconds: expect.any(Number),
			}),
		);
		expect(h.blob.deleteBlobs).toHaveBeenCalledWith([
			`${PRIVATE}/accounts/a/recordings/r1/take.m4a`,
		]);

		vi.clearAllMocks();
		h.runs.length = 0;
		h.data.claimRecordingPlayback.mockResolvedValue(
			takeClaim({ trimSilence: true, codec: "opus" }),
		);
		probeSays("  Stream #0:0: Audio: opus, 48000 Hz, stereo", silenceLog);
		await renderRecordings(["take-2"]);
		const copied = runFor(/\/trimmed\.webm$/)!;
		expect(copied[copied.indexOf("-c:a") + 1]).toBe("copy");
	});
	it("leaves a take as recorded when the silence pass finds nothing to cut", async () => {
		h.data.claimRecordingPlayback.mockResolvedValue(
			takeClaim({ trimSilence: true, codec: "opus" }),
		);
		probeSays("  Stream #0:0: Audio: opus", "  Duration: 00:00:10.00\nsize=N/A time=00:00:10.00");
		await renderRecordings(["take-1"]);
		expect(runFor(/\/trimmed\./)).toBeUndefined();
		expect(h.data.replaceRecordingSource).not.toHaveBeenCalled();
		expect(h.data.finishRecordingPlayback).toHaveBeenCalledTimes(1);
	});
	it("fails the take and reports when the MP3 step breaks, after the FLAC was already swapped in", async () => {
		h.data.claimRecordingPlayback.mockResolvedValue(takeClaim());
		h.answer.mockImplementation((args) => {
			const last = args[args.length - 1];
			if (args.length === 3)
				return Object.assign(new Error("exit 1"), { stderr: "Audio: pcm_s16le" });
			if (last.endsWith("demo.mp3")) return new Error("mp3 failed");
			return { stderr: "" };
		});
		await renderRecordings(["take-1"]);
		expectReported("recording-playback", "take-1", "mp3 failed");
		expect(h.data.replaceRecordingSource).toHaveBeenCalledTimes(1);
		expect(h.data.failRecordingPlayback).toHaveBeenCalledWith("take-1");
		expect(h.data.finishRecordingPlayback).not.toHaveBeenCalled();
		expect(h.fs.removed).toHaveLength(1);
	});
});

describe("flacStudioSources", () => {
	const path = "accounts/a/studio/i1/src1.wav";
	const sourceRow = (over: Record<string, unknown> = {}) => ({
		id: "src1",
		accountId: "acct-1",
		url: `${PRIVATE}/${path}`,
		pathname: path,
		filename: "Take 3.wav",
		contentType: "audio/wav",
		codec: "pcm",
		status: "ready",
		sizeBytes: 4321,
		...over,
	});
	const flacFile = join(tmpdir(), "studio-flac-abc", "source.flac");
	beforeEach(() => {
		h.data.studioSourceForTranscode.mockResolvedValue(sourceRow());
		h.data.replaceStudioSourceFile.mockResolvedValue({ id: "src1" });
		h.fs.written.set(flacFile, Buffer.alloc(2000));
	});

	it("turns a WAV source into FLAC in its store, points the row at it and deletes the WAV", async () => {
		await flacStudioSources(["src1"]);
		const flac = runFor(/source\.flac$/)!;
		expect(flac.join(" ")).toContain("-map_metadata -1 -c:a flac -compression_level 5");
		expect(h.blob.putBlob).toHaveBeenCalledWith(
			"accounts/a/studio/i1/src1.flac",
			expect.any(Buffer),
			"audio/flac",
			"private",
		);
		expect(h.data.replaceStudioSourceFile).toHaveBeenCalledWith("acct-1", "src1", {
			url: `${PRIVATE}/accounts/a/studio/i1/src1.flac`,
			pathname: "accounts/a/studio/i1/src1.flac",
			filename: "Take 3.flac",
			contentType: "audio/flac",
			sizeBytes: 2000,
			codec: "flac",
		});
		expect(h.blob.deleteBlobs).toHaveBeenCalledWith([`${PRIVATE}/${path}`]);
		expect(h.fs.removed).toEqual([join(tmpdir(), "studio-flac-abc")]);
	});
	it("skips a source that is not WAV, not ready, already FLAC or gone, without fetching it", async () => {
		h.data.studioSourceForTranscode
			.mockResolvedValueOnce(
				sourceRow({ contentType: "audio/mpeg", codec: null, pathname: "a/s.mp3" }),
			)
			.mockResolvedValueOnce(sourceRow({ status: "uploading" }))
			.mockResolvedValueOnce(sourceRow({ pathname: "a/s.flac", codec: "flac" }))
			.mockResolvedValueOnce(null);
		await flacStudioSources(["s1", "s2", "s3", "s4"]);
		expect(h.blob.readBlob).not.toHaveBeenCalled();
		expect(h.blob.putBlob).not.toHaveBeenCalled();
	});
	it("keeps the WAV when the FLAC is not smaller", async () => {
		h.fs.written.set(flacFile, Buffer.alloc(4321));
		await flacStudioSources(["src1"]);
		expect(h.blob.putBlob).not.toHaveBeenCalled();
		expect(h.data.replaceStudioSourceFile).not.toHaveBeenCalled();
		expect(h.blob.deleteBlobs).not.toHaveBeenCalled();
		expect(h.fs.removed).toHaveLength(1);
	});
	it("removes the FLAC it wrote when the source was deleted meanwhile, and keeps the WAV's URL alone", async () => {
		h.data.replaceStudioSourceFile.mockResolvedValue(null);
		await flacStudioSources(["src1"]);
		expect(h.blob.deleteBlobs).toHaveBeenCalledTimes(1);
		expect(h.blob.deleteBlobs).toHaveBeenCalledWith([`${PRIVATE}/accounts/a/studio/i1/src1.flac`]);
	});
	it("logs a failed source and goes on to the next", async () => {
		const logged = vi.spyOn(console, "error").mockImplementation(() => {});
		h.blob.readBlob
			.mockResolvedValueOnce(new Response(null, { status: 404, statusText: "Not Found" }))
			.mockImplementation(async () => fetched());
		await flacStudioSources(["bad", "src1"]);
		expect(logged).toHaveBeenCalledWith("[studio-flac] bad:", expect.any(Error));
		expect(h.data.replaceStudioSourceFile).toHaveBeenCalledTimes(1);
		expect(h.fs.removed).toHaveLength(2);
		logged.mockRestore();
	});
});
