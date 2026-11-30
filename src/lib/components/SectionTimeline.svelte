<script lang="ts">
	import type { StemEngine } from "#lib/audio/engine.svelte.js";
	import { barGrid, formatBarSpan, formatPosition, type BarGrid } from "#lib/audio/measures.js";
	import { readoutMode } from "#lib/audio/readout.svelte.js";
	import { type SongChange } from "#lib/val/SongChangeSchema.js";
	import { formatSongChange } from "#lib/utils/formatSongChange.js";
	import { sectionLabels } from "#lib/utils/sectionLabels.js";
	import { timelineKinds } from "#lib/utils/timelineKinds.js";
	import type { SongSection } from "#lib/val/SongSectionSchema.js";

	interface Props {
		engine: StemEngine;
		/** Sorted by start; the parent hides this row when both are empty. */
		sections: SongSection[];
		/** Tempo / key / time signature changes, sorted by start: markers above the blocks. */
		changes?: SongChange[];
		/** Bar 1 and the song's end, drawn as lines through the blocks. */
		startAt?: number | null;
		endAt?: number | null;
		/** The player's bar grid (songGrid: the chart's timing map's when the song follows it); without one, the changes' own. */
		grid?: BarGrid | null;
		fps?: number;
		/** Zoomed in (docs/stem-engine.md "Zoom"): the seconds the lanes show (StemPlayer's TimeView); null is the whole song. */
		view?: { start: number; end: number } | null;
	}

	let {
		engine,
		sections,
		changes = [],
		startAt = null,
		endAt = null,
		grid,
		fps = 25,
		view = null,
	}: Props = $props();
	let ctx = $derived({ fps, grid: grid === undefined ? barGrid(changes, startAt) : grid });
	const at = (seconds: number) => formatPosition(readoutMode(!!ctx.grid), seconds, ctx);

	// Each block runs from its start to the next start (the last to the end).
	// Laid out on the same grid as a stem row so the blocks sit over the waveforms.
	let duration = $derived(
		Math.max(
			engine.duration,
			sections.at(-1)?.start ?? 0,
			changes.at(-1)?.start ?? 0,
			endAt ?? 0,
			1,
		),
	);
	/** A second as a percentage of the lanes' width, and a stretch's width: of the whole song, or of the seconds in view when zoomed (outside it, past 0..100, clipped). */
	const pos = (t: number) =>
		view ? ((t - view.start) / (view.end - view.start)) * 100 : (t / duration) * 100;
	const len = (from: number, to: number) =>
		((to - from) / (view ? view.end - view.start : duration)) * 100;
	// Lanes for the kinds that actually change (timelineKinds); each marker runs to the next of its kind.
	const LANE_REM = 0.875;
	let lanes = $derived(
		timelineKinds(changes)
			.map((kind) => {
				const of = changes.filter((c) => c.kind === kind);
				return {
					kind,
					markers: of.map((c, i) => ({ ...c, end: of[i + 1]?.start ?? duration })),
				};
			})
			.filter((l) => l.markers.length > 0),
	);
	// What is in force at the playhead, one per kind, in the order tempo · key · meter.
	let current = $derived(
		timelineKinds(changes)
			.map((kind) => changes.findLast((c) => c.kind === kind && engine.position >= c.start))
			.filter((c) => c !== undefined),
	);
	// Each block's short label (sectionLabels: "V1", "Ch2", "GS"), shown where the name would not fit.
	let labels = $derived(sectionLabels(sections));
	let blocks = $derived(
		sections.map((s, i) => {
			const end = sections[i + 1]?.start ?? duration;
			return {
				...s,
				label: labels[i],
				end,
				left: pos(s.start),
				width: Math.max(0, len(s.start, end)),
			};
		}),
	);
	let currentIndex = $derived(blocks.findLastIndex((b) => engine.position >= b.start) ?? -1);
	/** The block that is the selection (engine.loop), if one is. */
	const isSelected = (b: { start: number; end: number }) =>
		!!engine.loop &&
		Math.abs(engine.loop.start - b.start) < 1e-6 &&
		Math.abs(engine.loop.end - b.end) < 1e-6;
	/** A click selects the section (the loop's stretch, highlighted on every row) and goes to its start; a click on the selected one clears it (docs/stem-engine.md, "Loop"). */
	function pick(b: { start: number; end: number }) {
		if (isSelected(b)) {
			engine.setLoop(null);
			return;
		}
		engine.setLoop({ start: b.start, end: Math.min(b.end, engine.duration || b.end) });
		engine.seek(b.start);
	}
	/** A block's tooltip: its name, its span (in bars on a grid), and what a click does. */
	const blockTitle = (b: { name: string; start: number; end: number }) =>
		`${b.name} · ${ctx.grid ? formatBarSpan(ctx.grid, b.start, b.end) : `${at(b.start)} – ${at(b.end)}`}${
			isSelected(b) ? " · selected (click again to clear)" : " · click to select and go there"
		}`;
	/** A block's colors: lit at the playhead, ringed when it is the selection. */
	const blockTone = (b: { start: number; end: number }, i: number) =>
		`${
			i === currentIndex
				? "border-accent bg-accent/20 text-neutral-100"
				: "border-white/15 bg-white/10 opacity-90 hover-bg-white/10 hover-text-neutral-100"
		} ${isSelected(b) ? "ring-1 ring-accent bg-accent/30 opacity-100" : ""}`;
	/** A marker's colors: lit when it is the change in force at the playhead. */
	const markerTone = (m: SongChange) =>
		current.some((c) => c.kind === m.kind && c.start === m.start)
			? "border-accent text-neutral-100"
			: "border-white/30 hover-text-neutral-100";
	/** A song that moves through keys gets the word "keys:" under the section name, a label for the key lane (Kevin: the word, not a list; the lane is the list). */
	let severalKeys = $derived(changes.filter((c) => c.kind === "key").length >= 2);
