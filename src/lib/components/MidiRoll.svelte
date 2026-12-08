<script lang="ts">
	import type { MidiNote } from "#lib/audio/midi.js";
	import { rollNoteSpan } from "#lib/utils/rollNoteSpan.js";
	import type { Attachment } from "svelte/attachments";
	import { songToView } from "#lib/utils/songToView.js";
	import { viewToSong } from "#lib/utils/viewToSong.js";

	/**
	 * A piano roll in the waveform's place: the same size, progress, seek and
	 * keyboard behavior as Waveform.svelte, drawing the stem's MIDI notes
	 * (x = time on the song's scale, y = pitch) instead of peaks.
	 */
	interface Props {
		notes: MidiNote[];
		lowest: number;
		highest: number;
		/** Playhead position as a fraction of the full song length (0..1). */
		progress: number;
		/** Seconds of song per full width, so the notes sit under the waveform's time scale. */
		songDuration: number;
		/** Where the file's 0 sits on that scale, in seconds: the song's `startAt` (a DAW exports from bar 1; the recording may carry a count-in before it). */
		offset?: number;
		dimmed?: boolean;
		label: string;
		/** Go to a fraction of the song, and how it was asked: a click on the lane (which also lets go of a selection, the stem player's rows) or one of its keys (the arrows, Home, End). */
		onseek?: (fraction: number, by: "click" | "key") => void;
		/** Ctrl / ⌘-click or right-click: a menu for this position instead of a seek. */
		oncontext?: (fraction: number, x: number, y: number) => void;
		/** The selected stretch, as fractions of the full song (the loop), drawn over the notes. */
		range?: { from: number; to: number } | null;
		/** Zoomed in (docs/stem-engine.md "Zoom"): the stretch of the song the lane shows, as fractions of it. */
		view?: { from: number; to: number } | null;
	}

	let {
		notes,
		lowest,
		highest,
		progress,
		songDuration,
		offset = 0,
		dimmed = false,
		label,
		onseek,
		oncontext,
		range = null,
		view = null,
	}: Props = $props();

	let width = $state(0);
	let height = $state(0);

	const roll: Attachment<HTMLCanvasElement> = (canvas) => {
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		// why $effect: the redraw inside the canvas attachment: tracks the notes, the range and the size, then draws (canvas)
		$effect(() => {
			if (width === 0 || height === 0) return;
			// Zoomed, the lane is the view's seconds, and the file's 0 sits that much further left.
			const from = view ? view.from : 0;
			const seconds = songDuration * (view ? view.to - view.from : 1);
			draw(
				canvas,
				ctx,
				notes,
				lowest,
				highest,
				seconds,
				offset - from * songDuration,
				dimmed,
				width,
				height,
			);
		});
	};

	function draw(
		el: HTMLCanvasElement,
		ctx: CanvasRenderingContext2D,
		data: MidiNote[],
		lo: number,
		hi: number,
		seconds: number,
		from: number,
		_dim: boolean,
		w: number,
		h: number,
	): void {
		const dpr = window.devicePixelRatio || 1;
		el.width = Math.round(w * dpr);
		el.height = Math.round(h * dpr);
		ctx.scale(dpr, dpr);
		ctx.clearRect(0, 0, w, h);
		ctx.fillStyle = getComputedStyle(el).color;
		// At least an octave of range so a one-note file does not fill the height.
		const span = Math.max(12, hi - lo + 1);
		const base = hi - lo + 1 < 12 ? Math.floor((lo + hi) / 2) - 6 : lo;
		const rowH = h / span;
		for (const n of data) {
			const y = h - (n.pitch - base + 1) * rowH;
			const { x, width: wide } = rollNoteSpan(n, from, seconds, w);
			ctx.globalAlpha = 0.4 + 0.6 * (n.velocity / 127);
			ctx.fillRect(x, y + 0.5, wide, Math.max(1, rowH - 1));
		}
		ctx.globalAlpha = 1;
	}

	/** The song's fraction under the pointer (through the view when zoomed). */
	function fractionAt(e: MouseEvent): number {
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		return viewToSong(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)), view);
	}

	function seekFromPointer(e: MouseEvent): void {
		if ((e.ctrlKey || e.metaKey) && oncontext) {
			e.preventDefault();
			oncontext(fractionAt(e), e.clientX, e.clientY);
			return;
		}
		onseek?.(fractionAt(e), "click");
	}

	function onkeydown(e: KeyboardEvent): void {
		const step = 0.02;
		if (e.key === "ArrowLeft") onseek?.(Math.max(0, progress - step), "key");
		else if (e.key === "ArrowRight") onseek?.(Math.min(1, progress + step), "key");
		else if (e.key === "Home") onseek?.(0, "key");
		else if (e.key === "End") onseek?.(1, "key");
		else return;
		e.preventDefault();
	}
</script>

<div
	class="relative h-14 w-full cursor-pointer select-none rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-playhead {view
		? 'overflow-hidden'
		: ''}"
	role="slider"
	tabindex="0"
	aria-label="{label} MIDI notes"
	aria-valuemin="0"
	aria-valuemax="100"
	aria-valuenow={Math.round(progress * 100)}
	data-midi-roll
	bind:clientWidth={width}
	bind:clientHeight={height}
	onclick={seekFromPointer}
	oncontextmenu={(e) => {
		if (!oncontext) return;
		e.preventDefault();
		oncontext(fractionAt(e), e.clientX, e.clientY);
	}}
	{onkeydown}
>
	<canvas
		{@attach roll}
		class="absolute inset-0 h-full w-full text-blue-300 {dimmed ? 'opacity-30' : 'opacity-90'}"
	></canvas>
	{#if range && range.to > range.from}
		<div
			class="pointer-events-none absolute inset-y-0 border-x border-accent/70 bg-accent/15"
			style:left="{songToView(range.from, view) * 100}%"
			style:width="{(songToView(range.to, view) - songToView(range.from, view)) * 100}%"
			data-range
		></div>
	{/if}
	<div
		class="pointer-events-none absolute inset-y-0 w-0.5 bg-accent"
		style:left="{songToView(progress, view) * 100}%"
	></div>
</div>
