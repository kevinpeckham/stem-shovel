import { expect, hooked, open, test, until } from "./fixtures";

/**
 * The Practice Amp (docs/practice-amp.md) with the fake microphone: the
 * switch opens the input and the meters move; the chain renders a test
 * tone offline through each head without blowing up or going silent;
 * off closes the input.
 */
test("the amp turns on, hears the input, renders through every head, and turns off", async ({
	page,
	errors,
}) => {
	await open(page, "/practice-amp", "__amp");
	const device = page.getByRole("group", { name: "Head" });
	await expect(device).toBeVisible();
	await page.getByRole("button", { name: "Turn the amp on" }).click();
	await until(page, ([w]) => w.__amp.on === true);
	// The fake device plays a tone: the input meter reads it within a moment.
	await until(page, ([w]) => w.__amp.inputLevel > 0.01);
	await expect(page.getByText(/^Latency/)).toBeVisible();
	for (const model of ["clean", "tweed", "fridge", "solid"] as const) {
		await hooked(page, ([w, m]) => w.__amp.setModel(m), model);
		const r = await hooked(page, ([w]) => w.__amp.render(0.5));
		expect(r.rms, model).toBeGreaterThan(0.01);
		expect(r.peak, model).toBeLessThanOrEqual(1);
	}
	// A pedal on changes the sound; the same tone renders louder through the fuzz's make-up or not, but still sounds.
	await hooked(page, ([w]) => w.__amp.setPedal("fuzz", { drive: 0.8 }));
	const fuzzed = await hooked(page, ([w]) => w.__amp.render(0.5));
	expect(fuzzed.rms).toBeGreaterThan(0.01);
	await hooked(page, ([w]) => w.__amp.resetRig());
	await page.getByRole("button", { name: "Turn the amp off" }).click();
	await until(page, ([w]) => w.__amp.on === false);
	expect(errors).toEqual([]);
});

/**
 * Voiced for the instrument (docs/practice-amp.md, "Voiced for the
 * instrument"): a low E through the fuzz distorts less on a bass head,
 * where the band under 100 Hz goes round the clipper clean, than on a
 * guitar head, where it all hits the clipper; the reverb pedal adds to
 * the render rather than replacing it.
 */
test("the fuzz keeps a bass's lows clean, and the reverb pedal sounds", async ({
	page,
	errors,
}) => {
	await open(page, "/practice-amp", "__amp");
	const fuzzed = async (model: "clean" | "fridge") => {
		await hooked(page, ([w, m]) => w.__amp.setModel(m), model);
		await hooked(page, ([w]) => w.__amp.setPedal("fuzz", { drive: 0.8, tone: 0.5, mids: 0.5 }));
		return hooked(page, ([w]) => w.__amp.render(0.5, 41.2, { wave: "sine", level: 0.5 }));
	};
	const guitar = await fuzzed("clean");
	const bass = await fuzzed("fridge");
	expect(guitar.rms).toBeGreaterThan(0.01);
	expect(bass.rms).toBeGreaterThan(0.01);
	expect(bass.harmonics).toBeLessThan(guitar.harmonics);
	await hooked(page, ([w]) => w.__amp.resetRig());
	const dry = await hooked(page, ([w]) => w.__amp.render(0.5));
	await hooked(page, ([w]) => w.__amp.setPedal("reverb", { level: 0.8, size: 0.6 }));
	const wet = await hooked(page, ([w]) => w.__amp.render(0.5));
	expect(wet.rms).toBeGreaterThan(dry.rms * 0.9);
	expect(wet.peak).toBeLessThanOrEqual(1);
	await hooked(page, ([w]) => w.__amp.resetRig());
	expect(errors).toEqual([]);
});

/**
 * The presets (docs/practice-amp.md, "Presets"): the bot, an editor in its
 * account, saves the rig to slot 1 from the manage menu, the slot lights
 * and names it, and the preset is deleted again from the library.
 */
