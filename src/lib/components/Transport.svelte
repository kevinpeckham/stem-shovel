<script lang="ts">
	import LevelMeter from "#lib/components/LevelMeter.svelte";
	import type { StemEngine } from "#lib/audio/engine.svelte.js";
	import { type BarGrid, formatPosition, widestPosition } from "#lib/audio/measures.js";
	import { cycleReadoutMode, readoutMode } from "#lib/audio/readout.svelte.js";
	import { POSITION_MODE_LABELS, type PositionMode } from "#lib/constants/positionModes.js";
	import { isTextEntry } from "#lib/utils/isTextEntry.js";
	import { type SongChange } from "#lib/val/SongChangeSchema.js";
	import { COUNT_IN_CHOICES, type StemClick } from "#lib/audio/stemClick.svelte.js";
	import Knob from "#lib/components/Knob.svelte";
	import ComboBox from "#lib/components/ComboBox.svelte";
	import TransportChangeMenu from "#lib/components/TransportChangeMenu.svelte";
	import type { SongChanges } from "#lib/state/songChanges.svelte.js";

	interface Props {
		engine: StemEngine;
		/** When the song has a tempo and a meter, the readout can show bars instead of time. */
		grid?: BarGrid | null;
		/** Song end for the total (null = the last stem). */
		endAt?: number | null;
		/** Frame rate for the timecode readout. */
		fps?: number;
		changes?: SongChange[];
		/** Space and Home from anywhere on the page. Off while another player on the page has them (the home page gives them to the demo in view). */
		keyboard?: boolean;
		/** The click in time with the stems (stemClick.svelte.ts); its button shows only with a grid (a tempo and a time signature). */
		click?: StemClick | null;
		/** The song's tempo, key and time signature rows, for who may edit them: the three readouts then open their changes to edit. Null (a listener, a demo) leaves them as text. */
		editor?: SongChanges | null;
	}

	let {
		engine,
		grid = null,
		endAt = null,
		fps = 25,
		changes = [],
		keyboard = true,
		click = null,
		editor = null,
	}: Props = $props();
	const playhead = () => engine.position;
	const clickLevelText = (v: number) => `${Math.round(v * 100)}%`;
	const COUNT_IN_OPTIONS = COUNT_IN_CHOICES.map((n) => ({
		value: String(n),
		label: n === 0 ? "No count-in" : n === 1 ? "1 bar count-in" : `${n} bars count-in`,
	}));

	// The readout format is shared with tooltips and the settings rows (#lib/audio/readout).
	let ctx = $derived({ fps, grid });
	let mode = $derived(readoutMode(!!grid));
	/** The readout: the position, or during a count-in the bar (negative, before the entry) and beat being counted. */
	let now = $derived(
		click?.countingIn && click.beat
			? `${click.beat.bar} | ${click.beat.beat}`
			: formatPosition(mode, engine.position, ctx),
	);
	let total = $derived(formatPosition(mode, endAt ?? engine.duration, ctx));
	/**
	 * The room the readout keeps: its widest text on this song. As wide as its text, it grew a digit at
	 * bar 10 and the Master fader beside it dropped to a second line, moving every row below 50 px.
	 */
	let widest = $derived(widestPosition(mode, Math.max(endAt ?? 0, engine.duration), ctx));
	// The other mode, when the song can count bars; timecode alone otherwise.
	let nextMode = $derived(
		POSITION_MODE_LABELS[(grid && mode === "timecode" ? "bars" : "timecode") as PositionMode],
	);

	// The tempo, key and meter in force at the playhead (the last change at or
	// before it; the first change when the playhead is ahead of them all).
	const inForce = (kind: SongChange["kind"]) => {
		const of = changes.filter((c) => c.kind === kind);
		return of.findLast((c) => engine.position >= c.start) ?? of[0];
	};
	let key = $derived(inForce("key")?.value ?? "");
	let tempo = $derived(inForce("tempo") ? `${inForce("tempo")?.value} bpm` : "");
	let meter = $derived(inForce("meter")?.value ?? "");

	// The Play button. On a lazy player (the home page's demo: the song loads when it is reached
	// for) it is offered before anything is loaded; pressed then, it shows the song is on its way.
	let playLabel = $derived(engine.playing ? "Pause" : engine.playWanted ? "Loading…" : "Play");
	let playIcon = $derived(
		engine.playing
			? "i-ph-pause-fill"
			: engine.playWanted
				? "i-ph-circle-notch animate-spin"
				: "i-ph-play-fill",
	);
	let playTitle = $derived.by(() => {
		if (engine.status === "ready") return undefined;
		if (!engine.lazy) return "Decoding…";
		return engine.playWanted ? "Loading the song: it plays when it is in" : undefined;
	});

	// Space toggles, Home rewinds, from anywhere except text entry (see #lib/keys).
	// A focused button therefore does NOT activate on Space (Enter still does, and
	// M / S remain the row shortcuts); preventing the keydown default is what
	// stops the browser from firing the button's click on keyup.
	function onwindowkeydown(e: KeyboardEvent): void {
		if (!keyboard || e.metaKey || e.ctrlKey || e.altKey || isTextEntry(e.target)) return;
		if (e.key === " ") {
			e.preventDefault();
			if (!e.repeat) engine.toggle();
		} else if (e.key === "Home") {
			e.preventDefault();
			engine.seek(0);
		} else if (e.key === "l" || e.key === "L") {
			// Loop, as in Dawn.
			e.preventDefault();
			if (!e.repeat) engine.toggleLooping();
		} else if (e.key === "Escape" && engine.loop) {
			engine.setLoop(null);
		}
	}

	/** Belt and braces: some browsers activate buttons on Space keyup. */
	function onwindowkeyup(e: KeyboardEvent): void {
		if (keyboard && e.key === " " && !isTextEntry(e.target)) e.preventDefault();
	}
