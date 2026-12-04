import { expect, hooked, open, test, until } from "./fixtures";

/**
 * Streamed stem playback (docs/stem-streaming.md) on the test song: the
 * listener's choice forces the streamed mode, the stems open in a moment,
 * play makes sound and the position runs, a seek lands, the end parks,
 * and the footer's link switches the song back to buffered.
 */
test("streams the stems, plays, seeks, and switches back to buffered", async ({ page, errors }) => {
	await page.addInitScript(() => localStorage.setItem("stemshovel.stemMode", "streamed"));
	await open(page, "/mmkk/projects/badverbs/eat-all-the-clocks");
	await page.getByRole("tab", { name: /^Stems \(/ }).click();
	await until(page, ([w]) => !!w.__stems && w.__stems.status === "ready", { ms: 60_000 });
	expect(await hooked(page, ([w]) => w.__stems.mode)).toBe("streamed");
	// The song page draws the player's status itself, as a paragraph under the title.
	const status = page.locator('p[aria-live="polite"]').first();
	await expect(status).toContainText("streamed");
	await hooked(page, ([w]) => w.__stems.play());
	await until(page, ([w]) => w.__stems.position > 1.5, { ms: 15_000 });
	// Something is coming out of the master: the test song's stems are not silent at the top.
	const peak = await hooked(page, ([w]) => w.__stems.meter());
	expect(peak).toBeGreaterThan(0.001);
	expect(await hooked(page, ([w]) => w.__stems.buffering)).toBe(false);
	await hooked(page, ([w]) => w.__stems.pause());
	const paused = await hooked(page, ([w]) => w.__stems.position);
	await page.waitForTimeout(400);
	expect(await hooked(page, ([w]) => w.__stems.position)).toBe(paused);
	await hooked(page, ([w]) => w.__stems.seek(30));
	expect(await hooked(page, ([w]) => w.__stems.position)).toBe(30);
	await hooked(page, ([w]) => w.__stems.play());
	await until(page, ([w]) => w.__stems.position > 31, { ms: 15_000 });
	await hooked(page, ([w]) => w.__stems.seek(w.__stems.duration - 1.5));
	await until(page, ([w]) => !w.__stems.playing && w.__stems.position === w.__stems.duration, {
		ms: 15_000,
	});
	// Back to buffered from the footer: the same song, decoded whole.
	await status.getByRole("button", { name: "play buffered" }).click();
	await until(page, ([w]) => w.__stems.mode === "buffered" && w.__stems.status === "ready", {
		ms: 60_000,
	});
	await expect(status).toContainText("decoded");
	await expect(status.getByRole("button", { name: /^stream/ })).toBeVisible();
	expect(errors).toEqual([]);
});

/**
 * The home page's song player demo (Kevin, 2026-12-04): nothing of the
 * song is fetched until a visitor reaches for the player, and then it
 * streams, so Play does not wait for every stem to come down and be
 * decoded (94 s on a throttled connection when it loaded buffered at the
 * page's load, measured on production). Play pressed first loads the song
 * and plays when it is in. The listener's own choice of buffered still
 * wins, as on a song page.
 */
test("the home page's demo loads when reached for, streamed, and a listener's choice of buffered still wins", async ({
	page,
	errors,
}) => {
	const audio: string[] = [];
	page.on("request", (r) => {
		if (/\.m4a(\?|$)/.test(r.url())) audio.push(r.url());
	});
	await open(page, "/", "__stems");
	await page.waitForTimeout(2000);
	expect(await hooked(page, ([w]) => w.__stems.status)).toBe("idle");
	expect(audio).toEqual([]);

	const demo = page.locator(".marketing-demo-container").first();
	await demo.getByRole("button", { name: "Play", exact: true }).first().click();
	await until(page, ([w]) => w.__stems.position > 1.5, { ms: 30_000 });
	expect(await hooked(page, ([w]) => w.__stems.mode)).toBe("streamed");
	expect(await hooked(page, ([w]) => w.__stems.meter())).toBeGreaterThan(0.001);
	await demo.getByRole("button", { name: "Pause", exact: true }).first().click();

	await page.evaluate(() => localStorage.setItem("stemshovel.stemMode", "buffered"));
	await open(page, "/", "__stems");
	expect(await hooked(page, ([w]) => w.__stems.status)).toBe("idle");
	await demo.getByRole("button", { name: "Play", exact: true }).first().click();
	await until(page, ([w]) => w.__stems.position > 0.5, { ms: 60_000 });
	expect(await hooked(page, ([w]) => w.__stems.mode)).toBe("buffered");
	expect(errors).toEqual([]);
});
