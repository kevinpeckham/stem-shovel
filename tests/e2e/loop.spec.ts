import { expect, hooked, open, test, until } from "./fixtures";

/**
 * Loop playback (docs/stem-engine.md, "Loop"): clicking a section selects
 * it as the loop's stretch (the engine's `loop`), the Loop button loops
 * it, playback wraps at its end, Escape clears the selection, and with
 * nothing selected the whole song loops. A drag across a row selects a
 * stretch and its release puts the playhead at the stretch's start; a
 * click on a row lets go of it; and Play with Loop on plays the stretch
 * from its start, wherever the playhead was. A stretch selected while
 * the song is still loading keeps its playhead. Nothing is saved.
 */
const SONG = process.env.E2E_SONG ?? "/mmkk/projects/badverbs/eat-all-the-clocks";

test("a section loops, the selection clears, the whole song loops", async ({ page, errors }) => {
	await open(page, SONG);
	const stemsTab = page.getByRole("tab", { name: /^Stems/ });
	if (await stemsTab.count()) await stemsTab.click();
	await page.waitForFunction(() => !!(window as unknown as { __stems?: unknown }).__stems);
	const rows = page.locator("[data-stem-row]");
	test.skip((await rows.count()) === 0, `${SONG} has no stems on this server`);
	// Whatever the song's sections are called (they were Roman numerals once; the bot's song now has "Part I", "V1", …).
	const sections = page.getByRole("tablist", { name: "Jump to section" }).getByRole("tab");
	test.skip((await sections.count()) < 2, `${SONG} has fewer than two sections on this server`);
	await expect(page.getByRole("button", { name: "Play", exact: true })).toBeEnabled({
		timeout: 60_000,
	});
	// The second section: selected, highlighted on every row, the playhead at its start.
	await sections.nth(1).click();
	const loop = await hooked(page, ([w]) => w.__stems.loop);
	expect(loop).not.toBeNull();
	expect(loop.end).toBeGreaterThan(loop.start);
	expect(await hooked(page, ([w]) => w.__stems.position)).toBeCloseTo(loop.start, 3);
	await expect(page.locator("[data-stem-row] [data-range]").first()).toBeVisible();
	await expect(sections.nth(1)).toHaveAttribute("data-selected", "true");

	const loopButton = page.getByRole("button", { name: "Loop", exact: true });
	await loopButton.click();
	await expect(loopButton).toHaveAttribute("aria-pressed", "true");
	// Play from just before the end: the playhead wraps to the start rather than running on.
	await hooked(page, ([w, end]) => w.__stems.seek(end - 0.6), loop.end);
	await page.getByRole("button", { name: "Play", exact: true }).click();
	await until(
		page,
		([w, l]) =>
			w.__stems.position >= l.start && w.__stems.position < l.start + 2 && w.__stems.playing,
		{ arg: loop, ms: 8_000 },
	);
	await page.getByRole("button", { name: "Pause", exact: true }).click();

	// Escape clears the selection; the loop button then loops the whole song.
	await page.keyboard.press("Escape");
	expect(await hooked(page, ([w]) => w.__stems.loop)).toBeNull();
	await expect(sections.nth(1)).not.toHaveAttribute("data-selected", "true");
	expect(await hooked(page, ([w]) => w.__stems.looping)).toBe(true);
	await hooked(page, ([w]) => w.__stems.seek(w.__stems.duration - 0.6));
	await page.getByRole("button", { name: "Play", exact: true }).click();
	await until(page, ([w]) => w.__stems.position < 2 && w.__stems.playing, { ms: 8_000 });
	await page.getByRole("button", { name: "Pause", exact: true }).click();
	await page.keyboard.press("l");
	expect(await hooked(page, ([w]) => w.__stems.looping)).toBe(false);
	expect(errors).toEqual([]);
});

