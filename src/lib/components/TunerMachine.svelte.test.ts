import { installFakePopover } from "../../../tests/helpers/fakePopover";
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { tick } from "svelte";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { frequencyOfMidi } from "#lib/audio/pitch.js";
import type { StartMachine } from "#lib/machines/defineMachine.js";
import type { TunerLive } from "#lib/machines/tuner/input.js";
import type { Flags, HostEvent, Snapshot } from "#lib/machines/tuner/machine.js";
import { offSnapshot } from "#lib/machines/tuner/snapshot.js";

/**
 * TunerMachine with a stub in place of the tuner machine: the component is
 * markup and a few values read off the snapshot, so the tests hand it
 * snapshots and read what it draws and what it sends. No Effect, no
 * Effect UI and no microphone.
 */
type Start = StartMachine<Snapshot, HostEvent, Flags, TunerLive>;
const stub = vi.hoisted(() => ({
	started: [] as Parameters<Start>[0][],
	sent: [] as unknown[],
	disposed: 0,
	show: (_snapshot: Snapshot) => {},
}));
vi.mock("#lib/machines/tuner/machine.js", () => {
	const startTuner: Start = (options) => {
		stub.started.push(options);
		return {
			send: (event) => stub.sent.push(event),
			subscribe: (listener) => {
				stub.show = listener;
				return () => {};
			},
			dispose: () => {
				stub.disposed++;
			},
		};
	};
	return { startTuner };
});

const { default: TunerMachine } = await import("./TunerMachine.svelte");
const off = offSnapshot({ tuningId: "standard", a4: 440 });
const listening: Snapshot = { ...off, running: true };
const started = () => vi.waitFor(() => expect(stub.started).toHaveLength(1));
const power = () => screen.getByRole("button", { name: /On \/ Off|Starting/ });
async function show(snapshot: Snapshot) {
	stub.show(snapshot);
	await tick();
}

beforeAll(() => {
	installFakePopover();
	// jsdom has no scrollIntoView (the tuning list's highlight).
	if (!("scrollIntoView" in Element.prototype)) {
		Object.defineProperty(Element.prototype, "scrollIntoView", { value() {}, configurable: true });
	}
});
beforeEach(() => {
	stub.started = [];
	stub.sent = [];
	stub.disposed = 0;
	localStorage.clear();
});

