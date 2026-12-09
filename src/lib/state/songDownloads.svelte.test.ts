import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

/**
 * The song page's downloads over stand-ins: the mix, the zip, the default mix
 * and the Dawn import are recorded calls, the notices and the navigation too.
 */
const saveMix = vi.hoisted(() => vi.fn(async () => {}));
const saveStemsZip = vi.hoisted(() =>
	vi.fn(
		async (
			stems: { label: string }[],
			_name: string,
			onProgress?: (done: number, total: number) => void,
		) => {
			for (let i = 0; i <= stems.length; i++) onProgress?.(i, stems.length);
		},
	),
);
const mixQuery = vi.hoisted(() =>
	vi.fn((mode: string, engine?: { audible: boolean } | null) =>
		mode !== "custom" ? "" : engine?.audible ? "?stems=a:1.000" : null,
	),
);
vi.mock("#lib/audio/downloads.js", () => ({ saveMix, saveStemsZip, mixQuery }));
const saveDefaultMix = vi.hoisted(() => vi.fn(async (_args: unknown) => {}));
vi.mock("#lib/remote/songs.remote.js", () => ({ saveDefaultMix }));
const importSongStems = vi.hoisted(() =>
	vi.fn(async (_args: unknown) => ({ ideaId: "idea1", tracks: 3, left: 0 })),
);
vi.mock("#lib/remote/studio.remote.js", () => ({ importSongStems }));
const notify = vi.hoisted(() => vi.fn());
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify }));
const goto = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("$app/navigation", () => ({ goto }));

const { SongDownloads } = await import("./songDownloads.svelte.js");

const song = { id: "song1", slug: "letter-lands", version: "1.2.3", project: { slug: "badverbs" } };
const stem = (label: string) => ({ url: `https://blob/${label}`, filename: `${label}.wav`, label });

function setup(
	opts: {
		ready?: ReturnType<typeof stem>[];
		engine?: unknown;
		arrangementId?: string | null;
	} = {},
) {
	const onmixsaved = vi.fn(async () => {});
	const downloads = new SongDownloads({
		song: () => ({ ...song, arrangementId: opts.arrangementId ?? null }),
		ready: () => opts.ready ?? [stem("Bass"), stem("Drums")],
		engine: () => (opts.engine ?? null) as never,
		onmixsaved,
	});
	return { downloads, onmixsaved };
}

beforeEach(() => {
	for (const m of [saveMix, saveStemsZip, mixQuery, saveDefaultMix, importSongStems, notify, goto])
		m.mockClear();
});
afterEach(() => {
	vi.unstubAllGlobals();
});

