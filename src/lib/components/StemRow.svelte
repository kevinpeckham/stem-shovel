<script lang="ts">
	import MidiRoll from "#lib/components/MidiRoll.svelte";
	import type { MidiSummary } from "#lib/audio/midi.js";
	import { FADER_MAX, type StemEngine } from "#lib/audio/engine.svelte.js";
	import type { StemState } from "#lib/audio/types.js";
	import { stemWaves } from "#lib/audio/stemWaves.svelte.js";
	import { formatTime } from "#lib/utils/formatTime.js";
	import type { Snippet } from "svelte";
	import Waveform from "#lib/components/Waveform.svelte";
	import Knob from "#lib/components/Knob.svelte";
	import LevelMeter from "#lib/components/LevelMeter.svelte";
	import { stemTintHex } from "#lib/constants/stemTints.js";

	interface Props {
		i?: number;
		stem: StemState;
		engine: StemEngine;
		/** Row actions, rendered after the waveform (see StemPlayer's `stemMenu`). */
		menu?: Snippet<[StemState]>;
		/** Small marks beside the name (a "midi" chip when the stem has a MIDI file). */
		badge?: Snippet<[StemState]>;
		/** A short mark after the name with its explanation on hover (StemPlayer: a stem at another sample rate than the others). */
		note?: { text: string; title: string } | null;
		/** When given, a piano roll of the stem's MIDI file replaces the waveform. */
		roll?: MidiSummary | null;
		/** Where the MIDI file's 0 sits in the song, in seconds: the song's `startAt` (MidiRoll's `offset`). */
		rollOffset?: number;
		/** Ctrl / ⌘-click or right-click on the waveform or roll, with the position in seconds. */
		oncontext?: (stem: StemState, seconds: number, x: number, y: number) => void;
		/** A grip before the name, for reordering (StemPlayer draws it when the rows can be reordered). */
		handle?: Snippet<[StemState]>;
		/** This row is the one being dragged. */
		dragging?: boolean;
		/** Zoomed in (docs/stem-engine.md "Zoom"): the seconds the lane shows (StemPlayer's TimeView); null is the whole song. */
		view?: { start: number; end: number } | null;
	}

	let {
		i,
		stem,
		engine,
		menu,
		badge,
		note = null,
		roll = null,
		rollOffset = 0,
		oncontext,
		handle,
		dragging = false,
		view = null,
	}: Props = $props();
	const context = (f: number, x: number, y: number) => oncontext?.(stem, f * engine.duration, x, y);

	// Audible right now? Mirrors the engine's effective-gain rule for the visuals.
	const silenced = $derived(stem.muted || (engine.anySolo && !stem.soloed));
	const progress = $derived(engine.duration > 0 ? engine.position / engine.duration : 0);
	const span = $derived(engine.duration > 0 ? stem.duration / engine.duration : 1);
	/** The selection (engine.loop) as fractions of the song, for the band over the bars. */
	const range = $derived(
		engine.loop && engine.duration > 0
			? { from: engine.loop.start / engine.duration, to: engine.loop.end / engine.duration }
			: null,
	);
	/** The view as fractions of the song, as the waveform and the roll take it. */
	const viewFractions = $derived(
		view && engine.duration > 0
			? { from: view.start / engine.duration, to: view.end / engine.duration }
			: null,
	);
	/** The decoded audio for a zoomed waveform's detail; none when streamed (the peaks draw it, coarser). */
	const buffer = $derived(viewFractions && stem.decoded ? engine.bufferOf(stem.id) : null);
	/**
	 * Zoomed with no decoded audio to draw from (a streamed stem): the rendition's detail peaks,
	 * fetched on the first ask (audio/stemWaves.svelte.ts), with the bins in the stem's whole length.
	 * Null at fit, for a stem decoded in memory, and until the file lands: the stored peaks draw then.
	 */
	const wave = $derived.by(() => {
		if (!viewFractions || buffer || engine.mode !== "streamed" || !stem.waveUrl) return null;
		const held = stemWaves.of(stem.waveUrl);
		return held ? { pairs: held.pairs, length: stem.duration * held.perSecond } : null;
	});
	/** A click on the row's timeline goes there and lets go of the selection (Kevin, 2026-12-08); its keys move the playhead and keep it. */
	const seekTo = (f: number, by: "click" | "key") =>
		engine.seek(f * engine.duration, { deselect: by === "click" });
	const selectRange = (from: number, to: number) =>
		engine.setLoop({ start: from * engine.duration, end: to * engine.duration });
	/** The row's tint (constants/stemTints.ts): the name and the waveform wear it; nothing else does, so it stays a hint. */
	const tint = $derived(stemTintHex(stem.tint));
	/** A level as the knob says it: dB, −∞ at the bottom (as the Studio's faders). */
	const levelText = (v: number) => (v <= 0 ? "−∞ dB" : `${Math.round(20 * Math.log10(v))} dB`);
	/** A pan as the knob says it: L 50, C, R 50 (as the Studio's tracks). */
	const panText = (v: number) =>
		v === 0 ? "C" : v < 0 ? `L ${Math.round(-v * 100)}` : `R ${Math.round(v * 100)}`;

	function onkeydown(e: KeyboardEvent): void {
		// Focus the row (or anything inside it except the fader and the pan) and press M / S.
		if (e.target instanceof HTMLInputElement) return;
		if (e.target instanceof Element && e.target.closest("[data-fader]")) return;
		if (e.key === "m") engine.toggleMute(stem.id);
		else if (e.key === "s") engine.toggleSolo(stem.id);
		else return;
		e.preventDefault();
	}
