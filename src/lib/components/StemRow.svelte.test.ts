import { fakeEngine } from "../../../tests/helpers/fakeEngine";
import type { StemState } from "#lib/audio/types.js";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, test, vi } from "vite-plus/test";

// The detail peaks cache: a spy, so a test sees which rows ask for their file.
const waves = vi.hoisted(() => ({ of: vi.fn<(url: string) => null>(() => null) }));
vi.mock("#lib/audio/stemWaves.svelte.js", () => ({ stemWaves: waves }));

const { default: StemRow } = await import("./StemRow.svelte");

// The waveform is a canvas; jsdom has no 2D context, and the attachment bails on null.
beforeAll(() => {
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null);
});

function stem(overrides: Partial<StemState> = {}): StemState {
	return {
		id: "s1",
		label: "Drums",
		gain: 1,
		pan: 0,
		tint: null,
		muted: false,
		soloed: false,
		duration: 200,
		channels: 2,
		collapsed: false,
		decodedBytes: 0,
		peaks: [0.2, 0.8],
		decoded: true,
		...overrides,
	};
}

/** An engine with the row's controls as spies, plus the spies to assert on. */
function engineWithSpies(overrides: Record<string, unknown> = {}) {
	const spies = {
		toggleMute: vi.fn(),
		toggleSolo: vi.fn(),
		setGain: vi.fn(),
		setPan: vi.fn(),
		seek: vi.fn(),
	};
	return { spies, engine: fakeEngine({ duration: 400, ...spies, ...overrides } as never) };
}

const labelOf = (row: HTMLElement) => row.querySelector("[title]") as HTMLElement;