describe("SongDownloads", () => {
	test("names every download after the project, the song and its version", () => {
		expect(setup().downloads.name).toBe("badverbs-letter-lands-v1.2.3");
	});

	test("the original mix renders under its name, mixing while it does", async () => {
		const { downloads } = setup();
		saveMix.mockImplementationOnce(async () => {
			expect(downloads.mixing).toBe("original");
		});
		await downloads.downloadMix("original");
		expect(saveMix).toHaveBeenCalledWith("song1", "badverbs-letter-lands-v1.2.3", "original", "");
		expect(downloads.mixing).toBeNull();
		expect(downloads.mixError).toBeNull();
	});

	test("a custom mix with nothing audible is refused with a message", async () => {
		const { downloads } = setup({ engine: { audible: false } });
		await downloads.downloadMix("custom");
		expect(downloads.mixError).toBe("Nothing is audible — unmute a stem first.");
		expect(saveMix).not.toHaveBeenCalled();
	});

	test("a failed mix keeps the server's message", async () => {
		const { downloads } = setup({ engine: { audible: true } });
		saveMix.mockRejectedValueOnce(new Error("Mix failed"));
		await downloads.downloadMix("custom");
		expect(downloads.mixError).toBe("Mix failed");
		expect(downloads.mixing).toBeNull();
	});

	test("the zip reports its progress, then clears it and says the browser is saving", async () => {
		const { downloads } = setup();
		const seen: (string | null)[] = [];
		saveStemsZip.mockImplementationOnce(async (_stems, _name, onProgress) => {
			onProgress?.(1, 2);
			seen.push(downloads.zipping);
		});
		await downloads.downloadAll();
		expect(seen).toEqual(["Preparing… 1 of 2"]);
		expect(downloads.zipping).toBeNull();
		expect(notify).toHaveBeenLastCalledWith(
			"Stems zip ready (2 stems): your browser is saving it",
			{ id: "stems-zip", kind: "success" },
		);
	});

	test("no ready stems, no zip", async () => {
		const { downloads } = setup({ ready: [] });
		await downloads.downloadAll();
		expect(saveStemsZip).not.toHaveBeenCalled();
	});

	test("a failed zip is an error notice", async () => {
		const { downloads } = setup();
		saveStemsZip.mockRejectedValueOnce(new Error("Network down"));
		await downloads.downloadAll();
		expect(notify).toHaveBeenLastCalledWith("Could not prepare the stems zip: Network down", {
			id: "stems-zip",
			kind: "error",
		});
		expect(downloads.zipping).toBeNull();
	});

	test("Open in Dawn imports the stems and goes to the new Dawn song", async () => {
		const { downloads } = setup();
		await downloads.openInDawn();
		expect(importSongStems).toHaveBeenCalledWith({ songId: "song1" });
		expect(goto).toHaveBeenCalledWith("/multitrack-recorder?song=idea1");
		expect(downloads.openingInDawn).toBe(false);
	});

	test("Open in Dawn says so on the page while the stems are copied, not only in the menu that started it (a user's report, 2026-10-30)", async () => {
		const { downloads } = setup();
		let finish: (made: { ideaId: string; tracks: number; left: number }) => void = () => {};
		importSongStems.mockReturnValueOnce(new Promise((r) => (finish = r)));
		const opening = downloads.openInDawn();
		// The menu may have closed by now; the notice stays until the copy is done.
		expect(notify).toHaveBeenLastCalledWith("Loading the song's stems into Dawn…", {
			id: "open-in-dawn",
			kind: "info",
			timeout: null,
			dismissable: false,
		});
		expect(goto).not.toHaveBeenCalled();
		finish({ ideaId: "idea1", tracks: 5, left: 0 });
		await opening;
		// In Dawn the screen takes over ("Loading audio · 0 of 5 ready"): the notice says what arrived, not that it is loaded.
		expect(notify).toHaveBeenLastCalledWith("5 stems opened in Dawn", {
			id: "open-in-dawn",
			kind: "success",
		});
	});

	test("Open in Dawn that fails turns the same notice into the error", async () => {
		const { downloads } = setup();
		importSongStems.mockRejectedValueOnce(new Error("Network down"));
		await downloads.openInDawn();
		expect(notify).toHaveBeenLastCalledWith("Could not load the stems into Dawn: Network down", {
			id: "open-in-dawn",
			kind: "error",
		});
		expect(goto).not.toHaveBeenCalled();
	});

	test("saving the default mix sends the rounded levels and the mutes after a confirmation", async () => {
		vi.stubGlobal(
			"confirm",
			vi.fn(() => true),
		);
		const engine = {
			stems: [
				{ id: "s1", gain: 0.123456, pan: -0.3333, muted: false },
				{ id: "s2", gain: 1, pan: 0, muted: true },
			],
		};
		const { downloads, onmixsaved } = setup({ engine });
		await downloads.saveMixAsDefault();
		expect(saveDefaultMix).toHaveBeenCalledWith({
			id: "song1",
			gains: [
				{ id: "s1", gain: 0.123, pan: -0.33, muted: false },
				{ id: "s2", gain: 1, pan: 0, muted: true },
			],
			arrangementId: null,
		});
		expect(onmixsaved).toHaveBeenCalled();
		// Said where it reaches: the faders alone looked saved, and the project page did not follow them (a request, 2026-09-30).
		expect(notify).toHaveBeenLastCalledWith(
			"Saved as the default mix. The project page's stems mix follows once it has re-rendered.",
		);
		expect(vi.mocked(confirm).mock.calls.at(-1)?.[0]).toMatch(
			/everyone who opens this song.*project page/s,
		);
		expect(downloads.savingMix).toBe(false);
	});

	test("on an alternate arrangement the default mix is its own", async () => {
		vi.stubGlobal(
			"confirm",
			vi.fn(() => true),
		);
		const engine = { stems: [{ id: "s1", gain: 1, pan: 0, muted: true }] };
		const { downloads } = setup({ engine, arrangementId: "alt1" });
		await downloads.saveMixAsDefault();
		expect(saveDefaultMix).toHaveBeenCalledWith({
			id: "song1",
			gains: [{ id: "s1", gain: 1, pan: 0, muted: true }],
			arrangementId: "alt1",
		});
		expect(notify).toHaveBeenLastCalledWith("Saved as the default mix");
	});

	test("declining the confirmation saves nothing", async () => {
		vi.stubGlobal(
			"confirm",
			vi.fn(() => false),
		);
		const { downloads, onmixsaved } = setup({ engine: { stems: [] } });
		await downloads.saveMixAsDefault();
		expect(saveDefaultMix).not.toHaveBeenCalled();
		expect(onmixsaved).not.toHaveBeenCalled();
	});
});
