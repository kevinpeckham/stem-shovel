<script lang="ts">
	import type { TimeView } from "#lib/audio/timeView.svelte.js";

	/**
	 * Where a zoomed stem player is in the song, and the handle to move it
	 * (docs/stem-engine.md "Zoom"): the whole song as a strip, a thumb as wide
	 * as the view, and a mark at the playhead. Drag the thumb, press beside it
	 * to center the view there, or use the keys. Nothing at fit. Under a
	 * finger (`media-touch:`) the strip is twice as tall. The player
	 * measures the lanes on the element around it (`time.width`).
	 */
	interface Props {
		time: TimeView;
		/** The playhead, seconds. */
		position: number;
	}

	let { time, position }: Props = $props();
	let drag: { pointerId: number; x: number; start: number } | null = null;

	const pct = (seconds: number) => (time.duration > 0 ? (seconds / time.duration) * 100 : 0);
	/** Seconds per pixel of the strip. */
	const perPx = (el: HTMLElement) => time.duration / (el.getBoundingClientRect().width || 1);

	function onpointerdown(e: PointerEvent): void {
		const w = time.window;
		if (!w || e.button !== 0) return;
		const strip = e.currentTarget as HTMLElement;
		e.preventDefault();
		if (!(e.target as HTMLElement).closest("[data-thumb]")) {
			// Beside the thumb: the view centered on the second pressed.
			const t = (e.clientX - strip.getBoundingClientRect().left) * perPx(strip);
			time.pan(t - (w.end - w.start) / 2);
		}
		strip.setPointerCapture?.(e.pointerId);
		drag = { pointerId: e.pointerId, x: e.clientX, start: time.window?.start ?? 0 };
	}
	function onpointermove(e: PointerEvent): void {
		if (!drag || e.pointerId !== drag.pointerId) return;
		const strip = (e.currentTarget as HTMLElement).closest("[role=slider]") as HTMLElement;
		time.pan(drag.start + (e.clientX - drag.x) * perPx(strip));
	}
	function onpointerup(e: PointerEvent): void {
		if (drag && e.pointerId === drag.pointerId) drag = null;
	}
	function onkeydown(e: KeyboardEvent): void {
		const w = time.window;
		if (!w) return;
		const span = w.end - w.start;
		const by: Record<string, number> = {
			ArrowLeft: -span / 10,
			ArrowRight: span / 10,
			PageUp: -span,
			PageDown: span,
			Home: -time.duration,
			End: time.duration,
		};
		if (!(e.key in by)) return;
		e.preventDefault();
		time.pan(w.start + by[e.key]!);
	}
</script>

{#if time.window}
	{@const w = time.window}
	<div
		class="relative h-3 w-full cursor-pointer touch-none media-touch:h-6 rounded-sm bg-white/10 outline-none focus-visible:ring-2 focus-visible:ring-playhead"
		role="slider"
		tabindex="0"
		aria-label="Scroll the stems' timeline"
		aria-orientation="horizontal"
		aria-valuemin="0"
		aria-valuemax="100"
		aria-valuenow={Math.round((w.start / Math.max(1e-9, time.duration - (w.end - w.start))) * 100)}
		title="Drag to scroll the zoomed waveforms (or swipe sideways over them)"
		{onpointerdown}
		{onpointermove}
		{onpointerup}
		onpointercancel={onpointerup}
		{onkeydown}
	>
		<div
			class="absolute inset-y-0 rounded-sm border border-blue-300/60 bg-blue-300/30 hover-bg-blue-300/45"
			style:left="{pct(w.start)}%"
			style:width="{pct(w.end - w.start)}%"
			data-thumb
		></div>
		<div
			class="pointer-events-none absolute inset-y-0 w-0.5 bg-accent"
			style:left="{pct(position)}%"
			data-playhead
		></div>
	</div>
{/if}
