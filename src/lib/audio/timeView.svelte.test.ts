import { beforeEach, describe, expect, test } from "vite-plus/test";
import { TimeView, ZOOM_KEY } from "./timeView.svelte";

/** A 200 s song over 800 px lanes: fit is 4 px a second. */
function view(duration = 200) {
	const v = new TimeView(() => duration);
	v.width = 800;
	return v;
}

beforeEach(() => localStorage.clear());

describe("TimeView", () => {
	test("starts at fit: no window, so every lane shows the whole song as before", () => {
		const v = view();
		expect(v.window).toBeNull();
		expect(v.fit).toBe(4);
		expect(v.canZoomIn).toBe(true);
		expect(v.canZoomOut).toBe(false);
	});
	test("nothing to zoom before the lanes are measured or the song is known", () => {
		const v = new TimeView(() => 200);
		expect(v.fit).toBeNull();
		expect(v.canZoomIn).toBe(false);
		v.zoom(1);
		expect(v.window).toBeNull();
	});
	test("a button step zooms by 1.5 around the playhead, which stays where it was", () => {
		const v = view();
		v.zoom(1, v.anchorAt(100));
		expect(v.pxPerSecond).toBe(6);
		// The playhead sat 400 px in at fit; at 6 px/s it still does.
		expect(v.window!.start).toBeCloseTo(100 - 400 / 6);
		expect(v.canZoomOut).toBe(true);
	});
	test("zooming out to the whole song is fit again, never further", () => {
		const v = view();
		v.zoom(1, v.anchorAt(0));
		v.zoom(-1, v.anchorAt(0));
		expect(v.pxPerSecond).toBeNull();
		expect(v.window).toBeNull();
		v.zoom(-1, v.anchorAt(0));
		expect(v.pxPerSecond).toBeNull();
	});
	test("stops at Dawn's 400 px a second", () => {
		const v = view();
		for (let i = 0; i < 20; i++) v.zoom(1, v.anchorAt(0));
		expect(v.pxPerSecond).toBe(400);
		expect(v.canZoomIn).toBe(false);
	});
	test("a playhead outside the view anchors on the view's middle instead", () => {
		const v = view();
		v.zoom(2, v.anchorAt(0)); // 9 px/s, from 0
		const mid = (v.window!.start + v.window!.end) / 2;
		expect(v.anchorAt(190)).toEqual({ seconds: mid, offset: 400 });
	});
	test("the second at a pixel of the lane, at fit and zoomed", () => {
		const v = view();
		expect(v.secondsAt(200)).toBe(50);
		v.zoom(1, { seconds: 20, offset: 0 });
		expect(v.secondsAt(60)).toBeCloseTo(30);
	});
	test("fitSong goes back to the whole song; the choice is remembered in this browser", () => {
		const v = view();
		v.zoom(1, v.anchorAt(0));
		expect(localStorage.getItem(ZOOM_KEY)).toBe("6");
		v.fitSong();
		expect(v.window).toBeNull();
		expect(localStorage.getItem(ZOOM_KEY)).toBe("fit");
		localStorage.setItem(ZOOM_KEY, "40");
		const again = view();
		again.load();
		expect(again.pxPerSecond).toBe(40);
		expect(again.window).toEqual({ start: 0, end: 20 });
	});
	test("a pan by hand moves the view, kept inside the song, and stops the following", () => {
		const v = view();
		v.zoom(1, { seconds: 0, offset: 0 }); // 6 px/s: 133.3 s in view
		v.pan(150, 0);
		expect(v.window!.end).toBe(200);
		expect(v.following).toBe(false);
		v.panBy(-50, 0);
		expect(v.window!.start).toBeCloseTo(200 - 800 / 6 - 50);
	});
	test("follows the playhead, but not while the listener's hand is on the scroll", () => {
		const v = view();
		for (let i = 0; i < 4; i++) v.zoom(1, { seconds: 0, offset: 0 }); // 20.25 px/s: 39.5 s in view
		v.follow(60, 0);
		expect(v.window!.start).toBeCloseTo(60 - 80 / 20.25);
		v.pan(0, 1000);
		v.follow(120, 1500); // held: stays
		expect(v.window!.start).toBe(0);
		v.follow(120, 5000); // let go, but scrolled away from the playhead: still stays
		expect(v.window!.start).toBe(0);
		v.follow(10, 5100); // the playhead in view again: following once more
		expect(v.following).toBe(true);
	});
	test("at fit there is nothing to follow", () => {
		const v = view();
		v.follow(150, 0);
		expect(v.window).toBeNull();
	});
});
