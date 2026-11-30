import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import type { SongChange } from "#lib/val/SongChangeSchema.js";

/** The rows a song's tempo, key and time signature are edited in: the settings' (every kind) and the player's overlays (one kind). */
vi.mock("#lib/remote/songs.remote.js", () => ({ saveChanges: vi.fn(async () => {}) }));
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify: vi.fn() }));

const { default: SongChangeRows } = await import("./SongChangeRows.svelte");
const { SongChanges } = await import("#lib/state/songChanges.svelte.js");

const SONG: SongChange[] = [
	{ kind: "tempo", start: 0, value: "120" },
	{ kind: "meter", start: 0, value: "4/4" },
	{ kind: "key", start: 0, value: "E" },
	{ kind: "tempo", start: 30, value: "100" },
];
function make(changes: SongChange[] = SONG) {
	const sc = new SongChanges({
		song: () => ({ id: "song1", changes }),
		posCtx: () => ({ fps: 25, grid: null }),
		onsaved: async () => {},
	});
	sc.reset();
	return sc;
}
/** By label: a time signature's value is a combobox (it suggests 4/4, 3/4 …), the others plain text. */
const values = () => screen.getAllByLabelText("Value").map((el) => (el as HTMLInputElement).value);

describe("SongChangeRows", () => {
	beforeEach(() => vi.clearAllMocks());

	test("every change as a row: when, what, the value and Remove", () => {
		render(SongChangeRows, { changes: make() });
		expect(values()).toEqual(["120", "4/4", "E", "100"]);
		expect(screen.getAllByRole("combobox", { name: "What changes" })).toHaveLength(4);
		expect(screen.getAllByRole("button", { name: "Remove" })).toHaveLength(4);
	});

	test("for one kind (the player's overlay): only its rows, with no choice of kind", () => {
		render(SongChangeRows, { changes: make(), kind: "tempo" });
		expect(values()).toEqual(["120", "100"]);
		expect(screen.queryByRole("combobox", { name: "What changes" })).toBeNull();
		expect(
			screen
				.getAllByRole("textbox", { name: "Change time" })
				.map((el) => (el as HTMLInputElement).value),
		).toEqual(["00:00:00.00", "00:30:00.00"]);
	});

	test("Remove in a one-kind list takes that row out of the song's rows and leaves the other kinds", async () => {
		const sc = make();
		const user = userEvent.setup();
		render(SongChangeRows, { changes: sc, kind: "tempo" });
		await user.click(screen.getAllByRole("button", { name: "Remove" })[1]!);
		expect(sc.rows.map((r) => `${r.kind} ${r.value}`)).toEqual(["tempo 120", "meter 4/4", "key E"]);
		expect(values()).toEqual(["120"]);
	});

	test("a typed value lands in the row it was typed in", async () => {
		const sc = make();
		const user = userEvent.setup();
		render(SongChangeRows, { changes: sc, kind: "key" });
		const value = screen.getByRole("textbox", { name: "Value" });
		await user.clear(value);
		await user.type(value, "F#m");
		expect(sc.rows.find((r) => r.kind === "key")?.value).toBe("F#m");
		expect(sc.rows.filter((r) => r.kind === "tempo").map((r) => r.value)).toEqual(["120", "100"]);
	});

	test("a song with none of the kind says so", () => {
		render(SongChangeRows, {
			changes: make([{ kind: "tempo", start: 0, value: "120" }]),
			kind: "key",
		});
		expect(screen.getByText("No key yet.")).toBeInTheDocument();
		expect(screen.queryByRole("textbox", { name: "Value" })).toBeNull();
	});

	test("a tempo in a compound meter offers its unit, in either list", () => {
		const sc = make([
			{ kind: "meter", start: 0, value: "6/8" },
			{ kind: "tempo", start: 0, value: "120" },
		]);
		const { container } = render(SongChangeRows, { changes: sc, kind: "tempo" });
		expect(within(container).getByRole("combobox", { name: "Tempo unit" })).toBeInTheDocument();
	});
});
