import { beforeEach, describe, expect, test, vi } from "vite-plus/test";

const captureMessage = vi.hoisted(() => vi.fn());
vi.mock("@sentry/sveltekit", () => ({ captureMessage }));
const { reportAudioStart } = await import("./reportAudioStart");

// In a block: `mockReset()` returns the mock, and a function a hook returns is run as its cleanup.
beforeEach(() => {
	captureMessage.mockReset();
});

describe("reportAudioStart", () => {
	test("a failed start is a warning under the one issue, tagged with the engine", async () => {
		await reportAudioStart(
			new DOMException("Failed to load worklet module script (HTTP status: 429)", "AbortError"),
			"studio",
		);
		expect(captureMessage).toHaveBeenCalledWith("An audio engine could not start", {
			level: "warning",
			fingerprint: ["audio-start-failed"],
			tags: { "audio.engine": "studio" },
			extra: {
				error: "AbortError: Failed to load worklet module script (HTTP status: 429)",
			},
		});
	});

	test("a value that is not an error is reported as text", async () => {
		await reportAudioStart("no audio device", "looper");
		expect(captureMessage.mock.calls[0]![1]).toMatchObject({
			tags: { "audio.engine": "looper" },
			extra: { error: "no audio device" },
		});
	});

	test("a Sentry that cannot be reached is not the caller's trouble", async () => {
		captureMessage.mockImplementation(() => {
			throw new Error("no Sentry here");
		});
		const outcome = await reportAudioStart(new Error("x"), "studio").then(
			() => "resolved",
			() => "rejected",
		);
		expect(outcome).toBe("resolved");
		expect(captureMessage).toHaveBeenCalledTimes(1);
	});
});
