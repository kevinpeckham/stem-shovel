import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createHmac } from "node:crypto";
import { JOB_KINDS } from "#lib/val/JobSchema.js";
import { callRoute, jsonPost } from "../../../../tests/helpers/fakeApiEvent";
import { asSignedOut, fakeId, httpError } from "../../../../tests/helpers/fakeRequestEvent";

/**
 * The jobs function: only the app's own token (an HMAC of the auth secret)
 * opens it, the body is a JobSchema, and each kind dispatches to its render
 * function after the 202. `background` runs the work here and keeps the
 * promise, so a test can await it.
 */
const h = vi.hoisted(() => ({
	env: { BETTER_AUTH_SECRET: "s3cret-of-the-test" } as Record<string, string | undefined>,
	pending: [] as Promise<void>[],
	contexts: [] as unknown[],
	reportError: vi.fn(),
	ensureOriginalMix: vi.fn(),
	ensureSongChords: vi.fn(async () => {}),
	ensureSongNotes: vi.fn(),
	traceTranscriptionDeps: vi.fn(),
	renderNotationPdf: vi.fn(),
	renderDawprojectExport: vi.fn(),
	renderStems: vi.fn(),
	renderDemos: vi.fn(),
	renderRecordings: vi.fn(),
	renderMixes: vi.fn(),
	renderSessions: vi.fn(),
	measureDemos: vi.fn(),
	measureSessions: vi.fn(),
	measureSessionSpectra: vi.fn(),
	measureStemMetadata: vi.fn(),
	measureStemWaves: vi.fn(),
	flacStudioSources: vi.fn(),
}));
vi.mock("varlock/env", () => ({ ENV: h.env, initVarlockEnv: () => {} }));
vi.mock("$app/env", () => ({ dev: false, building: false, browser: false, version: "0" }));
vi.mock("#lib/server/background.js", () => ({
	background: (work: () => Promise<void>, context?: unknown) => {
		h.contexts.push(context);
		h.pending.push(work());
	},
}));
vi.mock("#lib/server/reportError.js", () => ({ reportError: h.reportError }));
vi.mock("#lib/server/mix.js", () => ({ ensureOriginalMix: h.ensureOriginalMix }));
vi.mock("#lib/server/chords.js", () => ({ ensureSongChords: h.ensureSongChords }));
vi.mock("#lib/server/notes.js", () => ({
	ensureSongNotes: h.ensureSongNotes,
	traceTranscriptionDeps: h.traceTranscriptionDeps,
}));
vi.mock("#lib/server/notationPdf.js", () => ({ renderNotationPdf: h.renderNotationPdf }));
vi.mock("#lib/server/dawprojectExport.js", () => ({
	renderDawprojectExport: h.renderDawprojectExport,
}));
vi.mock("#lib/server/transcode.js", () => ({
	renderStems: h.renderStems,
	renderDemos: h.renderDemos,
	renderRecordings: h.renderRecordings,
	renderMixes: h.renderMixes,
	renderSessions: h.renderSessions,
	measureDemos: h.measureDemos,
	measureSessions: h.measureSessions,
	measureSessionSpectra: h.measureSessionSpectra,
	measureStemMetadata: h.measureStemMetadata,
	measureStemWaves: h.measureStemWaves,
	flacStudioSources: h.flacStudioSources,
}));

const { POST } = await import("./+server");
const { RUNNERS } = await import("./runners");

/** The token src/lib/server/jobs.ts derives: the same HMAC over the same label. */
const TOKEN = createHmac("sha256", h.env.BETTER_AUTH_SECRET ?? "")
	.update("background-jobs")
	.digest("hex");
const A = fakeId("song-a");
const B = fakeId("song-b");

function post(body: unknown, bearer: string | null = TOKEN) {
	const request = jsonPost("/api/jobs", body);
	if (bearer !== null) request.headers.set("authorization", `Bearer ${bearer}`);
	return callRoute(POST, asSignedOut(), request);
}
const settled = () => Promise.all(h.pending.splice(0));

beforeEach(() => {
	vi.clearAllMocks();
	h.pending.length = 0;
	h.contexts.length = 0;
});