test("saves a preset to a slot and deletes it from the library", async ({ page, errors }) => {
	await open(page, "/practice-amp", "__amp");
	const name = `e2e amp ${Date.now()}`;
	await page.getByRole("button", { name: "Manage presets" }).click();
	await page.getByRole("textbox", { name: "Preset name" }).fill(name);
	await page
		.getByRole("group", { name: "Save to slot" })
		.getByRole("button", { name: "1" })
		.click();
	await page.getByRole("button", { name: "Save", exact: true }).click();
	await expect(page.getByRole("button", { name: `Preset 1: ${name}` })).toBeVisible();
	await expect(page.getByRole("button", { name: `Preset 1: ${name}` })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	// A knob moved off the preset: the slot no longer lights; loading it lights it again.
	await hooked(page, ([w]) => w.__amp.setHead({ gain: 0.9 }));
	await expect(page.getByRole("button", { name: `Preset 1: ${name}` })).toHaveAttribute(
		"aria-pressed",
		"false",
	);
	await page.getByRole("button", { name: `Preset 1: ${name}` }).click();
	await expect(page.getByRole("button", { name: `Preset 1: ${name}` })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	page.once("dialog", (d) => d.accept());
	await page.getByRole("button", { name: "Manage presets" }).click();
	await page.getByRole("button", { name: `Delete ${name}` }).click();
	await expect(page.getByRole("button", { name: `Preset 1: ${name}` })).toHaveCount(0);
	expect(errors).toEqual([]);
});

/** A captured cabinet (docs/practice-amp.md, "Captured cabinets"): chosen on the head, it loads into the chain and the tone still renders. */
test("a captured cabinet loads and renders", async ({ page, errors }) => {
	await open(page, "/practice-amp", "__amp");
	await hooked(page, ([w]) => w.__amp.setHead({ cabinet: "greenback-57" }));
	// The live chain exists once the amp is on; the offline render loads the capture for itself.
	await page.getByRole("button", { name: "Turn the amp on" }).click();
	await until(page, ([w]) => w.__amp.cabinetLoaded() === "greenback-57");
	const r = await hooked(page, ([w]) => w.__amp.render(0.5));
	expect(r.rms).toBeGreaterThan(0.01);
	await hooked(page, ([w]) => w.__amp.setHead({ cabinet: "model" }));
	await until(page, ([w]) => w.__amp.cabinetLoaded() === "open-2x12");
	await page.getByRole("button", { name: "Turn the amp off" }).click();
	expect(errors).toEqual([]);
});

/**
 * The demo input (docs/practice-amp.md, "Demo through the chord player"):
 * with the chord player as the source, a note on its engine comes out of
 * the amp, dry in and amplified out, with no jack opened.
 */
test("the chord player plays through the amp as its demo input", async ({ page, errors }) => {
	await open(page, "/practice-amp", "__amp");
	await hooked(page, ([w]) => w.__amp.setSource("chords"));
	await page.getByRole("button", { name: "Turn the amp on" }).click();
	await until(page, ([w]) => w.__amp.on === true);
	await expect(page.getByRole("dialog", { name: "Chord player" })).toBeVisible();
	await hooked(page, ([w]) => w.__chordPiano.noteOn(52, 0.9));
	await until(page, ([w]) => w.__amp.outputLevel > 0.005);
	await hooked(page, ([w]) => w.__chordPiano.noteOff(52));
	await hooked(page, ([w]) => w.__amp.setSource("line"));
	await page.getByRole("button", { name: "Turn the amp off" }).click();
	expect(errors).toEqual([]);
});

/** The amp comes on at the first touch of anything on it; Mute keeps the input open with the output off. */
test("turns on at the first touch, and Mute keeps the input while the output is off", async ({
	page,
	errors,
}) => {
	await open(page, "/practice-amp", "__amp");
	await page.getByRole("button", { name: "Bass", exact: true }).click();
	await until(page, ([w]) => w.__amp.on === true);
	await page.getByRole("button", { name: "Mute the amp" }).click();
	await until(page, ([w]) => w.__amp.muted === true && w.__amp.on === true);
	await until(page, ([w]) => w.__amp.inputLevel > 0.01);
	await page.getByRole("button", { name: "Unmute the amp" }).click();
	await until(page, ([w]) => w.__amp.muted === false);
	await page.getByRole("button", { name: "Turn the amp off" }).click();
	await until(page, ([w]) => w.__amp.on === false);
	expect(errors).toEqual([]);
});

/**
 * The song page's Practice amp (docs/practice-amp.md, "The band"): the
 * header's button opens the panel with the amp inside, and closes it
 * again. Step 10 of the page's breakup (2026-11-06) dropped the panel's
 * line from the page and nothing caught it before production.
 */
test("the song page's Practice amp button opens the amp panel and closes it", async ({
	page,
	errors,
}) => {
	await open(page, process.env.E2E_SONG ?? "/mmkk/projects/badverbs/eat-all-the-clocks");
	const button = page.getByRole("button", { name: "Practice amp" });
	await expect(button).toBeVisible();
	await button.click();
	const panel = page
		.getByRole("region", { name: "Practice amp" })
		.or(page.locator("text=/^Practice amp$/"));
	await expect(panel.first()).toBeVisible();
	await expect(page.getByRole("button", { name: "Turn the amp on" })).toBeVisible();
	await page.getByRole("button", { name: "Close the practice amp" }).click();
	await expect(page.getByRole("button", { name: "Turn the amp on" })).toBeHidden();
	expect(errors).toEqual([]);
});

/**
 * The tuner beside the amp on the song page (docs/practice-amp.md, "The
 * tuner"): the amp's Tuner button opens it in a panel of its own and it
 * starts on the microphone; the amp switched on moves it to the amp's
 * input and closes the microphone it opened; the amp switched off turns
 * the tuner off, and putting the amp's panel away puts the tuner's away.
 */
test("the song page's amp has a tuner, which follows the amp on and off", async ({
	page,
	errors,
}) => {
	// Every microphone track the page opens, by state: the tuner's own must end when it moves to the amp.
	await page.addInitScript(() => {
		const opened: MediaStreamTrack[] = [];
		Object.assign(window, { __opened: opened });
		const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
		navigator.mediaDevices.getUserMedia = async (constraints) => {
			const stream = await ask(constraints);
			opened.push(...stream.getTracks());
			return stream;
		};
	});
	const states = () =>
		page.evaluate(() =>
			(window as unknown as { __opened: MediaStreamTrack[] }).__opened.map((t) => t.readyState),
		);
	await open(page, process.env.E2E_SONG ?? "/mmkk/projects/badverbs/eat-all-the-clocks");
	await page.getByRole("button", { name: "Practice amp" }).click();
	await page
		.getByRole("toolbar", { name: "Practice amp companions" })
		.getByRole("button", { name: "Tuner" })
		.click();
	const tuner = page.getByRole("group", { name: "Tuner" });
	const power = tuner.locator("button[aria-pressed]").filter({ hasText: /On \/ Off|Starting/ });
	await expect(power).toHaveAttribute("aria-pressed", "true");
	expect(await states()).toEqual(["live"]);
	// Beside an amp the Input menu's first choice is Automatic.
	await expect(tuner.getByRole("combobox", { name: "Input", includeHidden: true })).toHaveValue("");
	await expect(tuner.locator("select option").first()).toHaveText("Automatic");

	await page.getByRole("button", { name: "Turn the amp on" }).click();
	// The tuner's microphone ends and the amp's own input is the one left open; the tuner stays on.
	await expect.poll(states).toEqual(["ended", "live"]);
	await expect(power).toHaveAttribute("aria-pressed", "true");

	await page.getByRole("button", { name: "Turn the amp off" }).click();
	await expect(power).toHaveAttribute("aria-pressed", "false");
	await expect.poll(states).toEqual(["ended", "ended"]);
	await expect(tuner.getByRole("alert")).toHaveCount(0);

	await page.getByRole("button", { name: "Close the practice amp" }).click();
	await expect(tuner).toHaveCount(0);
	expect(errors).toEqual([]);
});
