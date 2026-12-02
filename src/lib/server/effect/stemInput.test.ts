import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

// The live layers in services.ts wrap these; the tests provide fake layers.
vi.mock("#lib/server/data.js", () => ({}));
vi.mock("#lib/server/blob.js", () => ({}));

const { STEM_INPUT_DISK_BYTES, stemInputFile } = await import("./stemInput.js");
const { BlobStore, Ffmpeg } = await import("./services.js");
const { JobTuning } = await import("./tuning.js");

const SOURCE = "https://blob/a.wav";
const RENDITION = "https://blob/a.play-x.m4a";

/** Fake Blob and ffmpeg: what was read, and each ffmpeg run with whether it was handed a stream. The fake ffmpeg drains its input and writes its output file. */
function fakes() {
	const log = { reads: [] as string[], runs: [] as { args: string[]; piped: string }[] };
	const layer = Layer.mergeAll(
		Layer.succeed(BlobStore, {
			read: (url) => Effect.sync(() => (log.reads.push(url), new Response(`bytes of ${url}`))),
			put: () => Effect.die(new Error("no puts here")),
			delete: () => Effect.die(new Error("no deletes here")),
		}),
		Layer.succeed(Ffmpeg, {
			run: (args, options) =>
				Effect.promise(async () => {
					let piped = "";
					for await (const chunk of (options?.input ?? []) as Readable) piped += String(chunk);
					log.runs.push({ args, piped });
					await writeFile(args.at(-1)!, "encoded");
					return { stdout: "", stderr: "" };
				}),
			stream: () => Effect.die(new Error("no streaming here")),
		}),
	);
	return { log, layer };
}

let dir = "";
beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), "steminput-test-"));
});
afterEach(async () => {
	await rm(dir, { recursive: true, force: true });
});

async function fetched(stem: Parameters<typeof stemInputFile>[0]) {
	const { log, layer } = fakes();
	const file = join(dir, "in-0");
	await Effect.runPromise(
		stemInputFile(stem, file).pipe(
			Effect.provide(layer),
			Effect.provideService(JobTuning, { retryBase: "1 millis", ffmpegTimeout: "1 second" }),
		),
	);
	return { log, content: await readFile(file, "utf8") };
}

describe("stemInputFile", () => {
	test("a stem with a rendition: the rendition, downloaded, whatever its source's size", async () => {
		const { log, content } = await fetched({
			url: SOURCE,
			playbackStatus: "ready",
			playbackUrl: RENDITION,
			sizeBytes: STEM_INPUT_DISK_BYTES * 10,
		});
		expect(log.reads).toEqual([RENDITION]);
		expect(log.runs).toEqual([]);
		expect(content).toBe(`bytes of ${RENDITION}`);
	});

	test("no rendition and a small source: the source, downloaded", async () => {
		for (const playbackStatus of ["pending", "failed", null] as const) {
			const { log, content } = await fetched({
				url: SOURCE,
				playbackStatus,
				playbackUrl: null,
				sizeBytes: STEM_INPUT_DISK_BYTES,
			});
			expect(log.reads).toEqual([SOURCE]);
			expect(log.runs).toEqual([]);
			expect(content).toBe(`bytes of ${SOURCE}`);
		}
	});

	test("no rendition and a source too big for the disk: encoded from Blob as it streams, never stored whole", async () => {
		const { log, content } = await fetched({
			url: SOURCE,
			playbackStatus: "failed",
			playbackUrl: null,
			sizeBytes: STEM_INPUT_DISK_BYTES + 1,
		});
		expect(log.reads).toEqual([SOURCE]);
		expect(log.runs).toHaveLength(1);
		const { args, piped } = log.runs[0]!;
		// ffmpeg reads the source on its stdin and writes a compact file where the job wants its input.
		expect(piped).toBe(`bytes of ${SOURCE}`);
		expect(args[args.indexOf("-i") + 1]).toBe("pipe:0");
		expect(args.join(" ")).toContain("-c:a aac");
		expect(args.at(-1)).toBe(join(dir, "in-0"));
		expect(content).toBe("encoded");
	});
});
