<script lang="ts">
	import {
		frequencyOfMidi,
		noteFromFrequency,
		noteLabel,
		spokenNoteLabel,
	} from "#lib/audio/pitch.js";
	import { TUNINGS, TUNINGS_OPTIONS } from "#lib/constants/tunings.js";
	import { createMachine } from "#lib/machines/createMachine.svelte.js";
	import type { Tap } from "#lib/machines/tuner/input.js";
	import type { HostEvent } from "#lib/machines/tuner/machine.js";
	import { offSnapshot, waitingSnapshot } from "#lib/machines/tuner/snapshot.js";
	import { intonationOf } from "#lib/utils/intonationOf.js";
	import { loadTunerPreferences } from "#lib/utils/tunerPreferences.js";
	import ComboBox from "#lib/components/ComboBox.svelte";
	import ContextMenu from "#lib/components/ContextMenu.svelte";

	/**
	 * A chromatic tuner: listens to the microphone (or an input chosen in its
	 * settings, or the practice amp beside it), reads the pitch twenty
	 * times a second and shows the nearest note, the cents off on a needle,
	 * and which string of the chosen tuning it is. Tuner.svelte's markup and
	 * props; every decision is the tuner machine's
	 * (src/lib/machines/tuner/machine.ts), which this draws from its snapshot
	 * and tells what the person did. The server draws the tuner off; the
	 * machine is loaded in the browser. `start()` and `stop()` open and close
	 * the microphone (a page calls them as its panel opens and closes), and
	 * it stops itself when destroyed.
	 */
	interface Props {
		/** Open the microphone as soon as the machine runs (only from a user gesture, or the browser refuses). */
		autostart?: boolean;
		/** Called when the microphone opens or closes, so a recorder on the same page can stay out of its way. */
		onrunning?: (running: boolean) => void;
		/**
		 * Open the microphone when the pointer first enters the page (the tuner's
		 * own page: it is what the visitor came for). Off for an instance that
		 * sits in a closed popover, which must not listen until opened. Once the
		 * person turns it off, it stays off.
		 */
		startOnHover?: boolean;
		/**
		 * Listen to a node in another context instead of opening the microphone
		 * (the Practice Amp's input, docs/practice-amp.md) when it returns one:
		 * nothing is opened or closed here, and On / Off only starts and stops
		 * the reading. Null (the amp off) opens the microphone as usual. Asked
		 * at every start and, while the Input menu is on Automatic, at every
		 * reading: the tuner moves to the amp when it comes on, and switches
		 * off when the amp it listens to goes off. A page that gives one gets
		 * "Automatic" as the menu's first choice, in place of "Default microphone".
		 */
		source?: () => Tap | null;
		/**
		 * When the machine's script loads: once the browser is idle ("idle", the default), or on
		 * the first press only ("first-event": a page where the tuner is one thing among many).
		 */
		loadOn?: "idle" | "first-event";
	}
	let {
		autostart = false,
		onrunning,
		startOnHover = false,
		source,
		loadOn = "idle",
	}: Props = $props();
	const id = $props.id();

	const preferences = loadTunerPreferences();
	const machine = createMachine({
		load: () => import("#lib/machines/tuner/machine.js").then((m) => m.startTuner),
		initial: offSnapshot(preferences),
		flags: () => ({ autostart, startOnHover, ...preferences }),
		live: { source: () => source?.() ?? null },
		id,
		feature: "tuner",
		// Read once: when the machine loads is fixed for the life of the component.
		// svelte-ignore state_referenced_locally
		loadOn,
		onchange: (next, previous) => {
			if (next.running !== previous.running) onrunning?.(next.running);
		},
		// A press before the script has arrived shows "starting" at once.
		whileWaiting: waitingSnapshot,
	});
	const send = (event: HostEvent) => machine.send(event);

	export function start() {
		send({ _tag: "RequestedStart" });
	}
	/** Fetches the machine's script now, so a first press finds it in (a page calls it as the tuner scrolls into view). */
	export function prefetch() {
		machine.preload();
	}
	export function stop(manuallyStopped = false) {
		// A machine that has not loaded is off already: the stop waits without fetching it.
		machine.send({ _tag: "RequestedStop", isManual: manuallyStopped }, { load: false });
	}

	// What the markup reads, under Tuner.svelte's own names, all of it from the snapshot.
	let tuner = $derived(machine.snapshot);
	let running = $derived(tuner.running);
	let starting = $derived(tuner.starting);
	let error = $derived(tuner.error);
	let level = $derived(tuner.level);
	let needle = $derived(tuner.needle);
	let reading = $derived(tuner.frequency === null ? null : { frequency: tuner.frequency });
	let tuning = $derived(TUNINGS.find((t) => t.id === tuner.tuningId) ?? TUNINGS[0]);
	let note = $derived(reading ? noteFromFrequency(reading.frequency, tuner.a4) : null);
	/** The string of the tuning nearest the note heard. */
	let nearestString = $derived.by(() => {
		if (!note || tuning.notes.length === 0) return null;
		let best = tuning.notes[0];
		for (const n of tuning.notes)
			if (Math.abs(n - note.midi) < Math.abs(best - note.midi)) best = n;
		return best;
	});
	let intonation = $derived(intonationOf(needle));
	/** What is listened to now, in words for the screen. */
	let hearing = $derived.by(() => {
		if (!tuner.hearing) return null;
		return tuner.hearing.source === "host"
			? "the practice amp"
			: tuner.hearing.label || "the microphone";
	});
	/** The Input menu's devices: what the browser lists, and the chosen one when the list does not have it (saved, or unplugged). */
	let inputOptions = $derived.by(() => {
		const chosen = tuner.input;
		if (!chosen || tuner.inputs.some((input) => input.id === chosen.id)) return tuner.inputs;
		return [...tuner.inputs, { id: chosen.id, label: chosen.label || "The chosen input" }];
	});
	let inTune = $derived(!!note && intonation === "in tune");

	/** The A4 field as typed: null while it is empty. */
	function typedA4(input: HTMLInputElement) {
		const a4 = input.valueAsNumber;
		send({ _tag: "TypedA4", a4: Number.isNaN(a4) ? null : a4 });
	}