test("a drag across a waveform selects a stretch to loop", async ({ page, errors }) => {
	await open(page, SONG);
	const stemsTab = page.getByRole("tab", { name: /^Stems/ });
	if (await stemsTab.count()) await stemsTab.click();
	await page.waitForFunction(() => !!(window as unknown as { __stems?: unknown }).__stems);
	const rows = page.locator("[data-stem-row]");
	test.skip((await rows.count()) === 0, `${SONG} has no stems on this server`);
	await expect(page.getByRole("button", { name: "Play", exact: true })).toBeEnabled({
		timeout: 60_000,
	});
	const wave = rows.first().getByRole("slider", { name: /position$/ });
	const box = (await wave.boundingBox())!;
	await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2, { steps: 5 });
	await page.mouse.up();
	const loop = await hooked(page, ([w]) => ({
		loop: w.__stems.loop,
		duration: w.__stems.duration,
	}));
	expect(loop.loop).not.toBeNull();
	expect(loop.loop.start / loop.duration).toBeCloseTo(0.3, 1);
	expect(loop.loop.end / loop.duration).toBeCloseTo(0.6, 1);
	// Every row shows the band, the comments row too.
	expect(await page.locator("[data-range]").count()).toBeGreaterThanOrEqual(await rows.count());
	expect(errors).toEqual([]);
});

test("a drag's release goes to the stretch's start, a click on a row lets go of the selection, Escape too, and Play loops the stretch", async ({
	page,
	errors,
}) => {
	await open(page, SONG);
	const stemsTab = page.getByRole("tab", { name: /^Stems/ });
	if (await stemsTab.count()) await stemsTab.click();
	await page.waitForFunction(() => !!(window as unknown as { __stems?: unknown }).__stems);
	const rows = page.locator("[data-stem-row]");
	test.skip((await rows.count()) === 0, `${SONG} has no stems on this server`);
	await expect(page.getByRole("button", { name: "Play", exact: true })).toBeEnabled({
		timeout: 60_000,
	});
	const wave = rows.first().getByRole("slider", { name: /position$/ });
	// Measured at each gesture: the rows move down when the transport above them grows a line.
	const spot = async (fraction: number): Promise<[number, number]> => {
		const box = (await wave.boundingBox())!;
		return [box.x + box.width * fraction, box.y + box.height / 2];
	};
	const drag = async (from: number, to: number) => {
		await page.mouse.move(...(await spot(from)));
		await page.mouse.down();
		await page.mouse.move(...(await spot(to)), { steps: 5 });
		await page.mouse.up();
	};
	const state = () =>
		hooked(page, ([w]) => ({
			loop: w.__stems.loop,
			at: w.__stems.position / w.__stems.duration,
			playing: w.__stems.playing,
		}));

	// The drag's release puts the playhead at the stretch's start, and leaves the row focused: Escape lets go of the stretch.
	await drag(0.3, 0.6);
	const dragged = await state();
	expect(dragged.loop).not.toBeNull();
	expect(dragged.at).toBeCloseTo(0.3, 1);
	await page.keyboard.press("Escape");
	expect((await state()).loop).toBeNull();

	// The row's arrow keys move the playhead and keep the stretch; a click on the row lets go of it and goes there.
	await drag(0.3, 0.6);
	await page.keyboard.press("ArrowRight");
	expect((await state()).loop).not.toBeNull();
	await page.mouse.click(...(await spot(0.8)));
	const clicked = await state();
	expect(clicked.loop).toBeNull();
	expect(clicked.at).toBeCloseTo(0.8, 1);

	// Loop off, a stretch selected from 80% of the song: the Space bar plays from the stretch's start, and on past its end.
	await drag(0.5, 0.51);
	await page.keyboard.press("Space");
	await until(page, ([w]) => w.__stems.playing && w.__stems.position > 0, { ms: 8_000 });
	const spaced = await state();
	expect(spaced.at).toBeGreaterThanOrEqual(0.49);
	expect(spaced.at).toBeLessThan(0.6);
	await page.keyboard.press("Space");
	expect((await state()).playing).toBe(false);

	// Loop on, a short stretch selected, the playhead moved out of it with the row's keys: Play plays the stretch round.
	await page.keyboard.press("l");
	await drag(0.3, 0.31);
	for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
	expect((await state()).at).toBeCloseTo(0.36, 1);
	await page.getByRole("button", { name: "Play", exact: true }).click();
	await until(page, ([w]) => w.__stems.playing && w.__stems.position > 0, { ms: 8_000 });
	const stays = async (from: number, to: number) => {
		for (let i = 0; i < 6; i++) {
			await page.waitForTimeout(500);
			const now = await state();
			expect(now.at).toBeGreaterThanOrEqual(from);
			expect(now.at).toBeLessThanOrEqual(to);
		}
	};
	await stays(0.29, 0.32);
	// Still looping and playing, another stretch is selected: playback goes to it and plays it round.
	await drag(0.5, 0.51);
	await stays(0.49, 0.52);
	// Playing, a click elsewhere lets go of the stretch and plays on from there.
	await page.mouse.click(...(await spot(0.7)));
	await until(page, ([w]) => w.__stems.loop === null && w.__stems.playing, { ms: 4_000 });
	expect((await state()).at).toBeGreaterThan(0.69);
	await page.getByRole("button", { name: "Pause", exact: true }).click();
	await page.keyboard.press("l");
	expect(errors).toEqual([]);
});

