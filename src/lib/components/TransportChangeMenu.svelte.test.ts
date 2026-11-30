import { installFakePopover } from "../../../tests/helpers/fakePopover";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import type { SongChange } from "#lib/val/SongChangeSchema.js";

/** The player's overlay on the tempo, the key or the time signature: that kind's changes, edited where they are read. */
const saveChanges = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("#lib/remote/songs.remote.js", () => ({ saveChanges }));
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify: vi.fn() }));

const { default: TransportChangeMenu } = await import("./TransportChangeMenu.svelte");
const { SongChanges } = await import("#lib/state/songChanges.svelte.js");

beforeAll(installFakePopover);
beforeEach(() => vi.clearAllMocks());

const SONG: SongChange[] = [
	{ kind: "tempo", start: 0, value: "120" },
	{ kind: "meter", start: 0, value: "4/4" },
	{ kind: "tempo", start: 30, value: "100" },
];
function setup(kind: "tempo" | "key" | "meter", label: string, changes: SongChange[] = SONG) {
	const song = { id: "song1", changes };
	const sc = new SongChanges({
		song: () => song,
		posCtx: () => ({ fps: 25, grid: null }),
		onsaved: async () => {},
	});
	render(TransportChangeMenu, { kind, label, changes: sc, at: () => 12.5 });
	return { sc, user: userEvent.setup() };
}
const values = () => screen.getAllByLabelText("Value").map((el) => (el as HTMLInputElement).value);
/** Whether the overlay is shut (the fake popover hides a closed one, as a browser does). */
const closed = () => (document.querySelector("[popover]") as HTMLElement).style.display === "none";

describe("TransportChangeMenu", () => {
	test("the readout is the button: it opens the song's tempo changes as rows", async () => {
		const { user } = setup("tempo", "120 bpm");
		const trigger = screen.getByRole("button", { name: "Tempo: 120 bpm. Edit the tempo changes" });
		expect(trigger).toHaveTextContent("120 bpm");
		await user.click(trigger);
		expect(closed()).toBe(false);
		expect(values()).toEqual(["120", "100"]);
		expect(screen.getByRole("heading", { name: "Tempo" })).toBeVisible();
	});

	test("opening starts from the song's own rows, whatever was left unsaved before", async () => {
		const { sc, user } = setup("tempo", "120 bpm");
		sc.reset();
		sc.rows[0]!.value = "999";
		await user.click(screen.getByRole("button", { name: /^Tempo:/ }));
		expect(values()).toEqual(["120", "100"]);
	});

	test("Add puts a change at the playhead; Save writes every kind's rows and closes", async () => {
		const { user } = setup("tempo", "120 bpm");
		await user.click(screen.getByRole("button", { name: /^Tempo:/ }));
		await user.click(screen.getByRole("button", { name: "Add a tempo change at the playhead" }));
		expect(
			screen.getAllByLabelText("Change time").map((el) => (el as HTMLInputElement).value),
		).toEqual(["00:00:00.00", "00:30:00.00", "00:12:12.40"]);
		await user.type(screen.getAllByLabelText("Value")[2]!, "90");
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(saveChanges).toHaveBeenCalledWith({
			id: "song1",
			arrangementId: null,
			changes: [
				{ kind: "tempo", start: 0, value: "120" },
				{ kind: "meter", start: 0, value: "4/4" },
				{ kind: "tempo", start: 30, value: "100" },
				{ kind: "tempo", start: 12.5, value: "90" },
			],
		});
		expect(closed()).toBe(true);
	});

	test("a value that is not a tempo keeps the overlay open with the reason", async () => {
		const { user } = setup("tempo", "120 bpm");
		await user.click(screen.getByRole("button", { name: /^Tempo:/ }));
		await user.clear(screen.getAllByLabelText("Value")[0]!);
		await user.type(screen.getAllByLabelText("Value")[0]!, "fast");
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(saveChanges).not.toHaveBeenCalled();
		expect(screen.getByRole("alert").textContent).toMatch(/^Tempo at 00:00:00\.00/);
		expect(closed()).toBe(false);
	});

	test("Remove takes a change out, and Cancel closes without saving", async () => {
		const { user } = setup("tempo", "120 bpm");
		await user.click(screen.getByRole("button", { name: /^Tempo:/ }));
		await user.click(screen.getAllByRole("button", { name: "Remove" })[1]!);
		expect(values()).toEqual(["120"]);
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		expect(saveChanges).not.toHaveBeenCalled();
		expect(closed()).toBe(true);
	});

	test("a song with no key yet: the button offers to set one, and the first key starts the song", async () => {
		const { user } = setup("key", "");
		const trigger = screen.getByRole("button", { name: "Key: not set. Edit the key changes" });
		expect(trigger).toHaveTextContent("Set key");
		await user.click(trigger);
		expect(screen.getByText("No key yet.")).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Add a key change at the playhead" }));
		expect((screen.getByLabelText("Change time") as HTMLInputElement).value).toBe("00:00:00.00");
	});

	test("each overlay carries a tip on how to use it, with how that kind is written", async () => {
		const { user } = setup("key", "E");
		await user.click(screen.getByRole("button", { name: /^Key:/ }));
		const tip = screen.getByRole("button", { name: "About editing the key" });
		expect(tip).toBeInTheDocument();
		expect(document.body.textContent).toContain(
			"Type a key as a chart writes it, such as E, F#m or Bb.",
		);
		expect(document.body.textContent).toContain("Add for a new one where the playhead is");
	});

	test("the time signature's overlay is named for it", async () => {
		const { user } = setup("meter", "4/4");
		await user.click(
			screen.getByRole("button", { name: "Time signature: 4/4. Edit the time signature changes" }),
		);
		expect(values()).toEqual(["4/4"]);
		expect(screen.getByRole("heading", { name: "Time signature" })).toBeVisible();
	});
});
