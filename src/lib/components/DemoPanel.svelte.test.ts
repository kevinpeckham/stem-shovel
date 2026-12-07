import { installFakePopover } from "../../../tests/helpers/fakePopover";
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { createRawSnippet } from "svelte";

/**
 * The Demos view's row menu: the demo's own page for everyone, Share… there
 * and Remove for an editor, the downloads (the MP3 when there is one, then
 * the original).
 */
const h = vi.hoisted(() => ({ saveAs: vi.fn(), notify: vi.fn() }));
vi.mock("#lib/upload.js", () => ({ saveAs: h.saveAs }));
vi.mock("#lib/state/notifications.svelte.js", () => ({ notify: h.notify }));

const { default: DemoPanel } = await import("./DemoPanel.svelte");

const demo = (id: string, over: Record<string, unknown> = {}) => ({
	id,
	label: `Take ${id}`,
	url: `https://b/${id}.m4a`,
	playbackUrl: `https://b/${id}.mp3`,
	filename: `${id}.m4a`,
	sizeBytes: 1000,
	...over,
});
const hrefOf = (id: string) => `/acct/projects/lp/song/demos/${id}`;

/** The row's menu: a ContextMenu's popover (DemoRowMenu), closed until its ⋯ is pressed. */
function menuOf(label: string) {
	const row = screen.getByText(label).closest("li")!;
	return row.querySelector<HTMLElement>("[popover]")!;
}
/** The menu's items in order: a link to the demo's page, buttons for the rest. */
const itemsOf = (menu: HTMLElement) => [...menu.querySelectorAll<HTMLElement>("a, button")];

beforeAll(installFakePopover);

/**
 * jsdom's media element never plays, and the panel's Play and Pause follow
 * the element (Svelte's `bind:paused` reads `paused` on its play and pause
 * events). This stands in for a browser's: `play()` clears `paused` and
 * fires play, `pause()` the reverse.
 */
function playableMedia() {
	const playing = new WeakSet<HTMLMediaElement>();
	vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockImplementation(function (
		this: HTMLMediaElement,
	) {
		return !playing.has(this);
	});
	vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(async function (
		this: HTMLMediaElement,
	) {
		playing.add(this);
		this.dispatchEvent(new Event("play"));
	});
	vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (
		this: HTMLMediaElement,
	) {
		playing.delete(this);
		this.dispatchEvent(new Event("pause"));
	});
}

describe("DemoPanel row menu", () => {
	beforeEach(() => vi.clearAllMocks());

	test("everyone gets the demo's page and both downloads; no Share… or Remove", async () => {
		render(DemoPanel, { demos: [demo("d1")], hrefOf });
		const items = itemsOf(menuOf("Take d1"));
		expect(items.map((i) => i.textContent?.trim())).toEqual([
			"Open page",
			"Download MP3",
			"Download original",
		]);
		expect(items[0].getAttribute("href")).toBe("/acct/projects/lp/song/demos/d1");
		await fireEvent.click(items[1]);
		expect(h.saveAs).toHaveBeenCalledWith("https://b/d1.mp3", "Take d1.mp3");
		await fireEvent.click(items[2]);
		expect(h.saveAs).toHaveBeenLastCalledWith("https://b/d1.m4a", "d1.m4a");
	});

	test("an editor also gets Share… on the demo's page, Add notes… and Remove", async () => {
		const onremove = vi.fn();
		const oneditnotes = vi.fn();
		render(DemoPanel, {
			demos: [demo("d1", { playbackUrl: null })],
			hrefOf,
			canEdit: true,
			onremove,
			oneditnotes,
		});
		const items = itemsOf(menuOf("Take d1"));
		expect(items.map((i) => i.textContent?.trim())).toEqual([
			"Open page",
			"Share…",
			"Download file",
			"Add notes…",
			"Remove demo",
		]);
		expect(items[1].getAttribute("href")).toBe("/acct/projects/lp/song/demos/d1?open=share");
		await fireEvent.click(items[3]);
		expect(oneditnotes).toHaveBeenCalledWith(expect.objectContaining({ id: "d1" }));
		await fireEvent.click(items[4]);
		expect(onremove).toHaveBeenCalledWith(expect.objectContaining({ id: "d1" }));
	});

	test("the ⋯ opens the row's menu as a popover (the top layer, so the box cannot cut it off); an item or a press outside closes it", async () => {
		render(DemoPanel, { demos: [demo("d1"), demo("d2")] });
		const menu = menuOf("Take d1");
		await fireEvent.click(screen.getByRole("button", { name: "Menu for Take d1" }));
		expect(menu.style.display).toBe("block");
		await fireEvent.pointerDown(screen.getByText("Take d2"));
		expect(menu.style.display).toBe("none");
		await fireEvent.click(screen.getByRole("button", { name: "Menu for Take d1" }));
		await fireEvent.click(within(menu).getByRole("button", { name: "Download MP3" }));
		expect(menu.style.display).toBe("none");
		expect(h.saveAs).toHaveBeenCalledWith("https://b/d1.mp3", "Take d1.mp3");
	});

	test("without a page to link to, the menu holds only the downloads", () => {
		render(DemoPanel, { demos: [demo("d1")] });
		const items = itemsOf(menuOf("Take d1"));
		expect(items.map((i) => i.textContent?.trim())).toEqual(["Download MP3", "Download original"]);
	});
});