test("a stretch selected while the song is still loading plays from its start", async ({
	page,
	errors,
}) => {
	// The stem files are held back until the stretch is selected: a long song's load, in short.
	let release = () => {};
	const held = new Promise<void>((ok) => (release = ok));
	await page.route(/\.m4a(\?|$)/, async (route) => {
		await held;
		await route.continue();
	});
	await page.goto(SONG, { waitUntil: "domcontentloaded" });
	const rows = page.locator("[data-stem-row]");
	// The Stems tab answers once the page has hydrated: press it until the player is there.
	const stemsTab = page.getByRole("tab", { name: /^Stems/ });
	await expect(async () => {
		if (await stemsTab.count()) await stemsTab.click();
		expect(await page.evaluate(() => !!(window as unknown as { __stems?: unknown }).__stems)).toBe(
			true,
		);
	}).toPass({ timeout: 30_000 });
	test.skip((await rows.count()) === 0, `${SONG} has no stems on this server`);
	const state = () =>
		hooked(page, ([w]) => ({
			status: w.__stems.status,
			loop: w.__stems.loop,
			at: w.__stems.position / w.__stems.duration,
			playing: w.__stems.playing,
		}));
	expect((await state()).status).toBe("loading");
	const wave = rows.first().getByRole("slider", { name: /position$/ });
	const spot = async (fraction: number): Promise<[number, number]> => {
		const box = (await wave.boundingBox())!;
		return [box.x + box.width * fraction, box.y + box.height / 2];
	};
	await page.mouse.move(...(await spot(0.3)));
	await page.mouse.down();
	await page.mouse.move(...(await spot(0.5)), { steps: 5 });
	await page.mouse.up();
	const selected = await state();
	expect(selected.status).toBe("loading");
	expect(selected.loop).not.toBeNull();
	expect(selected.at).toBeCloseTo(0.3, 1);

	release();
	await until(page, ([w]) => w.__stems.status === "ready", { ms: 60_000 });
	expect((await state()).at).toBeCloseTo(0.3, 1);
	await page.keyboard.press("Space");
	await until(page, ([w]) => w.__stems.playing && w.__stems.position > 0, { ms: 8_000 });
	const playing = await state();
	expect(playing.at).toBeGreaterThanOrEqual(0.29);
	expect(playing.at).toBeLessThan(0.4);
	await page.keyboard.press("Space");
	expect(errors).toEqual([]);
});