</script>

<!-- Sent only where it can start the tuner: elsewhere a pointer must not fetch the machine. -->
<!-- fallow-ignore-next-line complexity -- Tuner.svelte's template unchanged, its finding inherited; split it after the pilot's gate, not during the parity check -->
<svelte:body
	onmouseenter={startOnHover ? () => send({ _tag: "EnteredPage" }) : undefined}
></svelte:body>

<div
	class="relative bg-slate-400 bg-gradient-to-b from-slate-500/10 via-slate-500/60 to-slate-500/80 px-5 py-5 rounded-md shadow-xl shadow-oxford-950 min-h-380px w-full max-w-600px"
	role="group"
	aria-label="Tuner"
>
	<!-- What a screen reader is told, off screen: the note and which way it is off, once the
	     machine has seen them hold (never the cents). In the page from the first drawing, empty,
	     since a region that arrives with its text may not be read. -->
	<div class="sr-only" aria-live="polite" aria-atomic="true">
		{#if tuner.spoken}{spokenNoteLabel(tuner.spoken.midi)}, {tuner.spoken.intonation}{/if}
	</div>
	<div class="grid grid-cols-1">
		<!-- display screen -->
		<div class="border border-2 border-blue-200/10 rounded-8px border border-current/10">
			<div class="p-2px bg-black rounded-7px">
				<div
					class="grid place-items-center gap-1 rounded-md bg-oxford-900 bg-gradient-to-br from-oxford-900 to-oxford-850 px-4 pt-2 pb-5 inner-shadow relative h-165px pointer-events-none /select-none h-165px"
				>
					<div class="grid grid-cols-[1fr_auto] w-full gap-3 items-center">
						<!-- input level -->
						<div
							class="h-1 w-full overflow-hidden rounded-lg bg-white/0 shadow-inner shadow-black/0"
							role="meter"
							aria-label="Input level"
							aria-valuemin="0"
							aria-valuemax="100"
							aria-valuenow={Math.round(level * 100)}
						>
							<div
								class="h-full rounded bg-blue-100/60 shadow-yellow"
								style:width="{level * 50}%"
							></div>
						</div>

						<!-- on/off light -->
						<div class="w-3 h-3 rounded-full {running ? 'bg-green-400' : 'bg-oxford-800'}"></div>
					</div>

					<!-- The note and the detail line, with the waiting and failure lines laid over their room:
					     those lines belong to states that show no reading, and the screen's fixed height
					     means they cannot move the page (OK Tuner's FINDINGS, "The waiting line and the
					     failure line are on the tuner's screen"). -->
					<div class="relative grid w-full place-items-center gap-1">
						<!-- note name & octave: plain text a screen reader can move to; what it is told is the region above -->
						<div
							class="font-mono text-56px leading-none tabular-nums h-56px leading-none {inTune
								? 'text-green-300'
								: ''}"
						>
							{#if note}
								<span class="text-blue-100 opacity-95 inline-block font-sans">
									{note.name}
								</span><span class="ml-1 text-blue-100 text-24px opacity-90 inline-block font-sans">
									{note.octave}
								</span>
							{:else}
								<span class="opacity-30">&nbsp;</span>
							{/if}
						</div>

						<!-- note details -->
						<div class="text-13px font-mono tabular-nums opacity-85 h-20px max-w-full">
							{#if reading && note}
								{reading.frequency.toFixed(1)} Hz · {needle > 0 ? "+" : ""}{needle.toFixed(0)} cents
								·
								{intonation}
							{:else if hearing}
								<!-- Between notes: which input it has open (the amp, or a microphone by name). -->
								<span class="block truncate opacity-70" data-tuner-hearing>
									Listening to {hearing}
								</span>
							{:else}
								&nbsp;
							{/if}
						</div>
						<div
							class="absolute inset-0 flex flex-col justify-center overflow-hidden text-center"
							data-tuner-messages
						>
							<!-- In the page from the first drawing, empty: a screen reader announces a change to
							     a status region it knows, and may say nothing of one that arrives with its text. -->
							<div role="status">
								{#if tuner.waiting}
									<p
										class="pointer-events-auto line-clamp-5 font-mono text-13px leading-4 wrap-anywhere opacity-85"
									>
										Waiting for the microphone. If your browser is asking for permission, allow it.
									</p>
								{/if}
							</div>
							{#if error}
								<p
									class="pointer-events-auto line-clamp-5 font-mono text-13px leading-4 wrap-anywhere text-red-400"
									role="alert"
								>
									{error}
								</p>
							{/if}
						</div>
					</div>
					<!-- The needle: −50 to +50 cents across the bar, green when in tune. -->
					<div
						class="relative mt-2 h-3 w-full max-w-sm rounded {running
							? 'bg-blue-300/10'
							: 'bg-blue-300/5'}"
						aria-hidden="true"
					>
						<div
							class="absolute inset-y-0 left-1/2 w-px {running ? 'bg-white/40' : 'bg-white/10'}"
						></div>
						<div
							class="absolute inset-y-0 left-[45%] w-[10%] rounded {running
								? 'bg-green-400/15'
								: 'bg-green-400/0'}"
						></div>
						{#if note}
							<div
								class="absolute top-1/2 h-5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded {inTune
									? 'bg-green-300'
									: 'bg-maximumYellow'}"
								style:left="{50 + Math.max(-50, Math.min(50, needle))}%"
							></div>
						{/if}
					</div>
					<div
						class="flex w-full max-w-sm justify-between text-10px h-15px {running
							? 'opacity-90'
							: 'opacity-20'} font-mono"
						aria-hidden="true"
					>
						<span>−50</span><span>0</span><span>+50</span>
					</div>
				</div>
			</div>
		</div>

		<!-- The strings of the chosen tuning; the one nearest the note heard lights up. Chromatic mode has none. -->
		<div class="text-13px text-white/60 min-h-42px select-none pointer-events-none">
			{#if tuning.notes.length > 0}
				<div
					class="flex flex-wrap items-center justify-center gap-2 mt-3"
					role="list"
					aria-label="Strings"
				>
					{#each tuning.notes as midi (midi)}
						<div
							class="border border-1px border-blue-300/10 rounded-5px"
							role="listitem"
							aria-current={nearestString === midi ? "true" : undefined}
						>
							<span
								class="bg-oxford-900 block rounded border px-3 py-1 font-mono text-14px tabular-nums shadow-inner {nearestString ===
								midi
									? inTune
										? 'border-green-400 text-green-400'
										: 'border-accent text-accent'
									: 'border-white/10 text-blue-100/60'}"
								title="{frequencyOfMidi(midi, tuner.a4).toFixed(2)} Hz"
							>
								<!-- The letter is shown; the note with its octave, a sharp as a word, is read. -->
								<!-- Off, dimmed only as far as WCAG AA allows: 4.6:1 on the chip, measured. -->
								<span class={running ? "opacity-100" : "opacity-85"} aria-hidden="true">
									{noteLabel(midi).replace(/-?\d+$/, "")}
								</span><span class="sr-only">{spokenNoteLabel(midi)}</span>
							</span>
						</div>
					{/each}
				</div>
			{/if}
		</div>

		<!-- control bar -->
		<div class="grid grid-cols-[1fr_auto] place-content-center gap-3 text-15px mt-5">
			<!-- select tuning (not a <label>: the listbox popover is a descendant, so a click on an
			     option would activate the label's control, the trigger, and reopen the list) -->
			<div class="border-blue-200/10 border-1 rounded-7px">
				<ComboBox
					ariaLabel="Tuning"
					disabled={!running}
					buttonClasses={running ? "!text-blue-100/80" : "!text-current/5"}
					options={TUNINGS_OPTIONS}
					value={tuner.tuningId}
					onchange={(tuningId) => send({ _tag: "ChoseTuning", tuningId })}
				/>
			</div>

			{#snippet adjustA4()}
				<div class="px-2 pt-1">
					<!-- choose the input -->
					<label
						class="grid grid-cols-[3.5rem_1fr] gap-2 text-13px mb-2 place-content-start items-center w-full h-8"
					>
						<div class="text-nowrap w-auto h-full flex items-center leading-none">Input</div>
						<select
							class="block bg-blue-300/5 border rounded-md px-2 py-1 h-full w-full min-w-0 max-w-56 text-14px"
							value={tuner.input?.id ?? ""}
							onchange={(e) => send({ _tag: "ChoseInput", inputId: e.currentTarget.value || null })}
						>
							<option value="">{source ? "Automatic" : "Default microphone"}</option>
							{#each inputOptions as input (input.id)}
								<option value={input.id}>{input.label}</option>
							{/each}
						</select>
					</label>
					{#if source}
						<p class="mb-3 max-w-72 text-12px leading-4 opacity-70">
							Automatic listens to the practice amp while it is on, and to the default microphone
							when it is off.
						</p>
					{/if}
					<!-- adjust A4 -->
					<div class="block w-full">
						<h4 class="sr-only">Adjust A4</h4>

						<label
							class="grid grid-cols-[3.5rem_1fr] gap-2 text-13px mb-2 place-content-start items-center w-full overflow-hidden h-8"
						>
							<div class="text-nowrap w-auto h-full flex items-center leading-none">A4 (Hz)</div>
							<div class="flex w-full h-full items-center">
								<input
									class="block bg-blue-300/5 border rounded-md px-3 py-1 h-full w-full tabular-nums text-15px"
									type="number"
									min="400"
									max="480"
									step="1"
									value={tuner.a4}
									oninput={(e) => typedA4(e.currentTarget)}
									onchange={() => send({ _tag: "CommittedA4" })}
								/>
							</div>
						</label>
					</div>
				</div>
			{/snippet}

			<div class="border border-1 border-blue-200/10 rounded-7px">
				<ContextMenu
					ariaLabel="Tuner settings"
					disabled={starting || (!running && !error)}
					buttonClasses="h-37.38px text-blue-100/80 !border-none"
					items={[{ snippet: adjustA4 }]}
				/>
			</div>
		</div>

		<!-- on / off: aria-disabled while starting, never disabled, which would drop the keyboard's focus
		     (the machine ignores a press while it starts) -->
		<div class="mt-8 border border-1 border-blue-200/10 rounded-7px max-w-fit">
			<button
				class="{running
					? 'text-blue-100/80'
					: 'text-blue-100/70'} flex items-center gap-2 rounded-md px-3 py-2 bg-slate-800 text-shadow text-current text-15px shadow hover-bg-slate-900"
				type="button"
				aria-disabled={starting}
				aria-busy={starting}
				aria-pressed={running}
				onclick={() => send({ _tag: "PressedPower" })}
			>
				<span
					class="block text-15px {starting ? 'i-ph-circle-notch animate-spin' : 'i-ph-power'}"
					aria-hidden="true"
				></span>
				<span class="text-14px">{starting ? "Starting…" : "On / Off"}</span>
			</button>
		</div>

		<div
			class="absolute text-12px uppercase font-sans text-oxford bottom-3 right-3 text-shadow opacity-90 font-600 select-none pointer-events-none"
		>
			SS Tuner 001
		</div>
	</div>
</div>