describe("TunerMachine", () => {
	test("draws the tuner off with the saved tuning before any machine exists, then starts one with its props", async () => {
		localStorage.setItem("stemshovel.tuner", JSON.stringify({ tuningId: "drop-d", a4: 442 }));
		render(TunerMachine, { props: { startOnHover: true } });
		expect(power()).toHaveAttribute("aria-pressed", "false");
		expect(screen.getByRole("combobox", { name: "Tuning" })).toBeDisabled();
		expect(screen.getByRole("combobox", { name: "Tuning" })).toHaveTextContent("Guitar - Drop D");
		// Drop D's low D, at the saved A4.
		expect(screen.getByTitle(`${frequencyOfMidi(38, 442).toFixed(2)} Hz`)).toBeInTheDocument();
		await started();
		expect(stub.started[0].flags).toEqual({
			autostart: false,
			startOnHover: true,
			tuningId: "drop-d",
			a4: 442,
		});
		expect(stub.started[0].container.id).not.toBe("-machine");
	});

	test("a press before the machine has loaded shows the tuner starting at once", async () => {
		render(TunerMachine, { props: { loadOn: "first-event" } });
		await userEvent.click(power());
		// Nothing has started yet: the import is still on its way when the click returns.
		expect(power()).toBeDisabled();
		expect(power()).toHaveAttribute("aria-pressed", "false");
		await started();
		expect(stub.sent).toEqual([{ _tag: "PressedPower" }]);
		// From here the machine's own snapshot is what is drawn.
		await show(listening);
		expect(power()).toBeEnabled();
		expect(power()).toHaveAttribute("aria-pressed", "true");
	});

	test("prefetch() fetches the machine without starting the tuner", async () => {
		const { component } = render(TunerMachine, { props: { loadOn: "first-event" } });
		expect(stub.started).toHaveLength(0);
		component.prefetch();
		await started();
		expect(stub.sent).toEqual([]);
		expect(power()).toHaveAttribute("aria-pressed", "false");
	});

	test("hands the machine its source, read at each start", async () => {
		const tap = { ctx: {} as AudioContext, node: {} as AudioNode };
		const source = vi.fn(() => tap);
		render(TunerMachine, { props: { source } });
		await started();
		expect(stub.started[0].live?.source()).toBe(tap);
		expect(source).toHaveBeenCalledOnce();
	});

	test("draws a reading: the note, the detail line, the lit string and the level", async () => {
		render(TunerMachine);
		await started();
		await show({ ...listening, level: 0.4, frequency: 110, needle: 0.4 });
		expect(screen.getByText("110.0 Hz · +0 cents · in tune")).toBeInTheDocument();
		expect(screen.getByTitle("110.00 Hz")).toHaveClass("border-green-400");
		expect(screen.getByRole("meter", { name: "Input level" })).toHaveAttribute(
			"aria-valuenow",
			"40",
		);
		expect(power()).toHaveAttribute("aria-pressed", "true");
		expect(screen.getByRole("combobox", { name: "Tuning" })).toBeEnabled();
		await show({ ...listening, level: 0.4, frequency: 112, needle: 31.2 });
		expect(screen.getByText("112.0 Hz · +31 cents · sharp")).toBeInTheDocument();
		expect(screen.getByTitle("110.00 Hz")).toHaveClass("border-accent");
	});

	test("one polite region, empty from the first drawing, says what the machine says is spoken; the note itself is not live", async () => {
		render(TunerMachine);
		const regions = document.querySelectorAll("[aria-live]");
		expect(regions).toHaveLength(1);
		const [region] = regions;
		expect(region).toHaveAttribute("aria-live", "polite");
		expect(region).toHaveAttribute("aria-atomic", "true");
		expect(region).toHaveClass("sr-only");
		expect(region.textContent?.trim()).toBe("");
		await started();
		// A reading on the screen that the machine has not yet said is spoken: nothing.
		await show({ ...listening, frequency: 110, needle: 0 });
		expect(region.textContent?.trim()).toBe("");
		await show({
			...listening,
			frequency: 110,
			needle: 0,
			spoken: { midi: 45, intonation: "in tune" },
		});
		expect(region).toHaveTextContent("A2, in tune");
		await show({
			...listening,
			frequency: 112,
			needle: 31,
			spoken: { midi: 45, intonation: "sharp" },
		});
		expect(region).toHaveTextContent("A2, sharp");
		expect(document.querySelectorAll("[aria-live]")).toHaveLength(1);
		await show(off);
		expect(region.textContent?.trim()).toBe("");
	});

	test("while off, the strings' letters are dimmed only as far as WCAG AA allows", async () => {
		// 85% of the letters' own 60% white measured 4.6:1 on the chip; 10% was 1.09:1.
		render(TunerMachine);
		const letters = () =>
			screen.getAllByRole("listitem").map((item) => item.querySelector('[aria-hidden="true"]'));
		for (const letter of letters()) expect(letter).toHaveClass("opacity-85");
		await started();
		await show(listening);
		for (const letter of letters()) expect(letter).toHaveClass("opacity-100");
	});

	test("each string is read with its octave and a sharp as a word, and the lit one is current", async () => {
		render(TunerMachine);
		// The letter shown is hidden from assistive technology; the name read is off screen.
		const strings = () =>
			within(screen.getByRole("list", { name: "Strings" }))
				.getAllByRole("listitem")
				.map((item) => [
					item.querySelector('[aria-hidden="true"]')?.textContent,
					item.querySelector(".sr-only")?.textContent,
				]);
		expect(strings()).toEqual([
			["E", "E2"],
			["A", "A2"],
			["D", "D3"],
			["G", "G3"],
			["B", "B3"],
			["E", "E4"],
		]);
		await started();
		await show({ ...listening, tuningId: "half-down", frequency: frequencyOfMidi(39), needle: 0 });
		expect(strings()).toEqual([
			["D♯", "D sharp 2"],
			["G♯", "G sharp 2"],
			["C♯", "C sharp 3"],
			["F♯", "F sharp 3"],
			["A♯", "A sharp 3"],
			["D♯", "D sharp 4"],
		]);
		const current = screen
			.getAllByRole("listitem")
			.filter((item) => item.getAttribute("aria-current") === "true");
		expect(current.map((item) => item.querySelector(".sr-only")?.textContent)).toEqual([
			"D sharp 2",
		]);
		await show({
			...listening,
			tuningId: "half-down",
			frequency: frequencyOfMidi(39),
			needle: 0,
			spoken: { midi: 39, intonation: "in tune" },
		});
		expect(document.querySelector("[aria-live]")).toHaveTextContent("D sharp 2, in tune");
		await show(listening);
		expect(document.querySelector('[aria-current="true"]')).toBeNull();
	});

	test("each control has a name that says what it is: the tuner a group, the picker its tuning, the settings button its menu", async () => {
		render(TunerMachine);
		const tuner = screen.getByRole("group", { name: "Tuner" });
		// The ARIA combobox carries the chosen tuning as its content (Chrome exposes it as the value).
		const picker = within(tuner).getByRole("combobox", { name: "Tuning" });
		expect(picker).toHaveTextContent("Guitar - Standard");
		// Icon only, so its label is its name.
		expect(within(tuner).getByRole("button", { name: "Tuner settings" })).toBeInTheDocument();
		expect(
			within(tuner).getByRole("spinbutton", { name: "A4 (Hz)", hidden: true }),
		).toBeInTheDocument();
		expect(within(tuner).getByRole("button", { name: "On / Off" })).toBeInTheDocument();
	});

	test("the failure line is drawn on the tuner's screen, over the room of the note, so the page does not move", async () => {
		render(TunerMachine);
		await started();
		const messages = document.querySelector("[data-tuner-messages]");
		// A layer laid over the note and the detail line, which keep their room in every state.
		expect(messages).toHaveClass("absolute", "inset-0");
		expect(messages?.parentElement?.querySelector(".text-56px")).not.toBeNull();
		await show({ ...off, error: "No microphone was found." });
		const alert = screen.getByRole("alert");
		expect(messages).toContainElement(alert);
		// The screen ignores the pointer; the sentence takes it back, so it can be selected.
		expect(alert).toHaveClass("pointer-events-auto", "line-clamp-5");
		expect(alert.closest('[aria-hidden="true"]')).toBeNull();
	});

	test("a start that waits says so on the screen, in a status region that is there from the first drawing", async () => {
		render(TunerMachine);
		const messages = document.querySelector("[data-tuner-messages]");
		const status = screen.getByRole("status");
		expect(messages).toContainElement(status);
		expect(status.textContent?.trim()).toBe("");
		await started();
		await show({ ...off, starting: true });
		expect(status.textContent?.trim()).toBe("");
		await show({ ...off, starting: true, waiting: true });
		expect(status).toHaveTextContent(
			"Waiting for the microphone. If your browser is asking for permission, allow it.",
		);
		await show(listening);
		expect(status.textContent?.trim()).toBe("");
	});

	test("draws starting and a failed start", async () => {
		render(TunerMachine);
		await started();
		await show({ ...off, starting: true });
		expect(power()).toHaveTextContent("Starting…");
		expect(power()).toBeDisabled();
		expect(power()).toHaveAttribute("aria-busy", "true");
		await show({
			...off,
			error: "Microphone access was refused. Allow it in the browser to tune.",
		});
		expect(screen.getByRole("alert")).toHaveTextContent("Microphone access was refused.");
		expect(power()).toBeEnabled();
	});

	test("sends what the person does and decides nothing itself", async () => {
		const user = userEvent.setup();
		render(TunerMachine);
		await started();
		await fireEvent.click(power());
		expect(stub.sent).toEqual([{ _tag: "PressedPower" }]);
		expect(power()).toHaveAttribute("aria-pressed", "false");

		await show(listening);
		await user.click(screen.getByRole("combobox", { name: "Tuning" }));
		await user.click(screen.getByRole("option", { name: "Bass - Standard" }));
		expect(stub.sent.at(-1)).toEqual({ _tag: "ChoseTuning", tuningId: "bass" });

		const a4 = screen.getByRole("spinbutton", { hidden: true });
		await fireEvent.input(a4, { target: { value: "442" } });
		expect(stub.sent.at(-1)).toEqual({ _tag: "TypedA4", a4: 442 });
		await fireEvent.input(a4, { target: { value: "" } });
		expect(stub.sent.at(-1)).toEqual({ _tag: "TypedA4", a4: null });
		await fireEvent.change(a4);
		expect(stub.sent.at(-1)).toEqual({ _tag: "CommittedA4" });
	});

	test("the pointer entering the page is sent only where the tuner starts on hover", async () => {
		const { unmount } = render(TunerMachine);
		await started();
		await fireEvent.mouseEnter(document.body);
		expect(stub.sent).toEqual([]);
		unmount();
		stub.started = [];
		render(TunerMachine, { props: { startOnHover: true } });
		await started();
		await fireEvent.mouseEnter(document.body);
		expect(stub.sent).toEqual([{ _tag: "EnteredPage" }]);
	});

	test("start() and stop() reach the machine; stop(true) is a manual off", async () => {
		const { component } = render(TunerMachine);
		component.start();
		await started();
		component.stop();
		component.stop(true);
		expect(stub.sent).toEqual([
			{ _tag: "RequestedStart" },
			{ _tag: "RequestedStop", isManual: false },
			{ _tag: "RequestedStop", isManual: true },
		]);
	});

	test("tells the page when the microphone opens and closes, and that it closed when the tuner goes", async () => {
		const onrunning = vi.fn();
		const { unmount } = render(TunerMachine, { props: { onrunning } });
		await started();
		await show({ ...off, starting: true });
		expect(onrunning).not.toHaveBeenCalled();
		await show(listening);
		await show({ ...listening, level: 0.2 });
		expect(onrunning.mock.calls).toEqual([[true]]);
		await show(off);
		expect(onrunning.mock.calls).toEqual([[true], [false]]);
		await show(listening);
		unmount();
		expect(stub.disposed).toBe(1);
		expect(onrunning.mock.calls).toEqual([[true], [false], [true], [false]]);
	});

	test('with loadOn "first-event", loads nothing until the first press, and a host\'s stop() alone does not load it', async () => {
		const { component } = render(TunerMachine, { props: { loadOn: "first-event" } });
		component.stop();
		await new Promise((resolve) => setTimeout(resolve, 400));
		expect(stub.started).toHaveLength(0);
		await fireEvent.click(power());
		await started();
		expect(stub.sent).toEqual([
			{ _tag: "RequestedStop", isManual: false },
			{ _tag: "PressedPower" },
		]);
	});
});
