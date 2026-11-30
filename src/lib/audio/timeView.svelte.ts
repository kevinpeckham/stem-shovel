import { MAX_PX_PER_SECOND, ZOOM_STEP } from "#lib/constants/timelineZoom.js";
import { followPlayhead } from "#lib/utils/followPlayhead.js";
import { stepZoom } from "#lib/utils/stepZoom.js";
import { viewWindow } from "#lib/utils/viewWindow.js";
import { zoomAnchor } from "#lib/utils/zoomAnchor.js";

/** The seconds a zoomed stem player's lanes show (TimeView.window); null is the whole song. */
export type TimeWindow = { start: number; end: number } | null;

/** The stem player's zoom in this browser: pixels per second, or "fit" (docs/stem-engine.md "Zoom"). */
export const ZOOM_KEY = "stemshovel.player.zoom";
/** How long a pan by hand holds the following off, ms. */
const HOLD_MS = 1200;

/**
 * The stem player's time axis (docs/stem-engine.md "Zoom"): every lane on
 * the rows' axis (the stems' waveforms and rolls, the sections and change
 * lanes, the comments row) shows the same seconds, `window`, from its own
 * left edge to its right. Null is fit, the whole song, as the player always
 * was. Zoom is Dawn's (pixels per second, 1.5 a button step, 400 at most,
 * remembered per browser), with fit as its least; the view moves by
 * `start` (the scroll strip, a sideways swipe) instead of a scrolling
 * container, so the rows keep their layout. `width` is the lanes' width
 * in CSS pixels, measured by the player.
 */
export class TimeView {
	/** The zoom asked for; null is fit. One that would show the whole song is fit too (`window` null). */
	pxPerSecond = $state<number | null>(null);
	/** The first second in view, as asked; `window` keeps it inside the song. */
	start = $state(0);
	width = $state(0);
	/** The view keeps the playhead in view (off once the listener scrolls away, until it is back in view). */
	following = $state(true);
	#heldUntil = 0;
	#duration: () => number;

	constructor(duration: () => number) {
		this.#duration = duration;
	}

	get duration(): number {
		return this.#duration();
	}
	/** The pixels per second that show the whole song; null until the lanes are measured and the song known. */
	get fit(): number | null {
		const d = this.duration;
		return this.width > 0 && d > 0 ? this.width / d : null;
	}
	/** The seconds in view, or null at fit. */
	get window(): TimeWindow {
		return viewWindow(this.start, this.pxPerSecond, this.width, this.duration);
	}
	/** The zoom in effect: the asked one when zoomed, else fit. */
	get scale(): number | null {
		return this.window ? this.pxPerSecond : this.fit;
	}
	get canZoomIn(): boolean {
		const s = this.scale;
		return s !== null && s < MAX_PX_PER_SECOND;
	}
	get canZoomOut(): boolean {
		return this.window !== null;
	}

	/** The second at `offset` pixels into a lane. */
	secondsAt(offset: number): number {
		const w = this.window;
		const s = this.scale;
		if (!s) return 0;
		return (w?.start ?? 0) + offset / s;
	}
	/** What a zoom button keeps still: the playhead where it is when it is in view, else the view's middle. */
	anchorAt(position: number): { seconds: number; offset: number } {
		const w = this.window;
		const s = this.scale ?? 0;
		if (!w) return { seconds: position, offset: position * s };
		if (position >= w.start && position <= w.end)
			return { seconds: position, offset: (position - w.start) * s };
		return { seconds: (w.start + w.end) / 2, offset: this.width / 2 };
	}

	/** `steps` of `factor` in (positive) or out, keeping `anchor` (a second and its pixel in the lane) still; fit is the least. */
	zoom(steps: number, anchor = { seconds: 0, offset: 0 }, factor = ZOOM_STEP): void {
		const fit = this.fit;
		const current = this.scale;
		if (fit === null || current === null) return;
		const next = stepZoom(current, steps, factor, fit, MAX_PX_PER_SECOND);
		if (next <= fit * (1 + 1e-9)) {
			this.fitSong();
			return;
		}
		this.pxPerSecond = next;
		this.start = this.#clamped(zoomAnchor(anchor.seconds, anchor.offset, next) / next);
		this.#save();
	}
	/** Back to the whole song. */
	fitSong(): void {
		this.pxPerSecond = null;
		this.start = 0;
		this.#save();
	}
	/** The listener moved the view: it goes there, and the following waits for them. */
	pan(start: number, now = performance.now()): void {
		this.hold(now);
		this.start = this.#clamped(start);
	}
	panBy(seconds: number, now = performance.now()): void {
		this.pan((this.window?.start ?? 0) + seconds, now);
	}
	/** The listener's hand is on the view (a pan, a wheel zoom at the pointer): no following for a moment, nor after until the playhead is back in view. */
	hold(now = performance.now()): void {
		this.#heldUntil = now + HOLD_MS;
		this.following = false;
	}
	/** Keep the playhead (`position`, seconds) in view (utils/followPlayhead.ts). */
	follow(position: number, now = performance.now()): void {
		const w = this.window;
		if (!w) return;
		const next = followPlayhead(position, w, this.width, {
			following: this.following,
			held: now < this.#heldUntil,
		});
		if (next.following !== this.following) this.following = next.following;
		if (next.start !== null) this.start = this.#clamped(next.start);
	}

	/** The zoom remembered in this browser (read after hydration, so the server's fit matches the first render). */
	load(): void {
		try {
			const n = Number(localStorage.getItem(ZOOM_KEY));
			if (Number.isFinite(n) && n > 0) this.pxPerSecond = Math.min(MAX_PX_PER_SECOND, n);
		} catch {
			// no storage: fit
		}
	}
	#save(): void {
		try {
			localStorage.setItem(
				ZOOM_KEY,
				this.pxPerSecond === null ? "fit" : String(Math.round(this.pxPerSecond)),
			);
		} catch {
			// no storage: the zoom lasts for this page
		}
	}
	#clamped(start: number): number {
		return viewWindow(start, this.pxPerSecond, this.width, this.duration)?.start ?? 0;
	}
}