</script>

<!-- On the stem rows' grid (StemRow.svelte): one column until the player's container reaches @4xl, then the 14rem toolbar column beside the lanes. -->
<div
	class="grid grid-cols-1 items-center gap-x-3 gap-y-2 border-b border-white/10 py-2 @4xl-grid-cols-[14rem_minmax(0,1fr)] leading-none"
	role="group"
	aria-label="Song sections"
>
	<!-- <div class="font-500 mb-2 opacity-90">Current Section:</div> -->
	<div class="grid gap-1 w-full text-14px opacity-95 leading-snug">
		<!-- in the rows' order: the lanes (keys among them) sit above the section blocks -->
		{#if severalKeys}
			<div class="text-13px opacity-80">keys:</div>
		{/if}
		{#if currentIndex >= 0}
			<div class="flex gap-2">
				<div class="opacity-80">section:</div>
				<div class="truncate max-w-fit font-600 text 15px">{blocks[currentIndex].name}</div>
			</div>
		{/if}
	</div>

	<div
		class="relative min-w-0 gap-y-1 text-10px {view ? 'overflow-hidden' : ''}"
		style:padding-top="{lanes.length * LANE_REM}rem"
	>
		{#each lanes as lane, li (lane.kind)}
			<!-- one lane per kind; each marker runs to the next marker of its kind, so its label clips instead of colliding; a click jumps to where it begins (Kevin: the keys as they lie on the timeline, each a place to go) -->
			{#each lane.markers as m (m.start)}
				<button
					type="button"
					class="absolute h-3.5 overflow-hidden border-l pl-1 text-left font-mono leading-3.5 whitespace-nowrap transition-colors disabled-cursor-default {markerTone(
						m,
					)}"
					style:top="{li * LANE_REM}rem"
					style:left="{pos(m.start)}%"
					style:width="calc({len(m.start, m.end)}% - 1px)"
					title="{formatSongChange(m)} from {at(m.start)} · jump there"
					disabled={engine.status !== "ready"}
					onclick={() => engine.seek(m.start)}
				>
					{formatSongChange(m)}
				</button>
			{/each}
		{/each}
		<div class="relative h-6 mt-1" role="tablist" aria-label="Jump to section">
			{#if startAt !== null && startAt > 0}
				<span
					class="pointer-events-none absolute top-0 z-10 h-full border-l border-dashed border-green-300/80"
					style:left="{pos(startAt)}%"
					title="Start (bar 1) · {at(startAt)}"
				></span>
			{/if}
			{#if endAt !== null && endAt > 0}
				<span
					class="pointer-events-none absolute top-0 z-10 h-full border-l border-dashed border-green-300/80"
					style:left="{pos(endAt)}%"
					title="End · {at(endAt)}"
				></span>
			{/if}
			{#each blocks as b, i (b.start)}
				<button
					type="button"
					role="tab"
					aria-selected={i === currentIndex}
					class="absolute top-0 h-full overflow-hidden rounded pl-4px [container-type:inline-size] text-left text-11px leading-tight whitespace-nowrap transition-colors disabled-cursor-default {blockTone(
						b,
						i,
					)}"
					data-selected={isSelected(b) || undefined}
					style:left="{b.left}%"
					style:width="calc({b.width}% - 2px)"
					aria-label={b.name}
					title={blockTitle(b)}
					disabled={engine.status !== "ready"}
					onclick={() => pick(b)}
				>
					<!-- the abbreviation fits where a name would not; the block is its own container, so from 7rem wide the full name shows instead (the name is also the tooltip) -->
					<span class="@[7rem]-hidden" aria-hidden="true">{b.label}</span>
					<span class="hidden @[7rem]-inline">{b.name}</span>
				</button>
			{/each}
		</div>
	</div>
</div>