</script>

<!-- The row itself is never focused; M/S keydowns bubble up from its focusable
     children (buttons, fader, waveform), so the a11y rule doesn't apply here. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	class="
		grid
		grid-cols-1
		items-center
		gap-x-3
		gap-y-2
		border-b
		border-white/10
		py-3
		@4xl-grid-cols-[14rem_minmax(0,1fr)]
		w-full
		overflow-x-hidden
		relative {dragging ? 'opacity-50' : ''}
		"
	role="group"
	aria-label={stem.label}
	data-stem-row={stem.id}
	{onkeydown}
>
	<!-- Toolbar: the name, then the controls as the Studio's tracks have them (mute, solo, menu, fader, pan). -->
	<div class="w-full min-w-0">
		<!-- track name: min-w-0 and truncate on the text itself, so a long name clips instead of widening the row -->
		<div class="flex min-w-0 items-center gap-2 w-full">
			{#if handle}{@render handle(stem)}{/if}
			<span
				class="flex min-w-0 gap-1 text-14px font-500 text-blue-300 {silenced
					? 'opacity-60 text-slate-100'
					: ''}"
				style:color={tint && !silenced ? tint : undefined}
				title={stem.label}
			>
				{#if i !== undefined}<span class="shrink-0">{i + 1} -</span>{/if}
				<span class="min-w-0 truncate">{stem.label}</span>
			</span>
			{#if note}
				<span
					class="shrink-0 rounded border border-maximumYellow/50 px-1 text-10px leading-4 text-maximumYellow"
					title={note.title}
					aria-label={note.title}
				>
					{note.text}
				</span>
			{/if}
			<!-- in the line's flow, so a long name clips before the badge instead of running under it -->
			{#if badge}<div class="flex shrink-0 items-center">{@render badge(stem)}</div>{/if}
		</div>

		<!-- controls -->
		<div class="mt-1 flex w-full items-center gap-x-3">
			<div class="flex items-center gap-1">
				<button
					type="button"
					class="device-fader-button-sm"
					aria-pressed={stem.muted}
					aria-label="Mute {stem.label}"
					onclick={() => engine.toggleMute(stem.id)}
				>
					M
				</button>
				<button
					type="button"
					class="device-fader-button-sm"
					aria-pressed={stem.soloed}
					aria-label="Solo {stem.label}"
					onclick={() => engine.toggleSolo(stem.id)}
				>
					S
				</button>
				{#if menu}{@render menu(stem)}{/if}
			</div>
			<!-- The fader and the pan as knobs (Knob.svelte), so the meter fits on the same line (Kevin): the value
			     shows while a knob turns; a double-click returns the level to unity, the pan to center.
			     data-fader: the row's M/S keys leave the knobs alone. -->
			<div class="contents" data-fader>
				<Knob
					value={stem.gain}
					min={0}
					max={FADER_MAX}
					step={0.01}
					resetTo={1}
					size={22}
					label="{stem.label} level"
					title="Level (double-click for unity)"
					format={levelText}
					oninput={(v) => engine.setGain(stem.id, v)}
				/>
				<Knob
					value={stem.pan}
					min={-1}
					max={1}
					step={0.05}
					resetTo={0}
					bipolar
					size={22}
					label="{stem.label} pan"
					title="Pan (double-click for center)"
					format={panText}
					oninput={(v) => engine.setPan(stem.id, v)}
				/>
			</div>
			<!-- The level after the fader and pan, with a peak-hold mark and a clip light that sticks until clicked (docs/stem-engine.md, "Meters"). -->
			<LevelMeter
				class="min-w-16 flex-1"
				state={engine.levels[stem.id]}
				label={stem.label}
				onreset={() => engine.resetClips(stem.id)}
			/>
		</div>
	</div>

	<!-- waveform -->
	<div class="w-full max-w-full min-w-0 bg-blue-300/5 rounded">
		{#if roll}
			<MidiRoll
				notes={roll.notes}
				lowest={roll.lowest}
				highest={roll.highest}
				{progress}
				songDuration={engine.duration}
				offset={rollOffset}
				dimmed={silenced}
				label={stem.label}
				onseek={seekTo}
				oncontext={context}
				{range}
				view={viewFractions}
			/>
		{:else}
			<Waveform
				peaks={stem.peaks}
				{progress}
				{span}
				color={tint}
				dimmed={silenced || (!stem.decoded && !engine.lazy)}
				label={stem.label}
				onseek={seekTo}
				oncontext={context}
				{range}
				onrange={selectRange}
				onrangeend={() => engine.goToSelection()}
				view={viewFractions}
				{buffer}
				{wave}
			/>
		{/if}
	</div>
</div>
