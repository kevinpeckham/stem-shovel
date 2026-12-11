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
	const invert = readout.getByRole("button", { name: "Next inversion" });
	await expect(play).toBeDisabled();
	await expect(invert).toBeDisabled();
	await expect(readout.getByText("silent")).toHaveClass(/sr-only/);
	const numeral = readout.locator("[data-chord-numeral]");
	await expect(numeral).toHaveCount(0);
	const silent = {
		name: await name.boundingBox(),
		finder: await finder.boundingBox(),
		readout: await readout.boundingBox(),
	};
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
	// The found chord's numeral in the key (C major unless changed) sits over the name and takes no room of its
	// own: the widget is the size it was with nothing typed.
	await expect(numeral).toHaveText("i7");
	const over = await numeral.boundingBox();
	expect(over!.y + over!.height).toBeLessThanOrEqual(silent.name!.y + 1);
	expect(await readout.boundingBox()).toEqual(silent.readout);
	// Inversions (docs/piano.md, "Chord finder: inversions"): the up arrow in the field, or the button, puts the next
	// chord tone in the bass, and the name says which; the down arrow goes back; new text is root position again.
	await finder.press("ArrowUp");
	expect(await lit()).toEqual([51, 55, 58, 60]);
	await expect(readout).toContainText("Cm7/E♭");
	await expect(page.getByRole("img", { name: "On the staff: E♭ G B♭ C" })).toBeVisible();
	await invert.click();
	expect(await lit()).toEqual([55, 58, 60, 63]);
	await expect(readout).toContainText("Cm7/G");
	await finder.press("ArrowDown");
	expect(await lit()).toEqual([51, 55, 58, 60]);
	// Played from the finder, the chord keeps the name it was found by: those four notes alone would read as E♭6.
	await finder.press("Enter");
	await until(page, ([w]) => w.__piano.sounding.length === 4);
	await expect(name).toHaveText("Cm7/E♭");
	await until(page, ([w]) => w.__piano.sounding.length === 0, { ms: 5_000 });
	await finder.fill("c");
	expect(await lit()).toEqual([48, 52, 55]);
	await finder.fill("cm7");
	expect(await lit()).toEqual([48, 51, 55, 58]);
	await expect(page.getByRole("img", { name: "On the staff: C E♭ G B♭" })).toBeVisible();
	// Typed letters are letters: nothing sounds until it is asked to.
	expect(await hooked(page, ([w]) => w.__piano.sounding.length)).toBe(0);
	await finder.press("Enter");
	await until(page, ([w]) => w.__piano.sounding.length === 4);
	// Sounding, the chord has the same numeral where it was, and nothing has moved from where it was with nothing typed.
	await expect(numeral).toHaveText("i7");
	expect(await name.boundingBox()).toEqual(silent.name);
	expect(await finder.boundingBox()).toEqual(silent.finder);
	await until(page, ([w]) => w.__piano.sounding.length === 0, { ms: 5_000 });
	await finder.fill("CM7");
	expect(await lit()).toEqual([]);
	await expect(page.locator("[data-chord-readout]")).toContainText("write maj");
	await finder.press("Escape");
	await expect(finder).toHaveValue("");
	await hooked(page, ([w]) => w.__piano.setOn(false));
	expect(errors).toEqual([]);
});

/**
 * The Palette's readout as a guitar chord (docs/chord-player.md, "The
 * readout as a guitar chord"): with that readout chosen a chord held on
 * the circle shows its fingering in the middle, single notes do not, and
 * the choice is remembered, the shape finder fetched again with it.
 */
test("the Palette shows a held chord as a guitar shape when its readout says so", async ({
	page,
	errors,
}) => {
	await open(page, "/chord-player", "__chords");
	const circle = page.locator("svg").filter({ has: page.locator("[data-readout-staff]") });
	const hold = (id: string) =>
		hooked(
			page,
			([w, id]) =>
				w.__chords.press(
					w.__chords.positions.findIndex((p: { major: { id: string } }) => p.major.id === id),
					"major",
					"test",
				),
			id,
		);
	const letGo = () => hooked(page, ([w]) => w.__chords.release("test"));
	// The default is as it was: the notes on a staff, no diagram.
	await hold("C");
	await expect(circle).toHaveCount(1);
	await expect(page.locator("[data-chord-diagram]")).toHaveCount(0);
	await letGo();

	await hooked(page, ([w]) => w.__chords.setNoteReadout("guitar"));
	await hold("C");
	await expect(page.getByRole("img", { name: "C as a guitar chord: x32010" })).toBeVisible();
	await expect(page.locator("[data-readout-staff]")).toHaveCount(0);
	await letGo();
	await expect(page.locator("[data-chord-diagram]")).toHaveCount(0);
	await hold("F");
	await expect(page.getByRole("img", { name: "F as a guitar chord: 133211" })).toBeVisible();
	await letGo();

	// Remembered on this device: after a reload the same readout, with its shapes.
	await open(page, "/chord-player", "__chords");
	expect(await hooked(page, ([w]) => w.__chords.noteReadout)).toBe("guitar");
	await hold("C");
	await expect(page.getByRole("img", { name: "C as a guitar chord: x32010" })).toBeVisible();
	await letGo();
	await hooked(page, ([w]) => w.__chords.setNoteReadout("both"));
	expect(errors).toEqual([]);
});

