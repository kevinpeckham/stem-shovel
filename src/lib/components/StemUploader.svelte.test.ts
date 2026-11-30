import { fireEvent, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

/**
 * The uploader's batch belongs to the song it was started on. The song
 * page keeps its components' props alive from one song to the next, and a
 * batch outlives the visit: the transfer, the decode and the detection are
 * stand-ins here, so the test can move the page to another song between
 * two files of one batch.
 */
const upload = vi.hoisted(() => ({ postJson: vi.fn(), uploadStemFile: vi.fn() }));
vi.mock("#lib/upload.js", () => upload);
vi.mock("$app/navigation", () => ({ refreshAll: vi.fn(async () => {}) }));
const DETECTION = { tempo: { bpm: 120 }, meter: { value: "4/4" }, key: { value: "G major" } };
vi.mock("#lib/audio/analysis.js", () => ({
	extractFeatures: () => ({}),
	extractKeySegments: () => [],
	combineFeatures: (list: unknown[]) => (list.length ? {} : null),
	combineKeySegments: () => [],
	analyse: () => DETECTION,
	detectKeys: () => [{ start: 0, value: "G major", confidence: 1 }],
}));

const { default: StemUploader } = await import("./StemUploader.svelte");

/** Each file's transfer waits here until the test lets it through. */
let gates: (() => void)[] = [];

beforeEach(() => {
	gates = [];
	vi.stubGlobal(
		"AudioContext",
		class {
			close = async () => {};
		},
	);
	upload.postJson.mockImplementation(async (_url: string, body: { filename: string }) => ({
		stemId: `stem-${body.filename}`,
		pathname: `p/${body.filename}`,
	}));
	upload.uploadStemFile.mockImplementation(
		async (
			_file: File,
			reserve: () => Promise<unknown>,
			opts: { onDecoded?: (b: unknown) => void },
		) => {
			await reserve();
			await new Promise<void>((r) => gates.push(r));
			opts.onDecoded?.({ duration: 30 });
		},
	);
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.clearAllMocks();
});

/** Lets the next waiting transfer through, once one is waiting. */
async function pass() {
	await vi.waitFor(() => expect(gates.length).toBeGreaterThan(0));
	gates.shift()!();
}

describe("StemUploader", () => {
	test("a batch stays with the song it was started on when the page moves to another", async () => {
		const onanalysis = vi.fn();
		const onuploaded = vi.fn();
		const { rerender, container } = render(StemUploader, {
			songId: "song1",
			stemCount: 0,
			onanalysis,
			onuploaded,
		});
		const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
		Object.defineProperty(input, "files", {
			configurable: true,
			value: [new File(["a"], "drums.wav"), new File(["b"], "bass.wav")],
		});
		await fireEvent.change(input);
		// The first file is on its way; the page now shows another song (and hands the uploader its id).
		await vi.waitFor(() => expect(upload.postJson).toHaveBeenCalledTimes(1));
		await rerender({ songId: "song2" });
		await pass();
		await pass();
		await vi.waitFor(() => expect(onanalysis).toHaveBeenCalled());
		// Both files were reserved on the first song …
		expect(
			upload.postJson.mock.calls.map(([, body]) => (body as { songId: string }).songId),
		).toEqual(["song1", "song1"]);
		// … and what the batch sounded like is that song's, said so to whoever applies it.
		expect(onanalysis).toHaveBeenCalledWith(DETECTION, expect.any(Array), {
			id: "song1",
			arrangementId: null,
		});
		// The page's own follow-up (the version offer) is for the song it shows now, which got no stems.
		await vi.waitFor(() =>
			expect(container.querySelector("label")?.textContent).not.toMatch(/Uploading/),
		);
		expect(onuploaded).not.toHaveBeenCalled();
	});

	test("on the song it was started on, the page hears the batch is in", async () => {
		const onuploaded = vi.fn();
		const { container } = render(StemUploader, { songId: "song1", stemCount: 0, onuploaded });
		const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
		Object.defineProperty(input, "files", {
			configurable: true,
			value: [new File(["a"], "drums.wav")],
		});
		await fireEvent.change(input);
		await pass();
		await vi.waitFor(() => expect(onuploaded).toHaveBeenCalledTimes(1));
	});
});
