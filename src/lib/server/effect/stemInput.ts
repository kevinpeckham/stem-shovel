import type * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import { Readable } from "node:stream";
import { downloadToFile } from "./blobIo.js";
import { BlobError, type FfmpegError } from "./errors.js";
import { runFfmpeg } from "./ffmpeg.js";
import { BlobStore, type Ffmpeg } from "./services.js";

/**
 * A stem's source over this size is not downloaded by a job that holds
 * many stems on disk at once (the mix, the notes): a Vercel function's
 * `/tmp` is about 500 MB, shared by every job running on the instance. A
 * song of 44 stems failed its mix with ENOSPC on one stem's WAV, read
 * whole because its rendition was missing (Sentry STEM-SHOVEL-6Z,
 * 2026-11-26).
 */
export const STEM_INPUT_DISK_BYTES = 64 * 1024 * 1024;

/** What `stemInputFile` reads of a stem row. */
export interface StemInput {
	url: string;
	playbackStatus: string | null;
	playbackUrl: string | null;
	sizeBytes?: number | null;
}

/**
 * A stem's audio as a local file, for a job that reads the song's stems
 * together: its rendition when it has one (a few megabytes); else its
 * source, downloaded when small, and when it is over
 * `STEM_INPUT_DISK_BYTES` encoded from Blob as it streams (ffmpeg's stdin,
 * to AAC at the rendition's bitrate), so the whole source never touches
 * the disk. The streamed file is what the stem's rendition would have
 * been. ffmpeg is never handed the URL (FINDINGS.md, 2026-10-28).
 */
export function stemInputFile(
	stem: StemInput,
	file: string,
): Effect.Effect<void, BlobError | FfmpegError | Cause.TimeoutError, BlobStore | Ffmpeg> {
	if (stem.playbackStatus === "ready" && stem.playbackUrl)
		return downloadToFile(stem.playbackUrl, file);
	if ((stem.sizeBytes ?? 0) <= STEM_INPUT_DISK_BYTES) return downloadToFile(stem.url, file);
	return Effect.gen(function* () {
		const store = yield* BlobStore;
		const res = yield* store.read(stem.url);
		if (!res.ok || !res.body)
			return yield* new BlobError({ op: "read", url: stem.url, status: res.status });
		yield* Effect.annotateCurrentSpan("streamed", true);
		yield* runFfmpeg(
			[
				"-hide_banner",
				"-loglevel",
				"error",
				"-y",
				// A source cut short on its way from Blob fails the run, where ffmpeg would keep what arrived.
				"-xerror",
				"-i",
				"pipe:0",
				"-vn",
				"-map_metadata",
				"-1",
				"-c:a",
				"aac",
				"-b:a",
				"192k",
				// The job names its inputs without an extension.
				"-f",
				"mp4",
				file,
			],
			{ span: "stem.input.encode", input: Readable.fromWeb(res.body as never) },
		);
	}).pipe(Effect.withSpan("stem.input", { attributes: { url: stem.url } }));
}
