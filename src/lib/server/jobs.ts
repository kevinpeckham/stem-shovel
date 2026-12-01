import { background } from "#lib/server/background.js";
import { dispatchJob } from "#lib/server/effect/dispatch.js";
import type { JobKind } from "#lib/val/JobSchema.js";
import { dev } from "$app/env";
import { getRequestEvent } from "$app/server";
import { ENV } from "varlock/env";
import { createHmac, timingSafeEqual } from "node:crypto";
import * as Effect from "effect/Effect";

/**
 * Background work (renditions, mixes, notes, notation PDFs) runs in the app's own jobs
 * function, `POST /api/jobs`, not in the function that served the page: the
 * page functions then never load ffmpeg or the transcription stack, which
 * keeps their cold starts short and their bundles small (docs/environment.md
 * "Cold starts"). The scheduler posts the job after the response
 * (`background`), with a timeout and one retry of a transport failure
 * (src/lib/server/effect/dispatch.ts); the jobs route answers 202 at once and does the work in
 * its own `waitUntil`. The route is for this app only: the caller proves
 * itself with a token derived from the auth secret, so no extra secret is
 * configured per stage. In development the dev server serves both sides.
 */
function jobsToken(): string {
	return createHmac("sha256", ENV.BETTER_AUTH_SECRET).update("background-jobs").digest("hex");
}

/** Whether a bearer token is this app's jobs token, in constant time. */
export function isJobsToken(bearer: string | null): boolean {
	const expected = Buffer.from(jobsToken());
	const given = Buffer.from(bearer ?? "");
	return given.length === expected.length && timingSafeEqual(given, expected);
}

/** The origin to call back on: the current request's, else the site's own. */
function originOfRequest(): string {
	// The dev server is reached through proxies whose origin it cannot call back; it listens on localhost.
	if (dev) return "http://localhost:5173";
	try {
		return getRequestEvent().url.origin;
	} catch {
		const host = ENV.VERCEL_PROJECT_PRODUCTION_URL;
		return host ? `https://${host}` : "http://localhost:5173";
	}
}

function scheduleJob(kind: JobKind, ids: string[]) {
	const unique = [...new Set(ids)];
	if (unique.length === 0) return;
	const origin = originOfRequest();
	background(
		() =>
			Effect.runPromise(
				dispatchJob(`${origin}/api/jobs`, jobsToken(), { kind, ids: unique }).pipe(
					Effect.withSpan("jobs.dispatch", { attributes: { kind, count: unique.length } }),
				),
			),
		{ kind: "schedule", count: unique.length },
	);
}

/** Renders the songs' original mixes, one after another. */
export const scheduleMix = (songIds: string[]) => scheduleJob("mix", songIds);
/** Transcribes the songs' notes for the chart draft (each picks up where it left off). */
export const scheduleNotes = (songIds: string[]) => scheduleJob("notes", songIds);
/** The chord model over a song's mix (src/lib/server/chords.ts): after the mix renders, and from the song page as a backstop. */
export const scheduleChords = (songIds: string[]) => scheduleJob("chords", songIds);
/** Renders the stems' playback renditions, then their songs' mixes and notes. */
export const schedulePlayback = (stemIds: string[]) => scheduleJob("stem-playback", stemIds);
/** Demo recordings become MP3s. */
export const scheduleDemoPlayback = (demoIds: string[]) => scheduleJob("demo-playback", demoIds);
/** A mix's MP3 (docs/mixes.md). */
export const scheduleMixPlayback = (mixIds: string[]) => scheduleJob("mix-playback", mixIds);
/** Takes (docs/demo-recording.md) get the same MP3. */
export const scheduleRecordingPlayback = (recordingIds: string[]) =>
	scheduleJob("recording-playback", recordingIds);
/** Session recordings (docs/uploads-and-blob.md, "Sessions") become MP3s. */
export const scheduleSessionPlayback = (recordingIds: string[]) =>
	scheduleJob("session-playback", recordingIds);
/** Measures the waveform of demos and session recordings whose MP3 was rendered before the review (docs/uploads-and-blob.md, "Sessions"). */
export const scheduleDemoPeaks = (demoIds: string[]) => scheduleJob("demo-peaks", demoIds);
export const scheduleSessionPeaks = (recordingIds: string[]) =>
	scheduleJob("session-peaks", recordingIds);
/** Measures the octave-band spectrum of session recordings with an MP3, for the player's Auto EQ (docs/uploads-and-blob.md, "Auto EQ"). */
export const scheduleSessionSpectrum = (recordingIds: string[]) =>
	scheduleJob("session-spectrum", recordingIds);
/** Measures stems that have no stored length, peaks or channels (docs/uploads-and-blob.md, "Stems measured after the fact"). */
export const scheduleStemMetadata = (stemIds: string[]) => scheduleJob("stem-metadata", stemIds);
/** Makes the detail peaks of stems whose rendition has none yet (docs/stem-engine.md "Zoom"). */
export const scheduleStemWave = (stemIds: string[]) => scheduleJob("stem-wave", stemIds);
/** A ready notation file is engraved to a PDF (src/lib/server/notationPdf.ts). */
/** A DAWproject of a Dawn song rendered into a song's files (docs/dawproject-plan.md, phase 2): the file row made first. */
export const scheduleDawprojectExport = (fileId: string) =>
	scheduleJob("dawproject-export", [fileId]);
export const scheduleNotationPdf = (notationId: string) =>
	scheduleJob("notation-pdf", [notationId]);
/** Studio sources still in WAV become FLAC, the row then pointing at it (src/lib/server/transcode.ts `flacStudioSources`). */
export const scheduleStudioFlac = (sourceIds: string[]) => scheduleJob("studio-flac", sourceIds);