describe("StemRow", () => {
	test("a group named by the label, with the label, mute, solo, fader and waveform", () => {
		const { engine } = engineWithSpies();
		render(StemRow, { props: { stem: stem(), engine } });
		const row = screen.getByRole("group", { name: "Drums" });
		expect(row).toHaveAttribute("data-stem-row", "s1");
		expect(labelOf(row)).toHaveTextContent("Drums");
		expect(screen.getByRole("button", { name: "Mute Drums" })).toHaveAttribute(
			"aria-pressed",
			"false",
		);
		expect(screen.getByRole("button", { name: "Solo Drums" })).toHaveAttribute(
			"aria-pressed",
			"false",
		);
		expect(screen.getByRole("slider", { name: "Drums level" })).toHaveAttribute(
			"aria-valuenow",
			"1",
		);
		expect(screen.getByRole("slider", { name: "Drums pan" })).toHaveAttribute("aria-valuenow", "0");
		expect(screen.getByRole("slider", { name: "Drums position" })).toBeInTheDocument();
	});

	test("M and S toggle through the engine, and aria-pressed follows the stem", async () => {
		const user = userEvent.setup();
		const { engine, spies } = engineWithSpies();
		const { unmount } = render(StemRow, { props: { stem: stem(), engine } });
		await user.click(screen.getByRole("button", { name: "Mute Drums" }));
		expect(spies.toggleMute).toHaveBeenCalledWith("s1");
		await user.click(screen.getByRole("button", { name: "Solo Drums" }));
		expect(spies.toggleSolo).toHaveBeenCalledWith("s1");
		unmount();
		render(StemRow, { props: { stem: stem({ muted: true, soloed: true }), engine } });
		expect(screen.getByRole("button", { name: "Mute Drums" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		expect(screen.getByRole("button", { name: "Solo Drums" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
	});

	test("the fader sets the gain and the knob the pan, a step at a time from the keyboard", async () => {
		const { engine, spies } = engineWithSpies();
		render(StemRow, { props: { stem: stem(), engine } });
		const fader = screen.getByRole("slider", { name: "Drums level" });
		expect(fader).toHaveAttribute("aria-valuemax", "1.25");
		await fireEvent.keyDown(fader, { key: "ArrowLeft" });
		expect(spies.setGain).toHaveBeenCalledWith("s1", 0.99);
		const pan = screen.getByRole("slider", { name: "Drums pan" });
		await fireEvent.keyDown(pan, { key: "ArrowRight" });
		expect(spies.setPan).toHaveBeenCalledWith("s1", 0.05);
	});

	test("m and s on anything in the row toggle, except on the fader", async () => {
		const user = userEvent.setup();
		const { engine, spies } = engineWithSpies();
		render(StemRow, { props: { stem: stem(), engine } });
		screen.getByRole("slider", { name: "Drums position" }).focus();
		await user.keyboard("m");
		expect(spies.toggleMute).toHaveBeenCalledTimes(1);
		await user.keyboard("s");
		expect(spies.toggleSolo).toHaveBeenCalledTimes(1);
		// A key that is not M or S does nothing.
		await user.keyboard("x");
		// Typing in the fader (an input) is left to it.
		screen.getByRole("slider", { name: "Drums level" }).focus();
		await user.keyboard("ms");
		expect(spies.toggleMute).toHaveBeenCalledTimes(1);
		expect(spies.toggleSolo).toHaveBeenCalledTimes(1);
	});

	test("a click on the waveform seeks the engine to that fraction of the song", async () => {
		const { engine, spies } = engineWithSpies({ duration: 400 });
		render(StemRow, { props: { stem: stem(), engine } });
		const wave = screen.getByRole("slider", { name: "Drums position" });
		wave.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
		await fireEvent.click(wave, { clientX: 25 });
		expect(spies.seek).toHaveBeenCalledWith(100, { deselect: true });
	});

	test("a drag across the waveform selects the stretch, and its release sends the playhead to the stretch's start", async () => {
		const goToSelection = vi.fn();
		const setLoop = vi.fn();
		const { engine } = engineWithSpies({ duration: 400, setLoop, goToSelection });
		render(StemRow, { props: { stem: stem(), engine } });
		const wave = screen.getByRole("slider", { name: "Drums position" });
		wave.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
		wave.setPointerCapture = () => {};
		await fireEvent.pointerDown(wave, { pointerId: 1, button: 0, clientX: 25 });
		await fireEvent.pointerMove(wave, { pointerId: 1, clientX: 50 });
		expect(setLoop).toHaveBeenLastCalledWith({ start: 100, end: 200 });
		expect(goToSelection).not.toHaveBeenCalled();
		await fireEvent.pointerUp(wave, { pointerId: 1 });
		expect(goToSelection).toHaveBeenCalledTimes(1);
	});

	test("a click on the waveform lets go of the selection; the arrow keys move the playhead and keep it", async () => {
		const user = userEvent.setup();
		const { engine, spies } = engineWithSpies({
			duration: 400,
			position: 200,
			loop: { start: 40, end: 80 },
		});
		render(StemRow, { props: { stem: stem(), engine } });
		const wave = screen.getByRole("slider", { name: "Drums position" });
		wave.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
		await fireEvent.click(wave, { clientX: 50 });
		expect(spies.seek).toHaveBeenLastCalledWith(200, { deselect: true });
		wave.focus();
		await user.keyboard("{ArrowRight}");
		expect(spies.seek).toHaveBeenLastCalledWith(208, { deselect: false });
	});

	test("zoomed in, a click and a ⌘-click map through the seconds in view", async () => {
		const { engine, spies } = engineWithSpies({ duration: 400 });
		const oncontext = vi.fn();
		const s = stem();
		render(StemRow, { props: { stem: s, engine, oncontext, view: { start: 100, end: 200 } } });
		const wave = screen.getByRole("slider", { name: "Drums position" });
		wave.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
		await fireEvent.click(wave, { clientX: 25 });
		expect(spies.seek).toHaveBeenCalledWith(125, { deselect: true });
		await fireEvent.click(wave, { clientX: 50, clientY: 7, metaKey: true });
		expect(oncontext).toHaveBeenCalledWith(s, 150, 50, 7);
	});

	describe('a streamed stem\'s detail peaks (docs/stem-engine.md "Zoom")', () => {
		const waveUrl = "https://b/s1.play-x.wave";
		const view = { start: 100, end: 200 };
		const streamed = () => engineWithSpies({ duration: 400, mode: "streamed" }).engine;
		test("zoomed in, a streamed stem asks for its file", () => {
			waves.of.mockClear();
			render(StemRow, {
				props: { stem: stem({ waveUrl, decoded: false }), engine: streamed(), view },
			});
			expect(waves.of).toHaveBeenCalledWith(waveUrl);
		});
		test("at fit nothing is asked for, nor for a stem without the file", () => {
			waves.of.mockClear();
			render(StemRow, { props: { stem: stem({ waveUrl, decoded: false }), engine: streamed() } });
			render(StemRow, { props: { stem: stem({ decoded: false }), engine: streamed(), view } });
			expect(waves.of).not.toHaveBeenCalled();
		});
		test("a stem decoded in memory draws from its audio and asks for nothing", () => {
			waves.of.mockClear();
			const { engine } = engineWithSpies({ duration: 400, mode: "buffered" });
			render(StemRow, { props: { stem: stem({ waveUrl }), engine, view } });
			expect(waves.of).not.toHaveBeenCalled();
		});
	});

	test("zoomed in, a MIDI roll maps through the seconds in view too", async () => {
		const { engine, spies } = engineWithSpies({ duration: 400 });
		render(StemRow, {
			props: {
				stem: stem(),
				engine,
				roll: { notes: [], lowest: 60, highest: 72 } as never,
				view: { start: 100, end: 200 },
			},
		});
		const roll = screen.getByRole("slider", { name: "Drums MIDI notes" });
		roll.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
		await fireEvent.click(roll, { clientX: 50 });
		expect(spies.seek).toHaveBeenCalledWith(150, { deselect: true });
	});

	test("⌘-click on the waveform reports the stem and the position in seconds", async () => {
		const { engine } = engineWithSpies({ duration: 400 });
		const oncontext = vi.fn();
		const s = stem();
		render(StemRow, { props: { stem: s, engine, oncontext } });
		const wave = screen.getByRole("slider", { name: "Drums position" });
		wave.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
		await fireEvent.click(wave, { clientX: 50, clientY: 7, metaKey: true });
		expect(oncontext).toHaveBeenCalledWith(s, 200, 50, 7);
	});

	test("the row dims when muted, or when another stem is soloed; a soloed stem stays bright", () => {
		const bright = () => {
			expect(labelOf(screen.getByRole("group")).className).not.toContain("opacity-60");
			expect(document.querySelector("canvas")).toHaveClass("opacity-90");
		};
		const dim = () => {
			expect(labelOf(screen.getByRole("group"))).toHaveClass("opacity-60");
			expect(document.querySelector("canvas")).toHaveClass("opacity-20");
		};
		let r = render(StemRow, { props: { stem: stem(), engine: engineWithSpies().engine } });
		bright();
		r.unmount();
		r = render(StemRow, {
			props: { stem: stem({ muted: true }), engine: engineWithSpies().engine },
		});
		dim();
		r.unmount();
		r = render(StemRow, {
			props: { stem: stem(), engine: engineWithSpies({ anySolo: true }).engine },
		});
		dim();
		r.unmount();
		r = render(StemRow, {
			props: { stem: stem({ soloed: true }), engine: engineWithSpies({ anySolo: true }).engine },
		});
		bright();
		r.unmount();
		// Not decoded yet: the waveform is faint but the label is not.
		render(StemRow, {
			props: { stem: stem({ decoded: false }), engine: engineWithSpies().engine },
		});
		expect(labelOf(screen.getByRole("group")).className).not.toContain("opacity-60");
		expect(document.querySelector("canvas")).toHaveClass("opacity-20");
	});

	test("dragging fades the row", () => {
		render(StemRow, { props: { stem: stem(), engine: engineWithSpies().engine, dragging: true } });
		expect(screen.getByRole("group")).toHaveClass("opacity-50");
	});
});

describe("StemRow's note and badge", () => {
	test("a note shows after the name with its explanation for the pointer and the reader", () => {
		const { engine } = engineWithSpies();
		render(StemRow, {
			props: {
				stem: stem(),
				engine,
				note: { text: "44.1 kHz", title: "This stem is 44.1 kHz; the others are 48 kHz." },
			},
		});
		const mark = screen.getByText("44.1 kHz");
		expect(mark).toHaveAttribute("title", "This stem is 44.1 kHz; the others are 48 kHz.");
		expect(mark).toHaveAttribute("aria-label", "This stem is 44.1 kHz; the others are 48 kHz.");
		expect(labelOf(screen.getByRole("group", { name: "Drums" }))).toHaveTextContent("Drums");
	});

	// jsdom lays nothing out, so this holds the structure that keeps them apart: the badge is an item
	// of the name's own line, after the name, where a long name clips before it. Pinned to a spot in
	// the row instead (as it was, 96px from the left), any longer name ran under it.
	test("a badge is part of the name's line, after the name and any note, never pinned over it", () => {
		const { engine } = engineWithSpies();
		const badge = createRawSnippet(() => ({ render: () => "<button>MIDI</button>" }));
		render(StemRow, {
			props: {
				stem: stem({ label: "Bass Synth" }),
				engine,
				badge,
				note: { text: "44.1 kHz", title: "t" },
			},
		});
		const name = labelOf(screen.getByRole("group", { name: "Bass Synth" }));
		const line = name.parentElement as HTMLElement;
		const chip = screen.getByRole("button", { name: "MIDI" });
		expect(line).toContainElement(chip);
		const after = Node.DOCUMENT_POSITION_FOLLOWING;
		expect(name.compareDocumentPosition(chip) & after).toBe(after);
		expect(screen.getByText("44.1 kHz").compareDocumentPosition(chip) & after).toBe(after);
		for (let el = chip.parentElement; el && el !== line; el = el.parentElement) {
			expect(el).not.toHaveClass("absolute");
		}
	});
});