</script>

<svelte:window onkeydown={onwindowkeydown} onkeyup={onwindowkeyup} />

<div class="flex flex-wrap items-center gap-4">
	<button
		type="button"
		class="grid h-10 w-10 place-items-center rounded-lg border border-white/15 bg-white/5 text-neutral-100 transition-all hover-bg-white/10 hover-text-accent active:scale-95 disabled:(opacity-40 cursor-wait)"
		aria-label="Go to beginning"
		title="Go to beginning (Home)"
		disabled={engine.status !== "ready"}
		onclick={() => engine.seek(0)}
	>
		<span class="i-ph-skip-back-fill text-20px" aria-hidden="true"></span>
	</button>
	<button
		type="button"
		class="grid h-10 w-10 place-items-center rounded-lg bg-accent text-oxford transition-all hover:shadow-lg hover:shadow-maximumYellow/30 active:scale-95 disabled:(opacity-40 cursor-wait)"
		aria-label={playLabel}
		aria-busy={engine.playWanted}
		title={playTitle}
		disabled={engine.status !== "ready" && !engine.lazy}
		onclick={() => engine.toggle()}
	>
		<span class="{playIcon} text-24px" aria-hidden="true"></span>
	</button>

	<!-- Loop the selection (a section, or a drag across a waveform), or the whole song when nothing is selected (docs/stem-engine.md, "Loop"). -->
	<button
		type="button"
		class="grid h-10 w-10 place-items-center rounded-lg border transition-all active:scale-95 disabled:(opacity-40 cursor-wait) {engine.looping
			? 'border-accent bg-accent/20 text-accent'
			: 'border-white/15 bg-white/5 text-neutral-100 hover-bg-white/10 hover-text-accent'}"
		aria-label="Loop"
		aria-pressed={engine.looping}
		title={
			engine.loop
				? `Loop the selection (L)${engine.looping ? ": on" : ""} · Escape, or a click on a row, clears the selection`
				: `Loop the whole song (L)${engine.looping ? ": on" : ""} · select a section, or drag across a waveform, to loop part of it`
		}
		disabled={engine.status !== "ready"}
		onclick={() => engine.toggleLooping()}
	>
		<span class="i-ph-repeat text-20px" aria-hidden="true"></span>
	</button>

	<div class="bg-black/40 px-3 py-2 rounded-md leading-none flex gap-4">
		<!-- position readout -->
		<!-- before: the widest text, unseen and of no height, so the button is never narrower than it. -->
		<button
			type="button"
			class="cursor-pointer text-left tabular-nums hover-text-accent h-auto text-28px before:(invisible block h-0 overflow-hidden content-[attr(data-widest)])"
			data-widest={widest}
			title="{POSITION_MODE_LABELS[mode]} — click for {nextMode}{grid
				? ''
				: ' (bars need a tempo and a time signature in song settings)'}"
			aria-label="Readout format: {POSITION_MODE_LABELS[mode]}"
			onclick={() => cycleReadoutMode(!!grid)}
		>
			{now}
			<!-- <span class="opacity-60 text-12px">{total}</span> -->
		</button>

		<!-- metadata -->
		<div class="opacity-85 text-12px grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
			{#if editor}
				<!-- Each readout opens its kind's changes to edit (TransportChangeMenu), for who may edit the song. -->
				<div class="col-span-2">
					<TransportChangeMenu kind="key" label={key} changes={editor} at={playhead} />
				</div>
				<div><TransportChangeMenu kind="tempo" label={tempo} changes={editor} at={playhead} /></div>
				<div><TransportChangeMenu kind="meter" label={meter} changes={editor} at={playhead} /></div>
			{:else}
				<div class="col-span-2">{key}</div>
				<div>{tempo}</div>
				<div>{meter}</div>
			{/if}
		</div>
	</div>

	{#if click && grid}
		<!-- The click: a metronome on the stems' own clock (docs/stem-engine.md, "The click"); the level turns beside it while it is on. -->
		<div class="flex items-center gap-2" data-stem-click>
			<button
				type="button"
				class="grid h-10 w-10 place-items-center rounded-lg border transition-all active:scale-95 {click.on
					? 'border-accent bg-accent/20 text-accent'
					: 'border-white/15 bg-white/5 text-neutral-100 hover-bg-white/10 hover-text-accent'}"
				aria-label="Click"
				aria-pressed={click.on}
				title={
					click.on
						? "Click: on, in time with the stems (click to turn off)"
						: "Click: a metronome in time with the song's tempo and time signature"
				}
				onclick={() => click.toggle()}
			>
				<span
					class="i-ph-metronome text-20px {click.countingIn ? 'animate-pulse' : ''}"
					aria-hidden="true"
				></span>
			</button>
			{#if click.on}
				<Knob
					value={click.level}
					min={0}
					max={1}
					step={0.01}
					resetTo={0.6}
					size={22}
					label="Click level"
					title="Click level"
					format={clickLevelText}
					oninput={(v) => click.setLevel(v)}
				/>
				<!-- The count-in: bars of click before the stems start, when Play is pressed with the click on. -->
				<ComboBox
					ariaLabel="Count-in"
					options={COUNT_IN_OPTIONS}
					value={String(click.countIn)}
					onchange={(v) => click.setCountIn(Number(v))}
					clearDefaultButtonClasses
					buttonClasses="flex h-8 items-center gap-1 rounded border border-white/15 bg-white/5 px-2 text-12px hover-bg-white/10"
					popoverClasses="text-12px"
				/>
			{/if}
		</div>
	{/if}

	<div class="ml-auto grid gap-1">
		<label class="flex items-center gap-2 text-sm text-dim">
			Master
			<input
				type="range"
				class="w-32 accent-blue-300"
				min="0"
				max="1"
				step="0.01"
				value={engine.master}
				oninput={(e) => engine.setMaster(e.currentTarget.valueAsNumber)}
			/>
		</label>
		<!-- The master's level after its fader, with a peak-hold mark and a clip light that sticks until clicked. -->
		<LevelMeter
			class="ml-auto w-32"
			state={engine.masterLevel}
			label="Master"
			onreset={() => engine.resetClips()}
		/>
	</div>
</div>