/**
 * The Palette's readout as a piano chord (docs/chord-player.md, "The
 * readout as a piano chord"): a held chord's keys lit on a small keyboard
 * in the middle, a turned chord with its bass at the bottom, and in notes
 * mode the one key of the note held.
 */
test("the Palette shows a held chord on a piano keyboard when its readout says so", async ({
	page,
	errors,
}) => {
	await open(page, "/chord-player", "__chords");
	const hold = (id: string, inversion = 0) =>
		hooked(
			page,
			([w, [id, inversion]]) =>
				w.__chords.press(
					w.__chords.positions.findIndex((p: { major: { id: string } }) => p.major.id === id),
					"major",
					"test",
					false,
					inversion,
				),
			[id, inversion] as const,
		);
	const letGo = () => hooked(page, ([w]) => w.__chords.release("test"));
	const keyboard = page.locator("[data-piano-diagram]");

	await hooked(page, ([w]) => w.__chords.setNoteReadout("piano"));
	await hold("C");
	await expect(page.getByRole("img", { name: "C on a piano keyboard: C E G" })).toBeVisible();
	await expect(keyboard.locator("[data-lit]")).toHaveCount(3);
	await expect(page.locator("[data-readout-staff]")).toHaveCount(0);
	await letGo();
	await expect(keyboard).toHaveCount(0);
	// Turned over, the bass is the lowest key lit.
	await hold("C", 1);
	await expect(page.getByRole("img", { name: "C/E on a piano keyboard: E G C" })).toBeVisible();
	await letGo();

	// Single notes: the one key.
	await hooked(page, ([w]) => w.__chords.setMode("notes"));
	await hooked(page, ([w]) => w.__chords.press(0, "major", "test"));
	await expect(keyboard.locator("[data-lit]")).toHaveCount(1);
	await letGo();
	await hooked(page, ([w]) => w.__chords.setMode("chords"));

	// Remembered on this device.
	await open(page, "/chord-player", "__chords");
	expect(await hooked(page, ([w]) => w.__chords.noteReadout)).toBe("piano");
	await hooked(page, ([w]) => w.__chords.setNoteReadout("both"));
	expect(errors).toEqual([]);
});

/**
 * The Palette's key goes up and down in rising order (docs/chord-player.md,
 * "The key in rising order"): the Key buttons and the left and right arrow
 * keys step a semitone, C to D♭ to D, not a fifth round the circle.
 */
test("the Palette's Key buttons and arrow keys step through the keys in rising order", async ({
	page,
	errors,
}) => {
	await open(page, "/chord-player", "__chords");
	const key = page.getByRole("group", { name: "Key center" });
	const label = () =>
		hooked(page, ([w]) => w.__chords.positions[w.__chords.keyIndex].major.label as string);
	await hooked(page, ([w]) => w.__chords.setKeyCenter(0));
	await key.getByRole("button", { name: "Key center a semitone up" }).click();
	expect(await label()).toBe("D♭");
	await expect(key).toContainText("D♭");
	await key.getByRole("button", { name: "Key center a semitone up" }).click();
	expect(await label()).toBe("D");
	await key.getByRole("button", { name: "Key center a semitone down" }).click();
	await key.getByRole("button", { name: "Key center a semitone down" }).click();
	await key.getByRole("button", { name: "Key center a semitone down" }).click();
	expect(await label()).toBe("B");
	// The arrow keys do as the buttons do.
	await page.locator("body").click({ position: { x: 5, y: 5 } });
	await page.keyboard.press("ArrowRight");
	expect(await label()).toBe("C");
	await page.keyboard.press("ArrowRight");
	expect(await label()).toBe("D♭");
	await page.keyboard.press("ArrowLeft");
	expect(await label()).toBe("C");
	expect(errors).toEqual([]);
});

