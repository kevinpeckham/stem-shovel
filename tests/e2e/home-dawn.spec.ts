import { deleteStudioSongs, expect, hooked, open, test, until } from "./fixtures";

/**
 * The home page's Dawn demo (docs/multitrack-recorder.md, "The home demo")
 * as the bot, a system admin on dev: /admin/home makes the demo from the
 * featured song's stems when none is chosen; the home page then shows the
 * section with the song loaded in the engine, and Play moves the playhead.
 * A demo the test made is cleared and deleted at the end; one that was
 * there already is left as it was.
 */
test("the Dawn demo shows the featured song's stems and plays", async ({ page, errors }) => {
	test.setTimeout(240_000);
	await open(page, "/admin/home");
	const section = page.getByRole("heading", { name: "Dawn demo" }).locator("..");
	let made = false;
	if (await section.getByText(/^None chosen/).count()) {
		await section.getByRole("button", { name: /Make it from the featured song/ }).click();
		await expect(section.getByText(/^Chosen:/)).toBeVisible({ timeout: 120_000 });
		made = true;
	}
	// The demo's own script is fetched as its place nears the screen (LazyMount): scroll there first.
	await open(page, "/");
	await page.locator('[data-lazy="dawn"]').scrollIntoViewIfNeeded();
	await page.waitForFunction(() => "__studio" in window, null, { timeout: 30_000 });
	const demo = page.locator("[data-studio-demo]");
	await expect(demo).toBeVisible();
	await until(page, ([w]) => w.__studio.arrangement.tracks.length > 0, { ms: 30_000 });
	// On mount only the arrangement is in, and scrolling to the demo fetches nothing: the audio
	// is asked for when a visitor reaches for the demo, and Play waits for it.
	const statuses = () =>
		page.evaluate(() =>
			Object.values(
				(window as unknown as { __studio: { sources: Record<string, { status: string }> } })
					.__studio.sources,
			).map((s) => s.status),
		);
	expect((await statuses()).every((status) => status === "cold")).toBe(true);
	await demo.scrollIntoViewIfNeeded();
	await page.waitForTimeout(1500);
	expect((await statuses()).every((status) => status === "cold")).toBe(true);
	await demo.getByRole("button", { name: "Play" }).click();
	await until(page, ([w]) => w.__studio.running, { ms: 120_000 });
	await page.waitForTimeout(1500);
	expect(
		await page.evaluate(
			() => (window as unknown as { __studio: { position: number } }).__studio.position,
		),
	).toBeGreaterThan(0.5);
	await demo.getByRole("button", { name: "Stop" }).click();
	if (made) {
		// The demo the test made: chosen away on the admin page (it cannot be deleted while chosen), then deleted in Dawn.
		await open(page, "/admin/home");
		await page.getByRole("combobox", { name: "Dawn song for the home demo" }).selectOption("");
		await expect(page.getByText(/^None chosen/)).toBeVisible();
		await open(page, "/multitrack-recorder", "__studio");
		await deleteStudioSongs(page);
	}
	expect(errors).toEqual([]);
});

/**
 * To Dawn by the demo's own link and back (Kevin, 2027-01-02): Dawn's page
 * closes the audio context it lent the instruments, and the home page then
 * mounts its demos from code it already has. The Dawn demo must show its
 * song again, and the drum machine must run on a context of its own.
 */
test("the home page's demos work after a visit to Dawn", async ({ page, errors }) => {
	const closed: string[] = [];
	page.on("console", (m) => {
		if (/context (is|has been) closed/i.test(m.text())) closed.push(m.text());
	});
	await open(page, "/");
	const dawn = page.locator('[data-lazy="dawn"]');
	test.skip(!(await dawn.count()), "no Dawn demo on this stage");
	await dawn.scrollIntoViewIfNeeded();
	const demo = page.locator("[data-studio-demo]");
	await expect(demo).toBeVisible();
	// Play opens the audio, which moves the drums and the other instruments into Dawn's context.
	await demo.getByRole("button", { name: "Play", exact: true }).click();
	await until(page, ([w]) => w.__studio.running, { ms: 60_000 });
	const tracks = await hooked(page, ([w]) => w.__studio.arrangement.tracks.length as number);
	await page.locator('a[href="/multitrack-recorder"]').first().click();
	await page.waitForURL(/multitrack-recorder/);
	await page.waitForLoadState("networkidle");
	await page.goBack();
	await dawn.scrollIntoViewIfNeeded();
	await until(page, ([w, n]) => w.__studio.arrangement.tracks.length === n, { arg: tracks });
	await expect(demo.getByRole("button", { name: "Play", exact: true })).toBeVisible();
	const drums = page.locator('[data-lazy="drums"]');
	await drums.scrollIntoViewIfNeeded();
	await drums.getByRole("button", { name: "Play", exact: true }).click();
	await expect(drums.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
	await until(page, ([w]) => w.__drums.running && w.__drums.step > 0, { ms: 20_000 });
	expect(closed).toEqual([]);
	expect(errors).toEqual([]);
});