describe("POST /api/jobs", () => {
	it("401 without a bearer token", async () => {
		await expect(post({ kind: "mix", ids: [A] }, null)).rejects.toMatchObject(httpError(401));
	});
	it("401 with the wrong token, even of the right length", async () => {
		await expect(post({ kind: "mix", ids: [A] }, "f".repeat(TOKEN.length))).rejects.toMatchObject(
			httpError(401),
		);
		expect(h.ensureOriginalMix).not.toHaveBeenCalled();
	});
	it("400 on a body that is not a job: unknown kind, no ids, ids that are not nanoids, bad JSON", async () => {
		await expect(post({ kind: "launder", ids: [A] })).rejects.toMatchObject(httpError(400));
		await expect(post({ kind: "mix", ids: [] })).rejects.toMatchObject(httpError(400));
		await expect(post({ kind: "mix", ids: ["../etc"] })).rejects.toMatchObject(httpError(400));
		await expect(post("{oops")).rejects.toMatchObject(httpError(400));
	});
	it("202 at once, then the mixes one after another", async () => {
		const res = await post({ kind: "mix", ids: [A, B] });
		expect(res.status).toBe(202);
		expect(await res.json()).toEqual({ accepted: "mix", count: 2 });
		await settled();
		expect(h.ensureOriginalMix.mock.calls).toEqual([[A], [B]]);
	});
	it("tells background the kind and count, and one song's failed mix leaves the next to run", async () => {
		const logged = vi.spyOn(console, "error").mockImplementation(() => {});
		const boom = new Error("ffmpeg exited 1");
		h.ensureOriginalMix.mockRejectedValueOnce(boom);
		await post({ kind: "mix", ids: [A, B] });
		await settled();
		expect(h.contexts).toEqual([{ kind: "mix", count: 2 }]);
		expect(h.ensureOriginalMix.mock.calls).toEqual([[A], [B]]);
		expect(h.reportError).toHaveBeenCalledTimes(1);
		expect(h.reportError).toHaveBeenCalledWith(boom, { job: "mix" }, { id: A });
		logged.mockRestore();
	});
	it("notes transcribe per song", async () => {
		await post({ kind: "notes", ids: [A] });
		await settled();
		expect(h.ensureSongNotes).toHaveBeenCalledWith(A);
	});
	it("stem, demo and recording playback render as one batch each", async () => {
		await post({ kind: "stem-playback", ids: [A, B] });
		await post({ kind: "demo-playback", ids: [A] });
		await post({ kind: "recording-playback", ids: [B] });
		await settled();
		expect(h.renderStems).toHaveBeenCalledWith([A, B]);
		expect(h.renderDemos).toHaveBeenCalledWith([A]);
		expect(h.renderRecordings).toHaveBeenCalledWith([B]);
	});
	it("a notation PDF engraves per file", async () => {
		await post({ kind: "notation-pdf", ids: [A] });
		await settled();
		expect(h.renderNotationPdf).toHaveBeenCalledWith(A);
		expect(h.traceTranscriptionDeps).not.toHaveBeenCalled();
	});
	it("renders a DAWproject export per file id", async () => {
		await post({ kind: "dawproject-export", ids: [A] });
		await settled();
		expect(h.renderDawprojectExport).toHaveBeenCalledWith(A);
	});
	it("Studio sources become FLAC as one batch", async () => {
		await post({ kind: "studio-flac", ids: [A, B] });
		await settled();
		expect(h.flacStudioSources).toHaveBeenCalledWith([A, B]);
	});
	it("every job kind has a runner, and every runner a kind", () => {
		expect(Object.keys(RUNNERS).toSorted()).toEqual([...JOB_KINDS].toSorted());
		for (const kind of JOB_KINDS) expect(RUNNERS[kind]).toBeTypeOf("function");
	});
	it("mix, session and the measuring kinds each reach their batch function", async () => {
		await post({ kind: "mix-playback", ids: [A] });
		await post({ kind: "session-playback", ids: [A] });
		await post({ kind: "demo-peaks", ids: [A] });
		await post({ kind: "session-peaks", ids: [B] });
		await post({ kind: "session-spectrum", ids: [A, B] });
		await post({ kind: "stem-metadata", ids: [A, B] });
		await settled();
		expect(h.renderMixes).toHaveBeenCalledWith([A]);
		expect(h.renderSessions).toHaveBeenCalledWith([A]);
		expect(h.measureDemos).toHaveBeenCalledWith([A]);
		expect(h.measureSessions).toHaveBeenCalledWith([B]);
		expect(h.measureSessionSpectra).toHaveBeenCalledWith([A, B]);
		expect(h.measureStemMetadata).toHaveBeenCalledWith([A, B]);
		await post({ kind: "stem-wave", ids: [B] });
		await settled();
		expect(h.measureStemWaves).toHaveBeenCalledWith([B]);
	});
});