/**
 * Notes mode's number row (docs/chord-player.md, "The notes' keys, left to
 * right"): on the arch it runs along the notes from the left end to the
 * right, so in D the 1 key is A, 6 is D and - is G (Kevin's example).
 */
test("in the Palette's notes mode the number row plays the notes from left to right", async ({
	page,
	errors,
}) => {
	await open(page, "/chord-player", "__chords");
	await hooked(page, ([w]) => {
		w.__chords.setLayout("arch");
		w.__chords.setKeyCenter(2);
		w.__chords.setMode("notes");
	});
	await page.locator("body").click({ position: { x: 5, y: 5 } });
	const played = async (code: string) => {
		await page.keyboard.down(code);
		const name = await hooked(page, ([w]) => w.__chords.sounding.at(-1)?.name as string);
		await page.keyboard.up(code);
		return name.replace(/\d+$/, "");
	};
	expect(await played("Digit1")).toBe("A");
	expect(await played("Digit2")).toBe("A♯");
	expect(await played("Digit6")).toBe("D");
	expect(await played("Minus")).toBe("G");
	// The labels on the notes say the same.
	await hooked(page, ([w]) => w.__chords.setShowKeys(true));
	// In D on the arch A is seven places round from the key, D none, G five: each note's own two labels.
	const noteKey = (which: string) => page.locator(`[data-note-key="${which}"]`);
	await expect(noteKey("7")).toHaveText("1");
	await expect(noteKey("0")).toHaveText("6");
	await expect(noteKey("5")).toHaveText("-");
	// The row below is the inner ring: the same notes an octave lower.
	await expect(noteKey("7:low")).toHaveText("Q");
	await expect(noteKey("0:low")).toHaveText("Y");
	const midiOf = async (code: string) => {
		await page.keyboard.down(code);
		const midi = await hooked(page, ([w]) => w.__chords.sounding.at(-1)?.notes[0] as number);
		await page.keyboard.up(code);
		return midi;
	};
	expect((await midiOf("Digit6")) - (await midiOf("KeyY"))).toBe(12);
	expect((await midiOf("Digit1")) - (await midiOf("KeyQ"))).toBe(12);
	// And a press on the inner wedge itself.
	const inner = page.getByRole("button", { name: "D note, an octave lower" });
	const box = (await inner.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await expect(inner).toHaveAttribute("aria-pressed", "true");
	await expect(page.getByRole("button", { name: "D note", exact: true })).toHaveAttribute(
		"aria-pressed",
		"false",
	);
	await page.mouse.up();
	await hooked(page, ([w]) => {
		w.__chords.setShowKeys(false);
		w.__chords.setMode("chords");
		w.__chords.setKeyCenter(0);
	});
	expect(errors).toEqual([]);
});

/**
 * Notes mode's notes rise along the row (docs/chord-player.md, "The notes
 * rise along the row"): each wedge is one semitone above the one before
 * it, with no drop back down an octave between B and C, and the piano
 * readout's lit key moves one key to the right each time.
 */
test("in the Palette's notes mode each note is a semitone above the one before, and the keyboard shows it", async ({
	page,
	errors,
}) => {
	await open(page, "/chord-player", "__chords");
	await hooked(page, ([w]) => {
		w.__chords.setLayout("arch");
		w.__chords.setKeyCenter(2);
		w.__chords.setOctave(4);
		w.__chords.setMode("notes");
		w.__chords.setNoteReadout("piano");
	});
	await page.locator("body").click({ position: { x: 5, y: 5 } });
	const row = [
		"Digit1",
		"Digit2",
		"Digit3",
		"Digit4",
		"Digit5",
		"Digit6",
		"Digit7",
		"Digit8",
		"Digit9",
		"Digit0",
		"Minus",
	];
	const played: { name: string; midi: number; key: number }[] = [];
	for (const code of row) {
		await page.keyboard.down(code);
		const { name, midi } = await hooked(page, ([w]) => {
			const s = w.__chords.sounding.at(-1);
			return { name: s.name as string, midi: s.notes[0] as number };
		});
		// The lit key's place among all the keyboard's keys, left to right.
		const key = await page.locator("[data-piano-diagram] rect").evaluateAll((keys) => {
			const lit = keys.find((k) => k.hasAttribute("data-lit"));
			return lit ? Number(lit.getAttribute("x")) : -1;
		});
		played.push({ name, midi, key });
		await page.keyboard.up(code);
	}
	// In D with the octave at 4: A3 up to G4, the key's own note D4 on 6.
	expect(played.map((p) => p.midi)).toEqual([57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67]);
	expect(played[0]!.name).toBe("A3");
	expect(played[2]!.name).toBe("B3");
	expect(played[3]!.name).toBe("C4");
	expect(played[5]!.name).toBe("D4");
	expect(played[10]!.name).toBe("G4");
	// Each lit key is to the right of the one before.
	for (let i = 1; i < played.length; i++)
		expect(played[i]!.key).toBeGreaterThan(played[i - 1]!.key);
	await hooked(page, ([w]) => {
		w.__chords.setNoteReadout("both");
		w.__chords.setMode("chords");
		w.__chords.setKeyCenter(0);
	});
	expect(errors).toEqual([]);
});

/**
 * The arrows in the middle of the Palette's circle (docs/chord-player.md,
 * "The middle's view arrows"): each press moves to the next view of the
 * middle and shows it at once, silently, on the key's root chord (the root
 * note in notes mode), with the view's name small at the very top. A chord
 * that sounds takes the middle, and the preview goes by itself.
 */
test("the Palette's middle arrows step through its views and show each on the key's root chord", async ({
	page,
	errors,
}) => {
	await open(page, "/chord-player", "__chords");
	await hooked(page, ([w]) => {
		w.__chords.setKeyCenter(0);
		w.__chords.setNoteReadout("both");
	});
	const circle = page.locator('svg[aria-label="Circle of fifths"]').first();
	const next = circle.getByRole("button", { name: "Next view of the middle" });
	const previous = circle.getByRole("button", { name: "Previous view of the middle" });
	const readout = () => hooked(page, ([w]) => w.__chords.noteReadout as string);
	const label = circle.locator("[data-view-label]");
	const name = circle.locator("[data-readout-name]");
	const silent = () => hooked(page, ([w]) => w.__chords.sounding.length === 0);

	await next.click();
	expect(await readout()).toBe("guitar");
	await expect(label).toHaveText("Guitar Chord");
	// The key's root chord in the new view, with nothing sounding.
	await expect(name).toHaveText("C");
	await expect(circle.getByRole("img", { name: "C as a guitar chord: x32010" })).toBeVisible();
	expect(await silent()).toBe(true);
	await next.click();
	expect(await readout()).toBe("piano");
	await expect(label).toHaveText("Piano Keys");
	await expect(circle.getByRole("img", { name: "C on a piano keyboard: C E G" })).toBeVisible();
	await previous.click();
	await previous.click();
	expect(await readout()).toBe("both");
	await expect(label).toHaveText("Staff & Names");
	await expect(circle.locator("[data-readout-staff]")).toHaveCount(1);
	// The notes a press of C would sound, written out (the voicing doubles the root).
	await expect(circle.locator("[data-readout-names]")).toHaveText(/^C E G/);

	// A chord that sounds takes the middle, and the preview does not come back when it is let go.
	await hooked(page, ([w]) => {
		const c = w.__chords;
		c.press(
			c.positions.findIndex((p: { major: { id: string } }) => p.major.id === "G"),
			"major",
			"test",
		);
	});
	await expect(label).toHaveCount(0);
	await expect(name).toHaveText("G");
	await hooked(page, ([w]) => w.__chords.release("test"));
	await expect(name).toHaveText("");
	await expect(circle.locator("[data-readout-staff]")).toHaveCount(0);

	// The preview goes by itself.
	await next.click();
	await expect(label).toHaveText("Guitar Chord");
	await expect(label).toHaveCount(0, { timeout: 5000 });
	await expect(circle.locator("[data-chord-diagram]")).toHaveCount(0);

	// Notes mode: the key's own note.
	await hooked(page, ([w]) => {
		w.__chords.setKeyCenter(2);
		w.__chords.setOctave(4);
		w.__chords.setMode("notes");
	});
	// The guitar view has the note too: D4 is the B string's third fret, one dot (it drew nothing for a note before).
	await hooked(page, ([w]) => w.__chords.setNoteReadout("both"));
	await next.click();
	await expect(label).toHaveText("Guitar Chord");
	await expect(name).toHaveText("D4");
	const onGuitar = circle.getByRole("img", { name: "D4 on the guitar: xxxx3x" });
	await expect(onGuitar).toBeVisible();
	await expect(onGuitar.locator("[data-dot]")).toHaveCount(1);
	expect(await silent()).toBe(true);
	await next.click();
	await expect(label).toHaveText("Piano Keys");
	await expect(name).toHaveText("D4");
	await expect(circle.locator("[data-piano-diagram] [data-lit]")).toHaveCount(1);
	expect(await silent()).toBe(true);
	await hooked(page, ([w]) => {
		w.__chords.setMode("chords");
		w.__chords.setKeyCenter(0);
		w.__chords.setNoteReadout("both");
	});
	expect(errors).toEqual([]);
});