/**
 * The tiles' comments: a tile that is not open shows how many comments its
 * demo has and, for the signed-in person, a bubble with the new ones; the
 * open demo's tile shows neither (its comments are above the list). Opening
 * a demo with new comments tells the page once.
 */
describe("DemoPanel comment counts", () => {
	const comment = (id: string, demoId: string) => ({ id, demoId, title: id, body: "", at: null });
	const tileOf = (label: string) =>
		within(screen.getByRole("list", { name: "Demos" }))
			.getByText(label)
			.closest("li")!;
	const comments = [comment("c1", "d1"), comment("c2", "d1"), comment("c3", "d2")];

	beforeEach(playableMedia);

	test("a tile shows the demo's upload date after its size; none without a date", () => {
		render(DemoPanel, {
			demos: [demo("d1", { createdAt: new Date("2026-10-09T18:49:00Z") }), demo("d2")],
		});
		const dated = within(tileOf("Take d1")).getByTitle("Uploaded Oct 9, 2026");
		expect(dated.textContent).toBe("Oct 9, 2026");
		expect(tileOf("Take d1").textContent).toContain("1 KB · Oct 9, 2026");
		expect(within(tileOf("Take d2")).queryByTitle(/^Uploaded /)).toBeNull();
	});

	test("a tile counts its demo's comments, singular and plural; none without comments", () => {
		render(DemoPanel, {
			demos: [demo("d1"), demo("d2"), demo("d3")],
			comments: comments as never,
		});
		expect(tileOf("Take d1").textContent).toContain("2 comments");
		expect(tileOf("Take d2").textContent).toContain("1 comment");
		expect(tileOf("Take d2").textContent).not.toContain("1 comments");
		expect(tileOf("Take d3").textContent).not.toContain("comment");
	});

	test("new comments show in a bubble with an accessible name; none at zero", () => {
		render(DemoPanel, {
			demos: [demo("d1"), demo("d2"), demo("d3")],
			comments: comments as never,
			newComments: { d1: 2, d2: 1, d3: 0 },
		});
		const two = within(tileOf("Take d1")).getByLabelText("2 new comments");
		expect(two.textContent).toBe("2");
		expect(two.getAttribute("title")).toBe("2 new comments");
		expect(within(tileOf("Take d2")).getByLabelText("1 new comment").textContent).toBe("1");
		expect(within(tileOf("Take d3")).queryByLabelText(/new comment/)).toBeNull();
	});

	test("the open demo's tile shows neither; onseen fires once for a demo with new comments, not for one without", async () => {
		const onseen = vi.fn();
		render(DemoPanel, {
			demos: [demo("d1"), demo("d2")],
			comments: comments as never,
			newComments: { d1: 2 },
			onseen,
		});
		await fireEvent.click(screen.getByRole("button", { name: "Play Take d2" }));
		expect(onseen).not.toHaveBeenCalled();
		await fireEvent.click(screen.getByRole("button", { name: "Play Take d1" }));
		expect(onseen).toHaveBeenCalledTimes(1);
		expect(onseen).toHaveBeenCalledWith({ id: "d1" });
		const open = tileOf("Take d1");
		expect(open.textContent).not.toContain("comment");
		expect(within(open).queryByLabelText(/new comment/)).toBeNull();
		// Pausing and playing the same demo again is not opening it again.
		await fireEvent.click(screen.getByRole("button", { name: "Pause Take d1" }));
		await fireEvent.click(screen.getByRole("button", { name: "Play Take d1" }));
		expect(onseen).toHaveBeenCalledTimes(1);
		// The other tile, no longer open, counts its comments again.
		expect(tileOf("Take d2").textContent).toContain("1 comment");
	});

	test("the tile's body opens the demo with its notes and comments, without playing it", async () => {
		const onseen = vi.fn();
		// The describe's spy (beforeEach) stands in for the audio element's play.
		const play = vi.mocked(HTMLMediaElement.prototype.play);
		render(DemoPanel, {
			demos: [{ ...demo("d1"), notes: "Capo 2" }, demo("d2")],
			newComments: { d1: 2 },
			onseen,
			card: createRawSnippet(() => ({ render: () => "<span></span>" })),
		});
		expect(screen.queryByText("Capo 2")).toBeNull();
		await fireEvent.click(screen.getByRole("button", { name: "Open Take d1" }));
		// Open above the list: its notes show, its new comments are seen, and nothing plays.
		expect(screen.getByText("Capo 2")).toBeInTheDocument();
		expect(onseen).toHaveBeenCalledWith({ id: "d1" });
		expect(play).not.toHaveBeenCalled();
		expect(screen.getByRole("button", { name: "Play Take d1" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Open Take d1" })).toHaveAttribute(
			"aria-current",
			"true",
		);
	});

	test("show() (a ?demo= link) opens the demo and reports it seen", async () => {
		const onseen = vi.fn();
		const { component } = render(DemoPanel, {
			demos: [demo("d1")],
			newComments: { d1: 3 },
			onseen,
		});
		(component as unknown as { show: (id: string) => void }).show("d1");
		expect(onseen).toHaveBeenCalledWith({ id: "d1" });
	});
});

/**
 * The notes typed at upload: the open demo shows them above its comments
 * as plain text; a tile that is not open and carries notes shows an icon
 * named "Has notes", and none when its notes are empty.
 */
describe("DemoPanel notes", () => {
	const card = createRawSnippet(() => ({ render: () => "<span></span>" }));
	const tileOf = (label: string) =>
		within(screen.getByRole("list", { name: "Demos" }))
			.getByText(label)
			.closest("li")!;

	beforeEach(() => vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue());

	test("the open demo's notes show as text with their line breaks; its tile drops the icon", async () => {
		const notes = "The bridge idea\n<b>listen</b> at 1:20";
		render(DemoPanel, { demos: [demo("d1", { notes }), demo("d2", { notes: "" })], card });
		expect(within(tileOf("Take d1")).getByRole("img", { name: "Has notes" })).toBeTruthy();
		expect(within(tileOf("Take d2")).queryByRole("img", { name: "Has notes" })).toBeNull();
		expect(screen.queryByRole("region", { name: "Notes" })).toBeNull();
		await fireEvent.click(screen.getByRole("button", { name: "Play Take d1" }));
		const block = screen.getByRole("region", { name: "Notes" });
		const text = block.querySelector("p")!;
		expect(text.textContent).toBe(notes);
		expect(text.className).toContain("whitespace-pre-wrap");
		expect(block.querySelector("b")).toBeNull();
		expect(within(tileOf("Take d1")).queryByRole("img", { name: "Has notes" })).toBeNull();
	});

	test("an open demo without notes shows no Notes block", async () => {
		render(DemoPanel, { demos: [demo("d1", { notes: "  " })], card });
		await fireEvent.click(screen.getByRole("button", { name: "Play Take d1" }));
		expect(document.querySelector("[data-recording-review]")).not.toBeNull();
		expect(screen.queryByRole("region", { name: "Notes" })).toBeNull();
	});
});

/**
 * A demo is offered as it was uploaded until its MP3 copy is made, and a
 * browser may refuse that file (Firefox and Chrome an ALAC Voice Memo, any
 * of them an AIFF or a CAF). Play then said nothing and went back to Play,
 * and the refusal went to Sentry as an unhandled rejection from Svelte's
 * `bind:paused` (STEM-SHOVEL-7V and 7W). The panel starts the element
 * itself and says what happened.
 */
describe("DemoPanel, a file the browser cannot play", () => {
	const refusal = () =>
		Object.assign(new Error("The media resource was not suitable."), { name: "NotSupportedError" });
	let play: ReturnType<typeof vi.spyOn>;
	let pause: ReturnType<typeof vi.spyOn>;
	beforeEach(() => {
		vi.clearAllMocks();
		play = vi
			.spyOn(HTMLMediaElement.prototype, "play")
			.mockImplementation(() => Promise.reject(refusal()));
		pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
	});

	test("a demo with no MP3 copy yet: one passing notice, the element quieted, the button back on Play", async () => {
		render(DemoPanel, { demos: [demo("d1", { playbackUrl: null })] });
		await fireEvent.click(screen.getByRole("button", { name: "Play Take d1" }));
		await vi.waitFor(() => expect(h.notify).toHaveBeenCalledTimes(1));
		// One id, so a second press replaces the notice instead of stacking another.
		expect(h.notify).toHaveBeenCalledWith(expect.stringMatching(/MP3 copy/), {
			kind: "info",
			id: "demo-refused",
		});
		expect(pause).toHaveBeenCalled();
		expect(screen.getByRole("button", { name: "Play Take d1" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
	});

	test("pressing Play again on the same demo tells again, from the row and from the transport", async () => {
		render(DemoPanel, { demos: [demo("d1", { playbackUrl: null })] });
		await fireEvent.click(screen.getByRole("button", { name: "Play Take d1" }));
		await vi.waitFor(() => expect(h.notify).toHaveBeenCalledTimes(1));
		await fireEvent.click(screen.getByRole("button", { name: "Play Take d1" }));
		await vi.waitFor(() => expect(h.notify).toHaveBeenCalledTimes(2));
		await fireEvent.click(screen.getByRole("button", { name: "Play" }));
		await vi.waitFor(() => expect(h.notify).toHaveBeenCalledTimes(3));
	});

	test("an MP3 copy the browser refuses is an error", async () => {
		render(DemoPanel, { demos: [demo("d1")] });
		await fireEvent.click(screen.getByRole("button", { name: "Play Take d1" }));
		await vi.waitFor(() => expect(h.notify).toHaveBeenCalledTimes(1));
		expect(h.notify).toHaveBeenCalledWith(expect.any(String), {
			kind: "error",
			id: "demo-refused",
		});
	});

	test("the transport shows the measured length, or 0:00.0, never NaN, when the file gave the element none", async () => {
		// A file the element could not read leaves its duration NaN (jsdom's is NaN too).
		const { rerender } = render(DemoPanel, {
			demos: [demo("d1", { playbackUrl: null, durationSeconds: 204.6 })],
		});
		await fireEvent.click(screen.getByRole("button", { name: "Play Take d1" }));
		await vi.waitFor(() => expect(h.notify).toHaveBeenCalled());
		await fireEvent(document.querySelector("audio")!, new Event("durationchange"));
		const transport = () => screen.getByLabelText("Demo recordings").textContent ?? "";
		expect(transport()).not.toContain("NaN");
		expect(transport()).toContain("/ 3:24.6");
		await rerender({ demos: [demo("d1", { playbackUrl: null })] });
		expect(transport()).not.toContain("NaN");
		expect(transport()).toContain("/ 0:00.0");
	});

	test("a play that another demo's interrupted says nothing and quiets nothing", async () => {
		play.mockImplementation(() =>
			Promise.reject(Object.assign(new Error("interrupted"), { name: "AbortError" })),
		);
		render(DemoPanel, { demos: [demo("d1"), demo("d2")] });
		await fireEvent.click(screen.getByRole("button", { name: "Play Take d1" }));
		await fireEvent.click(screen.getByRole("button", { name: "Play Take d2" }));
		await new Promise((r) => setTimeout(r, 20));
		expect(h.notify).not.toHaveBeenCalled();
		expect(pause).not.toHaveBeenCalled();
	});
});
