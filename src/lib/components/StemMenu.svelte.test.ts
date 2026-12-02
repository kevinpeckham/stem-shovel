import { installFakePopover } from "../../../tests/helpers/fakePopover";
import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, test, vi } from "vite-plus/test";

beforeAll(installFakePopover);

/** The stem menu over stand-in remote forms that never submit. */
const forms = vi.hoisted(() => {
	const form = {
		enhance: () => ({}),
		pending: 0,
		fields: { id: { as: (type: string, value: string) => ({ name: "id", type, value }) } },
	};
	return {
		deleteStem: { for: () => form },
		removeStemMidi: { for: () => form },
		renameStem: vi.fn(),
		setStemDetail: vi.fn(),
		setStemNotes: vi.fn(),
		reorderStems: vi.fn(),
		setSongVersion: vi.fn(),
		setStemTint: vi.fn(),
	};
});
vi.mock("#lib/remote/songs.remote.js", () => forms);
const saveAs = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("#lib/upload.js", () => ({ saveAs }));
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify: vi.fn() }));

const { default: StemMenu } = await import("./StemMenu.svelte");
const { StemActions } = await import("#lib/state/stemActions.svelte.js");

const stem = { id: "s1", label: "Bass", tint: "sea" } as never;
const row = {
	url: "https://blob/bass.wav",
	filename: "bass.wav",
	sizeBytes: 2048,
	sampleRate: 48000,
	midiUrl: "https://blob/bass.mid",
	midiFilename: "bass.mid",
	instrument: "Bass guitar",
	player: "Kevin",
	notes: "SansAmp, flatwounds.",
};

function setup(canEdit: boolean, withRow = true, member = canEdit, over: Partial<typeof row> = {}) {
	const r = withRow ? { ...row, ...over } : undefined;
	const actions = new StemActions({
		song: () => ({ id: "song1", version: "1.0.0" }),
		onsaved: vi.fn(),
	});
	const tint = vi.spyOn(actions, "tint").mockResolvedValue();
	const rename = vi.spyOn(actions, "rename").mockResolvedValue();
	const renameTo = vi.spyOn(actions, "renameTo").mockResolvedValue(true);
	const setDetail = vi.spyOn(actions, "setDetail").mockResolvedValue(true);
	const saveNotes = vi.spyOn(actions, "saveNotes").mockResolvedValue(true);
	const { container } = render(StemMenu, { props: { stem, row: r, actions, canEdit, member } });
	return { actions, tint, rename, renameTo, setDetail, saveNotes, container };
}

