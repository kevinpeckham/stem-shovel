import { expect, hooked, open, test, until } from "./fixtures";

/**
 * The instruments' transports through their pages (docs/drum-machine.md,
 * docs/piano.md, the metronome): each starts and stops from its own button
 * and says so through its engine.
 */
test("the drum machine plays and stops", async ({ page, errors }) => {
	await open(page, "/drum-machine", "__drums");
	await page.getByRole("button", { name: "Play", exact: true }).first().click();
	await until(page, ([w]) => w.__drums.running === true);
	await page.getByRole("button", { name: "Stop", exact: true }).first().click();
	await until(page, ([w]) => w.__drums.running === false);
	expect(errors).toEqual([]);
});

test("the metronome starts and stops", async ({ page, errors }) => {
	// The metronome page has no dev hook: the button's own state says what the engine does.
	await open(page, "/metronome");
	await page.getByRole("button", { name: "Start", exact: true }).first().click();
	await expect(page.getByRole("button", { name: "Stop", exact: true }).first()).toBeVisible();
	await page.getByRole("button", { name: "Stop", exact: true }).first().click();
	await expect(page.getByRole("button", { name: "Start", exact: true }).first()).toBeVisible();
	expect(errors).toEqual([]);
});

test("the piano sounds a note and lets it go", async ({ page, errors }) => {
	await open(page, "/piano", "__piano");
	await page.mouse.click(700, 300);
	await hooked(page, ([w]) => w.__piano.noteOn(60, 0.8));
	await until(page, ([w]) => w.__piano.sounding.includes(60));
	await hooked(page, ([w]) => w.__piano.noteOff(60));
	await until(page, ([w]) => !w.__piano.sounding.includes(60));
	expect(errors).toEqual([]);
});

test("the piano's chord finder lights a chord's keys, plays it, and says why a name is no chord", async ({
	page,
	errors,
}) => {
	// docs/piano.md, "Chord finder": a name typed on the screen, read by barmark.
	await open(page, "/piano", "__piano");
	const finder = page.getByLabel("Find a chord");
	const lit = () =>
		page
			.locator("[data-guide]")
			.evaluateAll((keys) => keys.map((k) => Number((k as HTMLElement).dataset.note)));
	// Silent, the widget already has its shape: the name's room is held empty, the play button is there but
	// disabled, and "silent" is for a screen reader only.
	const readout = page.locator("[data-chord-readout]");
	const name = readout.locator("[data-chord-name]");
	const play = readout.getByRole("button", { name: /^Play/ });
	await expect(play).toBeDisabled();
	await expect(readout.getByText("silent")).toHaveClass(/sr-only/);
	const silent = { name: await name.boundingBox(), finder: await finder.boundingBox() };
	expect(silent.name?.height).toBeGreaterThan(20);
	// The test window is wide enough for four octaves: the home C is C3 (48).
	await finder.fill("cm7");
	expect(await lit()).toEqual([48, 51, 55, 58]);
	await expect(readout).toContainText("Cm7");
	// A chord found moves nothing: the name fills the room that was held, and the field and button stay put.
	await expect(play).toBeEnabled();
	await expect(readout.getByText("play the lit keys")).toHaveClass(/sr-only/);
	expect(await name.boundingBox()).toEqual(silent.name);
	expect(await finder.boundingBox()).toEqual(silent.finder);
	await expect(page.getByRole("img", { name: "On the staff: C E♭ G B♭" })).toBeVisible();
	// Typed letters are letters: nothing sounds until it is asked to.
	expect(await hooked(page, ([w]) => w.__piano.sounding.length)).toBe(0);
	await finder.press("Enter");
	await until(page, ([w]) => w.__piano.sounding.length === 4);
	await until(page, ([w]) => w.__piano.sounding.length === 0, { ms: 5_000 });
	await finder.fill("CM7");
	expect(await lit()).toEqual([]);
	await expect(page.locator("[data-chord-readout]")).toContainText("write maj");
	await finder.press("Escape");
	await expect(finder).toHaveValue("");
	await hooked(page, ([w]) => w.__piano.setOn(false));
	expect(errors).toEqual([]);
});