describe("StemMenu", () => {
	test("a member edits the name, the instrument and the player in place: each saves as it is left", async () => {
		const user = userEvent.setup();
		const { renameTo, setDetail } = setup(true);
		await user.click(screen.getByRole("button", { name: "Bass: options" }));
		const name = screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement;
		const instrument = screen.getByRole("textbox", { name: "Instrument" }) as HTMLInputElement;
		const player = screen.getByRole("textbox", { name: "Player" }) as HTMLInputElement;
		expect([name.value, instrument.value, player.value]).toEqual(["Bass", "Bass guitar", "Kevin"]);
		await fireEvent.change(instrument, { target: { value: "Upright bass" } });
		expect(setDetail).toHaveBeenCalledWith("s1", "instrument", "Upright bass");
		await fireEvent.change(player, { target: { value: "" } });
		expect(setDetail).toHaveBeenCalledWith("s1", "player", "");
		await fireEvent.change(name, { target: { value: "Bass DI" } });
		expect(renameTo).toHaveBeenCalledWith("s1", "Bass", "Bass DI");
		// The old Rename item and its browser prompt are gone.
		expect(screen.queryByRole("button", { name: "Rename" })).toBeNull();
	});

	test("a name that was not saved (left empty) goes back to the stem's name", async () => {
		const user = userEvent.setup();
		const { renameTo } = setup(true);
		renameTo.mockResolvedValue(false);
		await user.click(screen.getByRole("button", { name: "Bass: options" }));
		const name = screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement;
		await fireEvent.change(name, { target: { value: "  " } });
		await vi.waitFor(() => expect(name.value).toBe("Bass"));
	});

	test("Notes… opens a panel of its own with room to write; Save writes them and closes it", async () => {
		const user = userEvent.setup();
		const { saveNotes } = setup(true);
		await user.click(screen.getByRole("button", { name: "Bass: options" }));
		await user.click(screen.getByRole("button", { name: "Notes…" }));
		// The menu closes for it: the panel stands on its own, so focus leaving the menu cannot take it down.
		expect(screen.getByRole("dialog", { name: "Notes for Bass" })).toBeVisible();
		const notes = screen.getByRole("textbox", { name: "Notes for Bass" }) as HTMLTextAreaElement;
		expect(notes.value).toBe("SansAmp, flatwounds.");
		await user.clear(notes);
		await user.type(notes, "Re-amped on the second pass.");
		await user.click(screen.getByRole("button", { name: "Save notes" }));
		expect(saveNotes).toHaveBeenCalledWith("s1", "Re-amped on the second pass.");
	});

	test("a listener reads the instrument and the player as text, and gets no notes", async () => {
		const user = userEvent.setup();
		setup(false, true, false, { notes: "" });
		await user.click(screen.getByRole("button", { name: "Bass: options" }));
		expect(screen.getByText("Bass guitar · Kevin")).toBeInTheDocument();
		expect(screen.queryByRole("textbox")).toBeNull();
		expect(screen.queryByRole("button", { name: /^Notes/ })).toBeNull();
	});

	test("a member who may not edit reads the notes, with nothing to save", async () => {
		const user = userEvent.setup();
		setup(false, true, true);
		await user.click(screen.getByRole("button", { name: "Bass: options" }));
		await user.click(screen.getByRole("button", { name: "Notes" }));
		expect(screen.getByText("SansAmp, flatwounds.")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Save notes" })).toBeNull();
	});

	test("a member's menu: the file line, downloads, MIDI, the tint, a new version and Remove", async () => {
		const user = userEvent.setup();
		const { tint } = setup(true);
		await user.click(screen.getByRole("button", { name: "Bass: options" }));
		expect(screen.getByText(/bass\.wav · 2 KB · 48 kHz/)).toBeTruthy();
		await fireEvent.click(screen.getByRole("button", { name: "Download Stem" }));
		expect(saveAs).toHaveBeenCalledWith("https://blob/bass.wav", "bass.wav");
		expect(screen.getByRole("button", { name: "Download MIDI" })).toBeTruthy();
		expect(screen.getByText("Replace MIDI")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Remove MIDI" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Tint Sea" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		await fireEvent.click(screen.getByRole("button", { name: "No tint" }));
		expect(tint).toHaveBeenCalledWith("s1", null);
		expect(screen.getByText("Upload new version")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Remove" })).toBeTruthy();
	});

	test("Any color: a member picks any color; the row previews it while dragging and the committed one saves in lower case", async () => {
		const user = userEvent.setup();
		const { actions, tint } = setup(true);
		const preview = vi.spyOn(actions, "preview").mockImplementation(() => {});
		await user.click(screen.getByRole("button", { name: "Bass: options" }));
		const any = screen.getByLabelText("Any color") as HTMLInputElement;
		expect(any.type).toBe("color");
		await fireEvent.input(any, { target: { value: "#C0FFEE" } });
		expect(preview).toHaveBeenCalledWith("s1", "#c0ffee", "sea");
		expect(tint).not.toHaveBeenCalled();
		await fireEvent.change(any, { target: { value: "#C0FFEE" } });
		expect(tint).toHaveBeenCalledWith("s1", "#c0ffee");
	});

	test("Any color wears the stem's custom color, with no preset pressed; a preset stem shows it unchosen", async () => {
		const user = userEvent.setup();
		const custom = render(StemMenu, {
			props: {
				stem: { id: "s2", label: "Keys", tint: "#c0ffee" } as never,
				row,
				actions: new StemActions({
					song: () => ({ id: "song1", version: "1.0.0" }),
					onsaved: vi.fn(),
				}),
				canEdit: true,
			},
		});
		await user.click(screen.getByRole("button", { name: "Keys: options" }));
		const any = screen.getByLabelText("Any color") as HTMLInputElement;
		expect(any.value).toBe("#c0ffee");
		const swatch = any.closest("label") as HTMLElement;
		expect(swatch.dataset.chosen).toBe("true");
		expect(swatch.style.background).toMatch(/#c0ffee|rgb\(192, 255, 238\)/);
		expect(screen.getByRole("button", { name: "No tint" })).toHaveAttribute(
			"aria-pressed",
			"false",
		);
		for (const b of screen.getAllByRole("button", { name: /^Tint / }))
			expect(b).toHaveAttribute("aria-pressed", "false");
		custom.unmount();

		setup(true);
		await user.click(screen.getByRole("button", { name: "Bass: options" }));
		const unchosen = (screen.getByLabelText("Any color") as HTMLInputElement).closest(
			"label",
		) as HTMLElement;
		expect(unchosen.dataset.chosen).toBe("false");
		expect(unchosen.style.background).toMatch(/conic-gradient/);
	});

	test("a visitor gets no Any color", async () => {
		const user = userEvent.setup();
		setup(false, true, false);
		await user.click(screen.getByRole("button", { name: "Bass: options" }));
		expect(screen.queryByLabelText("Any color")).toBeNull();
	});

	test("a replace in flight and a MIDI error show on the menu", async () => {
		const user = userEvent.setup();
		const { actions } = setup(true);
		actions.replacing.s1 = { percent: 42.4, stage: "uploading" };
		actions.midiJobs.s1 = { percent: 0, error: "bass.wav is not a MIDI file (.mid or .midi)." };
		await user.click(screen.getByRole("button", { name: "Bass: options" }));
		expect(screen.getByText("Uploading 42%")).toBeTruthy();
		expect(screen.getByText("bass.wav is not a MIDI file (.mid or .midi).")).toBeTruthy();
	});

	test("a listener's menu has the downloads only", async () => {
		const user = userEvent.setup();
		setup(false);
		await user.click(screen.getByRole("button", { name: "Bass: options" }));
		expect(screen.getByRole("button", { name: "Download Stem" })).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Rename" })).toBeNull();
		expect(screen.queryByText("Upload new version")).toBeNull();
		expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
	});

	test("no row, no menu", () => {
		const { container } = setup(true, false);
		expect(container.querySelector("button")).toBeNull();
	});
});
