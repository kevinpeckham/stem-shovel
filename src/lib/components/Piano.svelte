<script lang="ts">
	import { shortenShareLink } from "#lib/utils/shortenShareLink.js";
	import ComboBox from "#lib/components/ComboBox.svelte";
	import PianoEffectsMenu from "#lib/components/PianoEffectsMenu.svelte";
	import InfoTip from "#lib/components/InfoTip.svelte";
	import ArpeggiatorMenu from "#lib/components/ArpeggiatorMenu.svelte";
	import StaffReadout from "#lib/components/StaffReadout.svelte";
	import { spellSounding } from "#lib/utils/spellSounding.js";
	import { pianoOctaves } from "#lib/utils/pianoOctaves.js";
	import { pianoKeyLayout } from "#lib/utils/pianoKeyLayout.js";
	import { findChord } from "#lib/utils/findChord.js";
	import { barmarkKeyOf } from "#lib/utils/barmarkKeyOf.js";
	import ContextMenu from "#lib/components/ContextMenu.svelte";
	import { piano } from "#lib/audio/piano.svelte.js";
	import { metronome } from "#lib/audio/metronome.svelte.js";
	import { BPM_MAX, BPM_MIN } from "#lib/utils/tapTempo.js";
	import { noteLabel } from "#lib/audio/pitch.js";
	import {
		PIANO_INSTRUMENTS,
		PIANO_KEY_CODES,
		PIANO_OCTAVE_MAX,
		PIANO_OCTAVE_MIN,
		type PianoInstrumentId,
	} from "#lib/constants/piano.js";
	import { isTextEntry } from "#lib/utils/isTextEntry.js";
	import { PITCH_CLASS_NAMES, SCALE_MODES, type ScaleModeId } from "#lib/constants/scales.js";
	import { nameChord } from "#lib/utils/chordName.js";
	import { chordReading } from "#lib/utils/chordReading.js";
	import { sameNotes } from "#lib/utils/sameNotes.js";
	import { degreeOf, scalePitchClasses } from "#lib/utils/scaleDegrees.js";
	import { PIANO_TIER_BYTES } from "#lib/audio/pianoSamples.js";
	import { notify } from "#lib/state/notifications.svelte.js";
	import { errorMessage } from "#lib/utils/errorMessage.js";
	import { decodePianoPreset } from "#lib/utils/decodePianoPreset.js";
	import { encodePianoPreset } from "#lib/utils/encodePianoPreset.js";
	import { pianoPresetKey } from "#lib/utils/pianoPresetKey.js";
	import { resolvePianoSlots, type PianoSlot } from "#lib/utils/resolvePianoSlots.js";
	import { loadPianoSlotOverrides, savePianoSlotOverrides } from "#lib/utils/pianoSlotOverrides.js";
	import {
		deletePianoPreset,
		renamePianoPreset,
		savePianoPreset,
		setPianoPresetSlot,
	} from "#lib/remote/pianoPresets.remote.js";
	import { clearSitePianoPreset, setSitePianoPreset } from "#lib/remote/admin.remote.js";
	import {
		PIANO_PRESET_SLOTS,
		type NamedPianoPreset,
		type PianoPresetData,
	} from "#lib/val/PianoPresetSchema.js";
	import { onDestroy, onMount, type Snippet } from "svelte";
	import type { Attachment } from "svelte/attachments";

	import CQMeasuring from "#lib/components/CQMeasuring.svelte";

	/**
	 * The piano (docs/piano.md): a keyboard of two to four octaves played by
	 * pointer (several fingers at once, a slide across the keys), by the
	 * computer keyboard (two rows, the way software instruments map it) or
	 * by a MIDI controller; a screen naming the sound, the octave and the
	 * notes sounding; the sound, octave, sustain, volume, reverb and MIDI
	 * controls. The engine is the page's one piano (src/lib/audio/piano.svelte.ts).
	 */
	interface Props {
		/** The computer keyboard plays; off where a page needs the keys for something else. */
		keyboard?: boolean;
		/** Fetch the Grand Piano's samples at mount (the piano page); off, they come with the first touch (the home page's demo). */
		warm?: boolean;
		/** Where the standard and hi-res sample tiers live (the page's load); without it the demo tier is all there is. */
		samplesBase?: string | null;
		/** The site's five demo presets (a system admin's), a null per empty slot (docs/piano.md, "Presets"); without them the preset buttons do not show. */
		sitePresets?: (NamedPianoPreset | null)[] | null;
		/** A signed-in member's account: presets save to it and load from it. */
		account?: { id: string; name: string; canEdit: boolean } | null;
		/** The account's saved presets, slotted ones first. */
		presets?: SavedPreset[];
		/** A system admin: a preset can be saved as the site's default for its slot. */
		presetAdmin?: boolean;
		/** The page's metronome in the controls row (the piano page; the recorder has its own in the toolbar, the home page none). */
		metronome?: boolean;
	}
	interface SavedPreset {
		id: string;
		name: string;
		slot: number | null;
		data: PianoPresetData;
	}
	let {
		keyboard = true,
		warm = false,
		samplesBase = null,
		sitePresets = null,
		account = null,
		presets = [],
		presetAdmin = false,
		metronome: withMetronome = false,
	}: Props = $props();

	/** The Arp button: a click toggles the arpeggiator; a double click (or tap) latches it on, or unlatches it, as the chord player's does (docs/piano.md, "Arpeggiator"). */
	let arpTapAt = 0;
	function arpClick() {
		const now = performance.now();
		if (now - arpTapAt < 400) {
			arpTapAt = 0;
			piano.arpeggiator.setLatch(!piano.arpeggiator.latch);
			if (!piano.arpeggiator.on) piano.setArpeggiator(true);
			return;
		}
		arpTapAt = now;
		const on = !piano.arpeggiator.on;
		piano.setArpeggiator(on);
		if (!on && piano.arpeggiator.latch) piano.arpeggiator.setLatch(false);
	}

	let hiresCached = $state(false);
	onMount(() => {
		piano.samplesBase = samplesBase;
		piano.load(warm);
		if (withMetronome) metronome.load();
		void piano.hiresCached().then((c) => (hiresCached = c));
	});
	const mb = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;
	/** The hi-res download's size: FLAC, or the mp3 variant where the browser has no FLAC. */
	let hiresBytes = $derived(
		piano.flac === false ? PIANO_TIER_BYTES.hiresMp3 : PIANO_TIER_BYTES.hires,
	);
	// The Hi-res button: off, loading (a spinner and the percentage from the press until the last file), or on.
	let hiresState = $derived(
		piano.tier === "hires" ? "on" : piano.loadingTiers.hires ? "loading" : "off",
	);
	const percent = (p: { done: number; total: number } | undefined) =>
		p?.total ? `${Math.round((100 * p.done) / p.total)}%` : "0%";
	/** What the screen says about a tier on its way: hi-res first, since that is the one someone pressed for. */
	let tierProgress = $derived(
		piano.loadingTiers.hires
			? `hi-res samples ${percent(piano.loadingTiers.hires)}`
			: piano.loadingTiers.standard
				? `standard samples ${percent(piano.loadingTiers.standard)}`
				: null,
	);
	onDestroy(() => piano.allOff());

	const INSTRUMENT_OPTIONS = PIANO_INSTRUMENTS.map((i) => ({ value: i.id, label: i.label }));
	const instrumentLabel = (id: PianoInstrumentId) =>
		PIANO_INSTRUMENTS.find((i) => i.id === id)?.label ?? id;

	// The keyboard shows three octaves where there is room, four on a large screen, two on a phone; and on a
	// phone it stands on end: the keys run down the screen, low notes at the bottom,
	// black keys along the left, so each key is a finger wide and the height of the
	// screen is what gets used.
	let width = $state(0);
	let height = $state(0);
	const measure: Attachment<HTMLElement> = (el) => {
		const ro = new ResizeObserver(([entry]) => {
			width = entry?.contentRect.width ?? 0;
			height = entry?.contentRect.height ?? 0;
		});
		ro.observe(el);
		return () => ro.disconnect();
	};
	let vertical = $derived(width > 0 && width < 640);
	let octaves = $derived(pianoOctaves(width));
	/** A white key on end is at least this tall, so a finger lands on one key. */
	const MIN_KEY = 52;
	/** White keys shown: whole octaves lying down; on end, as many as the board's height takes at the minimum size (a partial octave, then). */
	let whites = $derived(
		vertical
			? Math.max(7, Math.min(15, Math.floor((height || MIN_KEY * 10) / MIN_KEY)))
			: 7 * octaves + 1,
	);
	/** The board's fourth octave is the one below the base (Kevin, 2026-12-09): C2 to C6 from C3, the computer's keys where they were. */
	let below = $derived(!vertical && octaves >= 4 ? 12 : 0);
	let keys = $derived(pianoKeyLayout(piano.base, whites, below));
	/** The lowest note on the board, for the screen. */
	let bottom = $derived(keys.length ? keys[0]!.midi : piano.base);
	/** The highest note on the board, for the screen. */
	let top = $derived(keys.length ? keys[keys.length - 1]!.midi : piano.base);
	let sounding = $derived(new Set(piano.sounding));
	/** The Effects button lights while any effect is up. */
	let fxOn = $derived(
		piano.reverb > 0 ||
			piano.delay.level > 0 ||
			piano.chorus.mix > 0 ||
			piano.tremolo.depth > 0 ||
			piano.fuzz.drive > 0 ||
			piano.wah.mix > 0 ||
			piano.phaser.mix > 0 ||
			piano.rotary.speed !== "off" ||
			piano.tone.tilt !== 0 ||
			piano.tone.air > 0 ||
			piano.tone.bottom > 0,
	);

	// The key helper: the scale's pitch classes for the marks on the keys, and the chord the held notes make.
	const ROOT_OPTIONS = PITCH_CLASS_NAMES.map((n, i) => ({ value: String(i), label: n }));
	const MODE_OPTIONS = SCALE_MODES.map((m) => ({ value: m.id, label: m.label }));
	let inKey = $derived(piano.key ? scalePitchClasses(piano.key) : null);
	/**
	 * The chord finder (docs/piano.md, "Chord finder"): a chord's name typed on the screen, read by barmark, its keys
	 * lit on the board and its notes on the staff until something is played. The text is the page's alone, not saved.
	 */
	let finderText = $state("");
	/** Which of the found chord's positions is shown (docs/piano.md, "Chord finder: inversions"): 0 is root position. */
	let inversion = $state(0);
	let find = $derived(findChord(finderText, piano.base, { low: bottom, high: top }, inversion));
	/**
	 * The finder's chord is what sounds, key for key (its Play, or the lit keys pressed): the screen keeps the name
	 * it was found by, where the notes alone could read as another chord (Cm7/E♭ is E♭6 by its notes).
	 */
	let chord = $derived(
		find.found && sameNotes(piano.sounding, find.found.midis)
			? chordReading(find.found.symbol, piano.key)
			: nameChord(piano.sounding, piano.key),
	);
	/** The numeral over the name: the sounding chord's in the key, or, silent, the found chord's. */
	let numeral = $derived(
		chord
			? chord.numeral
			: find.found
				? (chordReading(find.found.symbol, piano.key)?.numeral ?? null)
				: null,
	);
	/** New text is a new chord, in root position. */
	function setFinderText(text: string) {
		finderText = text;
		inversion = 0;
	}
	/** The next position (or the one before): `findChord` takes it round, so the count stays its own. */
	function stepInversion(by: 1 | -1) {
		if (find.found) inversion = find.found.inversion + by;
	}
	let guide = $derived(new Set(find.found?.midis ?? []));
	/** The screen shows what sounds; silent, it shows the chord the finder found, as a guide. */
	let guiding = $derived(piano.sounding.length === 0 && !!find.found);
	/** The notes on the screen's staff (docs/piano.md, "The staff"), spelled as the chord's name spells them, or as the key does where there is no chord. */
	let staffNotes = $derived(
		guiding
			? spellSounding(find.found?.midis ?? [], find.found?.pitches ?? [], barmarkKeyOf(piano.key))
			: spellSounding(piano.sounding, chord?.pitches ?? [], barmarkKeyOf(piano.key)),
	);
	/** The found chord sounding from its Play button: held a moment, then let go. */
	let finderHeld: number[] = [];
	let finderTimer: ReturnType<typeof setTimeout> | null = null;
	function stopFound() {
		if (finderTimer) clearTimeout(finderTimer);
		finderTimer = null;
		for (const n of finderHeld) piano.noteOff(n);
		finderHeld = [];
	}
	/** Play the found chord: the piano comes on if it was off (the press is the gesture the audio needs). */
	async function playFound() {
		const notes = find.found?.midis;
		if (!notes) return;
		stopFound();
		if (!piano.on) await piano.setOn(true);
		finderHeld = notes;
		for (const n of notes) piano.noteOn(n, 0.7);
		finderTimer = setTimeout(stopFound, 1400);
	}
	function onfinderkey(e: KeyboardEvent) {
		if (e.key === "Enter") void playFound();
		else if (e.key === "Escape") setFinderText("");
		else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
			// In a one-line field the arrows only move the caret to an end: here they step the inversion.
			e.preventDefault();
			stepInversion(e.key === "ArrowUp" ? 1 : -1);
		}
	}
	/** The screen's own words go dim with the piano off; the chord finder and what it shows stay readable. */
	let dim = $derived(piano.on ? "" : "opacity-25");
	/** The chord's name is long for the screen's large type past this many characters (a slash chord with tones, a list of notes): it goes a size down. */
	const LONG_NAME = 9;
	function setKeyRoot(root: number) {
		piano.setKey({ root, mode: piano.key?.mode ?? "major" });
	}
	function setKeyMode(mode: ScaleModeId | "none") {
		piano.setKey(mode === "none" ? null : { root: piano.key?.root ?? 0, mode });
	}

	// Pointers: each finger or the mouse holds one note; sliding onto another key moves it there.
	const pointers = new Map<number, number>();
	let board = $state<HTMLElement | null>(null);
	function keyAt(x: number, y: number): { midi: number; velocity: number } | null {
		const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-note]");
		if (!el || !board?.contains(el)) return null;
		const r = el.getBoundingClientRect();
		// Lower on a key, louder (nearer the player's edge, the right, when the keys stand on end).
		const along = vertical ? (x - r.left) / r.width : (y - r.top) / r.height;
		const velocity = 0.55 + 0.45 * Math.min(1, Math.max(0, along));
		return { midi: Number(el.dataset.note), velocity };
	}
	function pointerDown(e: PointerEvent) {
		if (e.button !== 0 && e.pointerType === "mouse") return;
		piano.warm();
		const hit = keyAt(e.clientX, e.clientY);
		if (!hit) return;
		e.preventDefault();
		board?.setPointerCapture(e.pointerId);
		pointers.set(e.pointerId, hit.midi);
		piano.noteOn(hit.midi, hit.velocity);
	}
	function pointerMove(e: PointerEvent) {
		const was = pointers.get(e.pointerId);
		if (was === undefined) return;
		const hit = keyAt(e.clientX, e.clientY);
		if (!hit || hit.midi === was) return;
		piano.noteOff(was);
		pointers.set(e.pointerId, hit.midi);
		piano.noteOn(hit.midi, hit.velocity);
	}
	function pointerUp(e: PointerEvent) {
		const was = pointers.get(e.pointerId);
		if (was === undefined) return;
		pointers.delete(e.pointerId);
		piano.noteOff(was);
	}

	// The computer keyboard: two rows of notes, arrows for the octave, space for the pedal, escape for silence.
	const downCodes = new Set<string>();
	function onkeydown(e: KeyboardEvent) {
		if (!keyboard || e.metaKey || e.ctrlKey || e.altKey || isTextEntry(e.target)) return;
		if (e.code === "Space") {
			e.preventDefault();
			piano.setSustain(true);
			return;
		}
		if (e.code === "ArrowUp" || e.code === "ArrowDown") {
			e.preventDefault();
			piano.setOctave(piano.octave + (e.code === "ArrowUp" ? 1 : -1));
			return;
		}
		if (e.code === "Escape") {
			piano.allOff();
			return;
		}
		const semitone = PIANO_KEY_CODES[e.code];
		if (semitone === undefined || e.repeat || downCodes.has(e.code)) return;
		e.preventDefault();
		piano.warm();
		downCodes.add(e.code);
		piano.noteOn(piano.base + semitone, 0.8);
	}
	function onkeyup(e: KeyboardEvent) {
		if (e.code === "Space") {
			piano.setSustain(false);
			return;
		}
		const semitone = PIANO_KEY_CODES[e.code];
		if (semitone === undefined || !downCodes.delete(e.code)) return;
		piano.noteOff(piano.base + semitone);
	}
	function onblur() {
		downCodes.clear();
		piano.allOff();
	}
	const midiSupported = typeof navigator !== "undefined" && "requestMIDIAccess" in navigator;

	// ---- presets (docs/piano.md, "Presets") ----
	// Seeded from the page's load, then kept here as saves and deletes happen.
	// svelte-ignore state_referenced_locally
	let site = $state<(NamedPianoPreset | null)[]>(sitePresets ?? []);
	// svelte-ignore state_referenced_locally
	let saved = $state<SavedPreset[]>(presets);
	let overrides = $state<Record<number, NamedPianoPreset>>({});
	/** The last preset loaded (a slot, the library or a link): the screen names it, "edited" once the sound drifts from it. */
	let loaded = $state<NamedPianoPreset | null>(null);
	let slots = $derived(resolvePianoSlots(site, overrides, account ? saved : null));
	let currentKey = $derived(pianoPresetKey(piano.currentPreset()));
	let activeSlot = $derived(slots.findIndex((p) => p && pianoPresetKey(p.data) === currentKey));
	/** What the screen says: the slot the sound sits on, else the loaded preset, edited or not. */
	let presetLine = $derived.by(() => {
		const slot = activeSlot >= 0 ? slots[activeSlot] : null;
		if (slot) return { name: slot.name, edited: false };
		if (loaded) return { name: loaded.name, edited: pianoPresetKey(loaded.data) !== currentKey };
		return null;
	});
	const SLOT_NUMBERS = Array.from({ length: PIANO_PRESET_SLOTS }, (_, i) => i + 1);
	onMount(() => {
		overrides = loadPianoSlotOverrides();
		// A share link: the preset in the hash plays at once, named on the screen, kept by saving it.
		const hash = window.location.hash;
		if (hash.startsWith("#preset=")) {
			const preset = decodePianoPreset(hash.slice("#preset=".length));
			if (preset) {
				piano.load();
				loadPreset(preset);
				notify(`Preset “${preset.name}” loaded from the link; save it to keep it`);
			} else notify("That preset link could not be read", { kind: "error" });
		}
	});
	function loadPreset(preset: NamedPianoPreset) {
		piano.applyPreset(preset.data);
		loaded = { name: preset.name, data: preset.data };
	}
	function loadSlot(n: number) {
		const p = slots[n - 1];
		if (p) loadPreset(p);
		else openSave(n);
	}
	// Saving: a popover with the name and the slot, opened by ⌘-click (Ctrl on Windows) or a hold on a slot button, or from the manage menu.
	let saveOpen = $state<"open" | "closed">("closed");
	/** The wide layout's presets group (shown from @4xl), so a save knows which menu to open. */
	let wideControls: HTMLElement | null = $state(null);
	let saveOpenPhone = $state<"open" | "closed">("closed");
	let saveSlot = $state<number | null>(null);
	let saveName = $state("");
	let saving = $state(false);
	let search = $state("");
	/** The manage button itself opens the popover with no slot chosen and the current name (a pointer on the trigger, not the synthetic click openSave makes). */
	function freshSaveForm(e: PointerEvent) {
		const t = e.target as HTMLElement;
		if (t.closest("button[popovertarget]") && !t.closest("[popover]")) {
			saveSlot = null;
			saveName = presetLine?.name ?? "";
		}
	}
	function openSave(n: number | null) {
		saveSlot = n;
		const held = n ? slots[n - 1] : null;
		saveName = held?.source === "account" ? held.name : (presetLine?.name ?? "");
		// Whichever manage button the container's width shows (a container query, not the window's).
		if (wideControls && getComputedStyle(wideControls).display !== "none") saveOpen = "open";
		else saveOpenPhone = "open";
	}
	// A hold marks the press; the click that follows the release opens the save popover (opening it
	// mid-press would hand the release to light dismiss, which would close it again).
	let holdTimer: ReturnType<typeof setTimeout> | null = null;
	let holdFired = false;
	function holdStart() {
		holdFired = false;
		holdTimer = setTimeout(() => (holdFired = true), 550);
	}
	function holdEnd() {
		if (holdTimer) clearTimeout(holdTimer);
		holdTimer = null;
	}
	function slotClick(e: MouseEvent, n: number) {
		const held = holdFired;
		holdFired = false;
		if (held || e.metaKey || e.ctrlKey) openSave(n);
		else loadSlot(n);
	}
	let filtered = $derived(
		search.trim()
			? saved.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()))
			: saved,
	);
	/** Save what the piano holds now: to the account (replacing the account's own preset on the slot, else a new one), or into this browser's slot. */
	async function savePreset() {
		const name = saveName.trim() || "Untitled preset";
		const data = piano.currentPreset();
		if (account?.canEdit) {
			const held = saveSlot ? slots[saveSlot - 1] : null;
			const id = held?.source === "account" ? held.id : undefined;
			saving = true;
			try {
				const row = await savePianoPreset({
					accountId: account.id,
					id,
					name,
					slot: saveSlot,
					data,
				});
				saved = [
					{ id: row.id, name: row.name, slot: row.slot, data },
					...saved
						.filter((p) => p.id !== row.id)
						.map((p) => (p.slot && p.slot === row.slot ? { ...p, slot: null } : p)),
				];
				loaded = { name: row.name, data };
				notify(saveSlot ? `“${row.name}” saved to preset ${saveSlot}` : `“${row.name}” saved`);
			} catch (e) {
				notify(`Could not save the preset: ${errorMessage(e)}`, { kind: "error" });
			} finally {
				saving = false;
			}
		} else if (saveSlot) {
			overrides = { ...overrides, [saveSlot]: { name, data } };
			savePianoSlotOverrides(overrides);
			loaded = { name, data };
			notify(`“${name}” saved to preset ${saveSlot} in this browser`);
		}
		saveOpen = "closed";
		saveOpenPhone = "closed";
	}
	/** A system admin: the sound as the site's default for the slot, what every visitor's button holds until they save their own. */
	async function saveSitePreset() {
		if (!saveSlot) return;
		const name = saveName.trim() || "Untitled preset";
		const data = piano.currentPreset();
		saving = true;
		try {
			await setSitePianoPreset({ slot: saveSlot, name, data });
			site = site.map((p, i) => (i === saveSlot! - 1 ? { name, data } : p));
			while (site.length < PIANO_PRESET_SLOTS) site.push(null);
			loaded = { name, data };
			notify(`“${name}” is now the site's preset ${saveSlot}`);
		} catch (e) {
			notify(`Could not save the site preset: ${errorMessage(e)}`, { kind: "error" });
		} finally {
			saving = false;
		}
		saveOpen = "closed";
		saveOpenPhone = "closed";
	}
	/**
	 * The site's five defaults, managed in full by a system admin from the
	 * "Site defaults" list (Kevin): the current sound into any slot, a rename,
	 * a move up or down (the two slots swap), a clear. Each is a `setSitePianoPreset`
	 * (a rename keeps the slot's data; a move writes both slots), so nothing
	 * new on the server. The list shows the site's slots themselves, behind
	 * whatever the admin's own account or browser has put on the buttons.
	 */
	async function writeSite(n: number, preset: NamedPianoPreset | null) {
		if (preset) await setSitePianoPreset({ slot: n, name: preset.name, data: preset.data });
		else await clearSitePianoPreset({ slot: n });
		site = site.map((p, i) => (i === n - 1 ? preset : p));
		while (site.length < PIANO_PRESET_SLOTS) site.push(null);
	}
	async function siteSaveHere(n: number) {
		const current = site[n - 1];
		const name = window.prompt(
			`Name for the site's preset ${n}`,
			current?.name ?? loaded?.name ?? saveName.trim() ?? "",
		);
		if (name === null) return;
		const data = piano.currentPreset();
		try {
			await writeSite(n, { name: name.trim() || "Untitled preset", data });
			loaded = { name: name.trim() || "Untitled preset", data };
			notify(`“${name.trim() || "Untitled preset"}” is now the site's preset ${n}`);
		} catch (e) {
			notify(`Could not save the site preset: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	async function siteRename(n: number) {
		const current = site[n - 1];
		if (!current) return;
		const name = window.prompt(`Rename the site's preset ${n}`, current.name)?.trim();
		if (!name || name === current.name) return;
		try {
			await writeSite(n, { name, data: current.data });
			notify(`Site preset ${n} renamed to “${name}”`);
		} catch (e) {
			notify(`Could not rename it: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	async function siteMove(n: number, dir: -1 | 1) {
		const m = n + dir;
		if (m < 1 || m > PIANO_PRESET_SLOTS) return;
		const a = site[n - 1] ?? null;
		const b = site[m - 1] ?? null;
		if (!a && !b) return;
		try {
			await writeSite(m, a);
			await writeSite(n, b);
			notify(`Site presets ${n} and ${m} swapped`);
		} catch (e) {
			notify(`Could not move it: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	async function clearSitePreset(n: number) {
		if (!window.confirm(`Clear the site's preset ${n}?`)) return;
		try {
			await clearSitePianoPreset({ slot: n });
			site = site.map((p, i) => (i === n - 1 ? null : p));
			notify(`Site preset ${n} cleared`);
		} catch (e) {
			notify(`Could not clear it: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	function clearBrowserSlot(n: number) {
		const { [n]: _gone, ...rest } = overrides;
		overrides = rest;
		savePianoSlotOverrides(overrides);
		notify(`Preset ${n} is back to the site's`);
	}
	async function renameSaved(p: SavedPreset) {
		const name = window.prompt("Rename the preset", p.name)?.trim();
		if (!name || name === p.name) return;
		try {
			const row = await renamePianoPreset({ id: p.id, name });
			saved = saved.map((x) => (x.id === row.id ? { ...x, name: row.name } : x));
			if (loaded && pianoPresetKey(loaded.data) === pianoPresetKey(p.data))
				loaded = { ...loaded, name: row.name };
		} catch (e) {
			notify(`Could not rename the preset: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	async function deleteSaved(p: SavedPreset) {
		if (!window.confirm(`Delete “${p.name}”?`)) return;
		try {
			await deletePianoPreset({ id: p.id });
			saved = saved.filter((x) => x.id !== p.id);
			notify(`“${p.name}” deleted`);
		} catch (e) {
			notify(`Could not delete the preset: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	async function placeSaved(p: SavedPreset, slot: number | null) {
		try {
			const row = await setPianoPresetSlot({ id: p.id, slot });
			saved = saved.map((x) =>
				x.id === row.id
					? { ...x, slot: row.slot }
					: x.slot && x.slot === row.slot
						? { ...x, slot: null }
						: x,
			);
		} catch (e) {
			notify(`Could not move the preset: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	/** A link that opens the piano with a preset: a saved one, or the sound as it stands. */
	async function copyLink(preset?: NamedPianoPreset) {
		const p = preset ?? {
			name: presetLine?.name ?? instrumentLabel(piano.instrument),
			data: piano.currentPreset(),
		};
		const url = await shortenShareLink(
			`${window.location.origin}/piano#preset=${encodePianoPreset(p)}`,
			"piano",
		);
		try {
			await navigator.clipboard.writeText(url);
			notify(`Link to “${p.name}” copied`);
		} catch {
			window.prompt("Copy this link", url);
		}
	}
	const SLOT_OPTIONS = [
		{ value: "", label: "–" },
		...SLOT_NUMBERS.map((n) => ({ value: String(n), label: String(n) })),
	];
</script>

<svelte:window {onkeydown} {onkeyup} {onblur} />

<div
	class="@container device-chrome gap-3 grid max-w-full overflow-x-hidden pb-12 px-2 py-3 relative w-full @sm-px-3 @sm-py-4 @xl-gap-x-4 @xl-gap-y-4 @xl-pr-5 @xl-pl-10 @2xl-px-5 @xl-pt-5"
	aria-label="Piano"
>
	<!-- container queries guides for dev -->
	<CQMeasuring />

	<!-- the screen -->
	<div class="device-screen flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
		<!-- The name and status take the room the staff and the chord leave (from 12rem), their line of status wrapping,
		     so the screen stays one row from the width the staff shows at: as wide as its text, it pushed the staff to a row below. -->
		<div class="min-w-0 grow shrink basis-48 transition-opacity {dim}">
			<div class="text-24px @xl-text-32px leading-none">{instrumentLabel(piano.instrument)}</div>
			{#if presetLine}
				<div
					class="mt-1 text-13px @xl-text-14px opacity-85 flex items-center gap-1.5"
					data-testid="preset-line"
				>
					<span class="i-ph-bookmark-simple text-12px" aria-hidden="true"></span>
					<span>{presetLine.name}{presetLine.edited ? " · edited" : ""}</span>
				</div>
			{/if}
			<div class="mt-2 text-12px opacity-70 flex flex-wrap gap-x-2">
				<span>{noteLabel(bottom)} to {noteLabel(top)}</span>
				<span>· {piano.sustain ? "sustain" : "no sustain"}</span>
				{#if piano.instrument === "grand" && piano.samples === "loading"}
					<span>· loading the piano…</span>
				{:else if piano.instrument === "grand" && piano.samples === "failed"}
					<span class="text-red-300">· the piano's samples did not load</span>
				{:else if piano.instrument === "grand" && tierProgress}
					<span>· {tierProgress}</span>
				{:else if piano.instrument === "grand" && piano.tier !== "demo"}
					<span>· {piano.tier === "hires" ? "hi-res" : "standard"} samples</span>
				{/if}
				{#if !piano.on}
					<span>
						· {piano.starting ? "starting…" : "off"}{#if piano.wake}
							· audio {piano.wake.state} at {piano.wake.seconds.toFixed(1)} s
						{/if}
					</span>
				{/if}
				{#if piano.arpeggiator.on}
					<span class="text-accent">
						· arp{piano.arpeggiator.latched !== null ? " (latched)" : ""}
					</span>
				{/if}
				{#if piano.midi.status === "on"}
					<span>· MIDI: {piano.midi.inputs.join(", ") || "no inputs"}</span>
				{/if}
				{#if withMetronome && metronome.running}
					<span class="tabular-nums">· {metronome.bpm} bpm · beat {metronome.beat + 1}</span>
				{/if}
			</div>
		</div>
		<!-- The staff and the chord finder share one shaded panel (Kevin, 2026-12-10), a rule between them where both show.
		     Gone below @md, where it holds nothing; without the staff (below @xl) it pads the finder itself, top and bottom,
		     by enough for the numeral that sits over the chord's name. -->
		<div class="hidden @md-flex items-center gap-4 rounded-sm bg-white/10 px-2 py-4 @xl-py-0">
			<!-- The notes on a staff (Kevin): what is sounding, as the chord player's readout shows it; from the medium width. -->
			<!-- One height whatever is played (it marks a note outside C3 to C6 with 8va or 8vb), and its empty edges lie over the screen's
			     own padding (-my-3): the screen is as tall as the staff needs and no taller. The name beside it is centered on it (items-center), so the two read as one row. -->
			<StaffReadout
				class="hidden @xl-block shrink-0 -my-3 transition-opacity {guiding ? '' : dim}"
				notes={staffNotes}
				guide={guiding}
				activeMidi={piano.arpeggiator.on ? piano.arpeggiator.note : null}
			/>
			<!-- The chord (barmark's name for the sounding notes), then its numeral in the key: one width, so the staff beside it
			     stays where it is as the name changes. The rule and its padding come with the staff (@xl), and the width grows by
			     the padding so the name keeps its room. (28 px wider since the inversion button, 2026-12-10: the field keeps its own.) -->
			<div
				class="hidden @md-block w-35 @xl-w-39 @2xl-w-47 shrink-0 text-center border-white/10 @xl-border-l @xl-pl-4"
				data-chord-readout
			>
				<div class="relative" aria-live="polite">
					<!-- The chord's numeral in the key sits over the name, out of the flow (Kevin, 2026-12-10): as a line of its
					     own under the name it came and went with each chord and moved the field, and held open it stood empty and
					     pushed the name up. The panel has the room above the name: beside the staff by its height, without it by
					     its padding. A found chord has its numeral too, in the guide's color, so Play changes nothing. -->
					{#if numeral}
						<div
							class="pointer-events-none absolute inset-x-0 bottom-full text-12px leading-none {chord
								? `opacity-70 transition-opacity ${dim}`
								: 'text-sky-300/80'}"
							data-chord-numeral
						>
							{numeral}
						</div>
					{/if}
					<!-- The name's room is held whatever is in it, silent too (Kevin, 2026-12-10): the field and the button under it
					     stay where they are between silence and a chord. -->
					<div class="grid min-h-30px place-items-center" data-chord-name>
						{#if chord}
							<div
								class="leading-tight [overflow-wrap:anywhere] transition-opacity {dim} {chord.name
									.length > LONG_NAME
									? 'text-15px'
									: 'text-24px'}"
							>
								{chord.name}
							</div>
						{:else if find.found}
							<!-- Silent, with a chord found: its name in the guide's color, as the keys are lit. -->
							<div
								class="leading-tight text-sky-300 [overflow-wrap:anywhere] {find.found.name.length >
								LONG_NAME
									? 'text-15px'
									: 'text-24px'}"
							>
								{find.found.name}
							</div>
						{:else if find.hint}
							<div class="text-12px leading-tight text-red-300">{find.hint}</div>
						{/if}
					</div>
					<!-- What the empty room or the blue name means, said to a screen reader; the eye has the keys and the color. -->
					{#if !chord && find.found}
						<div class="sr-only">play the lit keys</div>
					{:else if !chord && !find.hint}
						<div class="sr-only">silent</div>
					{/if}
				</div>
				<!-- The chord finder: a name typed here lights its keys (utils/findChord.ts). Enter or the button plays it, Escape clears it;
				     the up and down arrows, or the button between, step through its inversions. -->
				<div class="mt-1.5 flex items-center gap-1">
					<input
						class="h-6 w-full min-w-0 rounded border bg-transparent px-1.5 text-12px placeholder:opacity-60 {find.hint
							? 'border-red-400/70'
							: 'border-current/30'}"
						type="text"
						placeholder="Find a chord"
						aria-label="Find a chord"
						aria-invalid={find.hint ? "true" : undefined}
						autocomplete="off"
						autocapitalize="off"
						spellcheck="false"
						bind:value={() => finderText, setFinderText}
						onkeydown={onfinderkey}
					/>
					<!-- Both buttons are always there, so the field keeps its width: faint and disabled until a chord is found. -->
					<button
						class="grid h-6 w-6 shrink-0 place-items-center rounded border border-current/30 text-sky-300 enabled:hover:bg-white/10 disabled:opacity-20"
						type="button"
						disabled={!find.found}
						title={
							find.found
								? `Next inversion (${find.found.inversion + 1} of ${find.found.positions}; ↑ and ↓ in the field)`
								: "Type a chord's name to step through its inversions"
						}
						aria-label="Next inversion"
						onclick={() => stepInversion(1)}
					>
						<span class="i-ph-arrows-down-up text-12px" aria-hidden="true"></span>
					</button>
					<button
						class="grid h-6 w-6 shrink-0 place-items-center rounded border border-current/30 text-sky-300 enabled:hover:bg-white/10 disabled:opacity-20"
						type="button"
						disabled={!find.found}
						title={
							find.found ? `Play ${find.found.name} (Enter)` : "Type a chord's name to play it"
						}
						aria-label={find.found ? `Play ${find.found.name}` : "Play the chord"}
						onclick={() => void playFound()}
					>
						<span class="i-ph-play-fill text-11px" aria-hidden="true"></span>
					</button>
				</div>
			</div>
		</div>
	</div>

	<div class="grid grid-cols-1 gap-x-3 gap-y-4 max-w-full overflow-x-hidden @xl-flex">
		<!-- the controls -->
		<div
			class="grid-cols-[auto_1fr_auto_auto] gap-2 w-full grid place-content-start @xl-grid-cols-[auto_1fr_auto_auto_auto] @2xl-grid-cols-[auto_1fr_auto_auto_auto_auto_auto] @3xl-gap-3 @4xl-grid-cols-[auto_auto_auto_auto_auto_auto_auto_auto_1fr]"
		>
			<!-- power -->
			<!-- The switch shows at every width (iOS wakes the audio from it, docs/piano.md); the label from the widest. -->
			<div>
				<div class="hidden @4xl-block device-button-group-label text-dark @4xl-max-w-8">On</div>
				<!-- on / off -->
				<button
					class="w-8 device-button-sm @4xl-device-button-xs text-15px @4xl-text-14px {piano.on
						? 'text-accent'
						: ''}"
					type="button"
					aria-pressed={piano.on}
					aria-busy={piano.starting}
					title={piano.on ? "Turn the piano off" : "Turn the piano on"}
					onclick={() => void piano.setOn(!piano.on)}
				>
					<span
						class={piano.starting ? "i-ph-circle-notch animate-spin" : "i-ph-power"}
						aria-hidden="true"
					></span>
					<!-- <span class="hidden @2xl-inline-block @4xl-hidden">{piano.on ? "On" : "Off"}</span> -->
				</button>
			</div>

			<!-- instrument voice -->
			<div class="min-w-28 flex-none @2xl-text-14px">
				<div class="device-button-group-label text-dark hidden @4xl-block">Sound</div>
				<ComboBox
					ariaLabel="Sound"
					clearDefaultButtonClasses={true}
					popoverClasses="text-15px"
					buttonClasses="device-button-sm @4xl-device-button-xs px-3 text-15px @4xl-text-14px w-full"
					options={INSTRUMENT_OPTIONS}
					value={piano.instrument}
					onchange={(v) => piano.setInstrument(v as PianoInstrumentId)}
				/>
			</div>

			<!-- octave selector -->
			<div class="text-14px">
				<div class="device-button-group-label text-dark hidden @4xl-block">Octave</div>
				<div class="flex items-center gap-1 @2xl-gap-2 @4xl-gap-1" role="group" aria-label="Octave">
					<button
						class="min-w-8 device-button-sm @4xl-device-button-xs @4xl-min-w-8 px-2 @xl-px-3"
						type="button"
						disabled={piano.octave <= PIANO_OCTAVE_MIN}
						aria-label="Octave down"
						title="Octave down (arrow down)"
						onclick={() => piano.setOctave(piano.octave - 1)}
					>
						−
					</button>
					<span
						class="
							bg-dark
							inline-flex
							h-38.5px
							items-center
							justify-center
							min-w-10
							rounded-md
							select-none
							tabular-nums
							text-14px
							text-center
							@4xl-h-28px
							@4xl-min-w-9
							@4xl-text-14px
							{piano.on ? 'text-blue-100/90' : 'text-blue-100/20'} font-500"
					>
						C{piano.octave}
					</span>
					<button
						class="min-w-8 device-button-sm px-2 @xl-px-3 @4xl-min-w-8 @4xl-device-button-xs"
						type="button"
						disabled={piano.octave >= PIANO_OCTAVE_MAX}
						aria-label="Octave up"
						title="Octave up (arrow up)"
						onclick={() => piano.setOctave(piano.octave + 1)}
					>
						+
					</button>
				</div>
			</div>

			<!-- arpeggiator (docs/piano.md, "Arpeggiator"): a split button, Arp on the left, its settings on the caret; a double click latches. From the medium width; a phone has a section in the menu. -->
			<div class="hidden @2xl-block">
				<div class="device-button-group-label text-dark hidden @4xl-block">Arpeggio</div>
				<div class="flex gap-px" role="group" aria-label="Arpeggiator">
					{@render arpButton("rounded-r-none")}
					<ContextMenu
						ariaLabel="Arpeggiator settings"
						title="Rate, tempo, pattern, octaves, gate, swing, latch and bar alignment"
						iconClass="i-ph-caret-down"
						position="bottom left"
						buttonBaseClasses="device-button-sm px-2 !min-w-0 rounded-l-none @4xl-device-button-xs"
						popoverClasses="min-w-72 @xl-min-w-96 max-w-screen !h-540px !max-h-[calc(100%-0.5rem)] overflow-y-auto"
						items={[
							{ id: "arp-heading", kind: "heading", label: "Arpeggiator" },
							{ id: "arp-block", kind: "snippet", snippet: arpMenuBlock },
						]}
					/>
				</div>
			</div>

			<!-- key selector -->
			<!-- <div class="hidden @4xl-block [&_.device-button-group-label]-text-dark">
				{@render scaleGuidesMenuBlock()}
			</div> -->

			<!-- effects button -->
			<div class="hidden @2xl-block">
				<div class="device-button-group-label text-dark hidden @4xl-block">Effects</div>
				<!-- Reverb and delay in a menu, as the drum machine's; the button lights while either is up. -->
				<ContextMenu
					ariaLabel="Effects"
					title="Reverb and delay"
					iconClass="i-ph-lightning-bold"
					label="Effects"
					labelClasses="hidden @5xl-inline"
					position="bottom right"
					buttonBaseClasses="device-button-xs px-3 h-10 @4xl-h-7"
					buttonClasses={fxOn ? "text-accent" : ""}
					popoverClasses="min-w-72 @xl-min-w-96 max-w-lg !max-h-[calc(100%-0.5rem)] overflow-y-auto"
					items={[
						{ id: "effect-menu-heading", kind: "heading", label: "Effects" },
						{ id: "piano-fx", kind: "snippet", snippet: fxSlidersMenuBlock },
					]}
				/>
			</div>

			<!-- presets: five slot buttons and the manage menu (docs/piano.md, "Presets") -->
			{#if sitePresets}
				<div
					class="order-5 col-span-full @xl-order-none @xl-col-span-1 @2xl-order-none @4xl-block"
					bind:this={wideControls}
				>
					<div class="hidden @4xl-block device-button-group-label text-dark">Presets</div>
					<div class="flex gap-2 @sm-gap-2 @xl-gap-1 items-center">
						{@render slotButtons("device-button-xs w-8 h-10 @xl-h-10 @4xl-h-7")}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div onpointerdowncapture={freshSaveForm}>
							<ContextMenu
								ariaLabel="Manage presets"
								title="Save, name, share and manage presets"
								iconClass="i-ph-bookmarks-simple"
								position="bottom right"
								buttonBaseClasses="device-button-xs w-8 h-10 px-2 @xl-h-10 @xl-w-8 @2xl-w-8 @4xl-h-7"
								popoverClasses="min-w-80 !max-h-[calc(100%-0.5rem)] overflow-y-auto"
								bind:openState={saveOpen}
								items={[
									{ id: "presets-heading", kind: "heading", label: "Presets" },
									{ id: "presets-body", kind: "snippet", snippet: presetsMenuBlock },
								]}
							/>
						</div>
					</div>
				</div>
			{/if}

			<!-- controls block -->
			<div class="hidden @4xl-block place-content-start">
				<!-- label -->
				<div class="device-button-group-label text-dark">More</div>
				<div class="flex gap-1 items-end">
					<!-- sustain pedal -->
					<div class="hidden @4xl-block @4xl-w-32px">
						<div class="device-button-group-label text-dark sr-only">Pedal</div>
						<button
							class="device-button-xs {piano.sustain ? 'text-accent' : ''}"
							type="button"
							aria-pressed={piano.sustain}
							title="Sustain: notes ring on after you let go (hold the space bar)"
							onclick={() => piano.setSustain(!piano.sustain)}
						>
							<span class="i-ph-waves" aria-hidden="true"></span>
							<span class="sr-only">Sustain</span>
						</button>
					</div>

					<!-- midi -->
					<!-- no longer showing this button on device face at any size -->
					{#if midiSupported}
						<div class="hidden @4xl-w-32px">
							<div class="device-button-group-label text-dark @4xl-sr-only">MIDI</div>
							{@render midiButton("device-button-xs")}
						</div>
					{/if}

					<!-- hi-res -->
					<!-- no longer showing this button on device face at any size -->
					{#if samplesBase}
						<div class="hidden">
							<div class="device-button-group-label text-dark sr-only">Samples</div>
							{@render hiresButton("device-button-xs px-1 @4xl-w-8")}
						</div>
					{/if}

					<!-- scales guides -->
					<!-- no longer showing this button on device face at any size -->
					<div class="hidden">
						{@render scaleGuidesMenuBlock()}
					</div>

					<!-- Toggle computer key letter labels on piano keys -->
					<div class="hidden @4xl-block">
						<div class="device-button-group-label text-dark sr-only">Keys</div>
						<button
							class="device-button-xs {piano.labels ? 'text-accent' : ''}"
							type="button"
							aria-pressed={piano.labels}
							aria-label="Keyboard letters on the keys"
							title={
								piano.labels
									? "Hide the computer-key letters on the keys"
									: "Show the computer-key letters on the keys"
							}
							onclick={() => piano.setLabels(!piano.labels)}
						>
							<span class="i-ph-keyboard text-14px" aria-hidden="true"></span>
						</button>
					</div>

					<!-- share (Kevin): a short link that opens the piano with this sound, as the chord player's Share -->
					<div class="hidden @4xl-block @4xl-w-32px">
						<div class="device-button-group-label text-dark sr-only">Share</div>
						<button
							class="device-button-xs"
							type="button"
							aria-label="Share"
							title="Copy a link that opens the piano with this sound: the instrument, its effects and settings"
							onclick={() => void copyLink()}
						>
							<span class="i-ph-share-network text-14px" aria-hidden="true"></span>
						</button>
					</div>

					<!-- metronome (docs/piano.md, "Metronome"): the page's, in a menu -->
					{#if withMetronome}
						<div class="hidden @4xl-block @4xl-w-32px">
							<div class="device-button-group-label text-dark sr-only">Metronome</div>
							<ContextMenu
								ariaLabel="Metronome"
								title={
									metronome.running
										? `Metronome running at ${metronome.bpm} bpm`
										: "Metronome: tempo, tap and start"
								}
								iconClass="i-ph-metronome"
								position="bottom left"
								buttonBaseClasses="device-button-xs"
								buttonClasses={metronome.running ? "text-accent" : ""}
								popoverClasses="min-w-64"
								items={[
									{ id: "metronome-heading", kind: "heading", label: "Metronome" },
									{ id: "metronome-body", kind: "snippet", snippet: metronomeMenuBlock },
								]}
							/>
						</div>
					{/if}
				</div>
			</div>

			<!-- Settings menu -->
			<div class="@2xl-ml-auto @4xl-max-w-8 truncate">
				<div class="device-button-group-label text-dark hidden @4xl-block w-full truncate flex">
					<span>&nbsp;</span>
				</div>
				<ContextMenu
					ariaLabel="Levels and MIDI"
					title="Volume, reverb and MIDI"
					iconClass="i-ph-sliders-horizontal"
					position="bottom left"
					buttonBaseClasses="device-button-sm px-2 min-w-8 w-8 @4xl-w-8 @4xl-h-7"
					popoverClasses="max-w-screen min-w-72 w-420px @4xl-w-600px !max-h-[calc(100%-0.5rem)] overflow-y-auto"
					items={[{ id: "menu-sections", kind: "snippet", snippet: compactMenuBlock }]}
				/>
			</div>

			<!-- volume -->
			<label
				class="hidden w-36 @4xl-grid @4xl-grid-cols-1 @4xl-grid-rows-[auto_28px] @4xl-h-57.25px @4xl-max-w-280px @4xl-ml-auto @4xl-w-auto"
			>
				<span class="@4xl-device-button-group-label">Volume</span>
				<div class="flex items-center h-28px">
					<!-- {Math.round(piano.volume * 100)}% -->
					{@render volumeSlider()}
				</div>
			</label>
		</div>
	</div>

	<!-- the keys -->
	<div
		class="relative w-full select-none touch-none rounded-md overflow-hidden {vertical
			? 'h-[78vh] min-h-560px'
			: 'h-160px @xl-h-200px'}"
		role="group"
		aria-label="Keys"
		bind:this={board}
		{@attach measure}
		onpointerdown={pointerDown}
		onpointermove={pointerMove}
		onpointerup={pointerUp}
		onpointercancel={pointerUp}
	>
		{#each keys as key (key.midi)}
			{@const on = sounding.has(key.midi)}
			{@const guided = guide.has(key.midi)}
			{@const pc = key.midi % 12}
			{@const outKey = piano.dots && !!inKey && !inKey.has(pc)}
			{@const isRoot = !!piano.key && piano.key.root === pc}
			{@const degree = piano.key && piano.degrees ? degreeOf(pc, piano.key) : null}
			<button
				class="absolute flex items-center border border-oxford-950/60 text-11px font-500 transition-colors duration-75 {vertical
					? 'left-0 flex-row justify-end pr-3 gap-2'
					: 'top-0 flex-col justify-end pb-2'} {key.black
					? `z-10 ${vertical ? 'w-62% rounded-r' : 'h-60% rounded-b'} ${on ? 'bg-accent text-oxford' : guided ? 'bg-sky-500 text-oxford' : outKey ? 'bg-slate-800 text-slate-500' : 'bg-slate-900 text-slate-300 hover-bg-slate-800'}`
					: `${vertical ? 'w-full rounded-r-md' : 'h-full rounded-b-md'} ${on ? 'bg-accent text-oxford' : guided ? 'bg-sky-300 text-oxford' : outKey ? 'bg-slate-300 text-slate-500' : 'bg-slate-100 text-slate-500 hover-bg-white'}`}"
				style={
					vertical
						? `top: ${100 - key.left - key.width}%; height: ${key.width}%`
						: `left: ${key.left}%; width: ${key.width}%`
				}
				type="button"
				data-note={key.midi}
				data-guide={guided ? "" : undefined}
				aria-label={noteLabel(key.midi)}
				aria-pressed={on}
				tabindex="-1"
			>
				<!-- Show Dots: a mark on the scale's keys, stronger on the root. -->
				{#if piano.dots && inKey && !outKey}
					<span
						class="{vertical ? 'mr-auto ml-3' : 'mb-1'} block h-1.5 w-1.5 rounded-full {isRoot
							? 'bg-purple-500'
							: on
								? 'bg-blue-200'
								: key.black
									? 'bg-blue-400'
									: 'bg-blue-400'}"
						aria-hidden="true"
					></span>
				{/if}
				{#if vertical}
					{#if key.midi % 12 === 0}<span class="text-10px">{noteLabel(key.midi)}</span>{/if}
					{#if degree !== null}<span class="opacity-70">{degree}</span>{/if}
				{:else}
					<!-- Two fixed rows on every key, so the letters line up: the octave name (on the Cs) above, the letter or degree below. -->

					<span
						class="block h-3 leading-4 mb-2 {key.black
							? 'text-blue-400'
							: 'text-blue-400'} {degree === 1 || key.label === '1' ? '!text-purple-500' : ''}"
					>
						{degree !== null ? degree : piano.labels ? key.label : ""}
					</span>
					<span
						class="block h-4 text-10px leading-3 absolute top-2 w-full text-center text-blue-900"
					>
						{key.midi % 12 === 0 ? noteLabel(key.midi) : ""}
					</span>
				{/if}
			</button>
		{/each}
	</div>

	{#snippet hiresButton(classes?: string)}
		<button
			class="{classes} {hiresState === 'on' ? 'text-accent' : ''}"
			type="button"
			aria-pressed={hiresState === "on"}
			disabled={hiresState !== "off"}
			title={
				hiresState === "on"
					? piano.flac === false
						? "The full samples are in: six velocity layers and the release samples, as mp3 (this browser does not decode FLAC)"
						: "The lossless samples are in: six velocity layers and the release samples"
					: piano.instrument !== "grand"
						? "The Grand Piano's fullest samples; pressing this chooses the Grand Piano"
						: hiresCached
							? "The fullest samples, kept from last time (no download)"
							: piano.flac === false
								? `Download the fullest samples, ${mb(hiresBytes)}, once, as mp3 (this browser does not decode FLAC); the browser keeps them for next time`
								: `Download the lossless samples, ${mb(hiresBytes)}, once; the browser keeps them for next time`
			}
			onclick={() => piano.enableHires()}
		>
			<span
				class={hiresState === "loading" ? "i-ph-circle-notch animate-spin" : "i-ph-file-audio-fill"}
				aria-hidden="true"
			></span>
			<span class="">
				{hiresState === "on"
					? "High Fidelity Enabled"
					: hiresState === "loading"
						? `High Fidelity ${percent(piano.loadingTiers.hires)}`
						: hiresCached
							? "High Fidelity"
							: `Download High Fidelity Samples · ${mb(hiresBytes)}`}
			</span>
		</button>
	{/snippet}

	{#snippet shareMenuBlock()}
		<div class="px-3 pt-3 pb-1 grid gap-3 text-light">
			<button
				class="device-button-sm bg-slate-800 border justify-self-start"
				type="button"
				onclick={() => void copyLink()}
			>
				<span class="i-ph-share-network" aria-hidden="true"></span>
				Copy link
			</button>
			<p class="text-12px opacity-70 whitespace-normal">
				A short link that opens the piano with this sound: the instrument, its effects and settings.
			</p>
		</div>
	{/snippet}
	{#snippet hiresButtonMenuBlock()}
		<div class="px-3 pt-3 grid grid-cols-2 w-full text-blue-100/90">
			{@render hiresButton("device-button-sm bg-slate-800 border")}
		</div>
	{/snippet}

	{#snippet fxSlidersMenuBlock()}
		<PianoEffectsMenu />
	{/snippet}

	{#snippet metronomeControls(classes: string)}
		<div class="flex items-stretch gap-1" aria-label="Metronome">
			<button
				class="{classes} {metronome.running ? 'text-accent' : ''}"
				type="button"
				aria-pressed={metronome.running}
				title={metronome.running ? "Stop the metronome" : "Start the metronome"}
				aria-label={metronome.running ? "Stop the metronome" : "Start the metronome"}
				onclick={() => metronome.toggle()}
			>
				<span
					class="i-ph-metronome {metronome.running && metronome.beat === 0
						? 'scale-125'
						: ''} transition-transform"
					aria-hidden="true"
				></span>
			</button>
			<input
				class="{classes} w-14 !px-1 text-center tabular-nums bg-slate-900"
				type="number"
				min={BPM_MIN}
				max={BPM_MAX}
				step="1"
				value={metronome.bpm}
				onchange={(e) => metronome.setBpm(Number(e.currentTarget.value))}
				aria-label="Tempo in beats per minute"
				title="Tempo, in beats per minute"
			/>
			<button
				class="{classes} px-2"
				type="button"
				onclick={() => metronome.tap()}
				title="Tap the tempo"
			>
				Tap
			</button>
		</div>
	{/snippet}

	{#snippet metronomeMenuBlock()}
		<div class="px-3 pt-3 grid grid-cols-1 gap-3 w-full text-blue-100/90">
			{@render metronomeControls("device-button-sm bg-slate-800 border")}
			{#if metronome.running}
				<div class="text-12px opacity-70 tabular-nums">
					beat {metronome.beat + 1} of {metronome.beatsPerBar}
				</div>
			{/if}
		</div>
	{/snippet}

	{#snippet section(title: string, body: Snippet, open = false)}
		<details
			class="group border-t border-current/10 first-of-type-border-t-0"
			name="piano-compact-menu"
			{open}
		>
			<summary
				class="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer select-none text-11px uppercase tracking-wider text-light list-none [&::-webkit-details-marker]-hidden"
			>
				<span>{title}</span>
				<span
					class="i-ph-caret-down text-14px opacity-70 transition-transform group-open-rotate-180"
					aria-hidden="true"
				></span>
			</summary>
			<div class="pb-3 bg-black/40 px-3 text-0.9em">{@render body()}</div>
		</details>
	{/snippet}

	{#snippet arpButton(classes: string)}
		<button
			class="device-button-sm px-3 @4xl-device-button-xs {classes} {piano.arpeggiator.on
				? 'text-accent'
				: ''}"
			type="button"
			aria-pressed={piano.arpeggiator.on}
			title={
				(piano.arpeggiator.on
					? "Arpeggiator on: held keys play one at a time; click to play them together"
					: "Arpeggiator: held keys play one at a time in time with the tempo") +
				(piano.arpeggiator.latch
					? "; latched (double-click to unlatch)"
					: "; double-click to latch it on")
			}
			aria-label="Arpeggiator"
			onclick={arpClick}
		>
			<span
				class={
					piano.arpeggiator.on && piano.arpeggiator.latch
						? "i-ph-lock-simple-fill"
						: "i-ph-wave-sawtooth-bold"
				}
				aria-hidden="true"
			></span>
			<span class="hidden @5xl-inline">Arp</span>
		</button>
	{/snippet}
	{#snippet arpMenuBlock()}
		<!-- The key (Kevin: where to set it for the chords a single key plays), the same choice as the Key button's, lighting the scale on the keys too. -->
		<div class="px-3 pt-3 grid gap-3 text-blue-100/90">
			<div class="grid grid-cols-2 gap-3">
				<div>
					<span class="block mb-2">Key <InfoTip text="The song's key" /></span>
					<ComboBox
						ariaLabel="Key"
						clearDefaultButtonClasses={true}
						buttonClasses="w-full device-button-xs border"
						popoverClasses="text-blue-100 [&_li]-bg-blue-100/10 min-w-auto"
						options={ROOT_OPTIONS}
						value={String(piano.key?.root ?? 0)}
						onchange={(v) => setKeyRoot(Number(v))}
					/>
				</div>
				<div>
					<span class="block mb-2">
						Scale <InfoTip text="The scale for the arpeggiations to follow." />
					</span>
					<ComboBox
						ariaLabel="Scale"
						clearDefaultButtonClasses={true}
						buttonClasses="w-full device-button-xs border"
						popoverClasses="text-blue-100 [&_li]-bg-blue-100/10 min-w-auto"
						options={MODE_OPTIONS}
						value={piano.key?.mode ?? "major"}
						onchange={(v) => setKeyMode(v as ScaleModeId)}
					/>
				</div>
			</div>
		</div>
		<hr class="border-current/30 mt-4" />
		<ArpeggiatorMenu arp={piano.arpeggiator} />
	{/snippet}
	{#snippet arpSection()}
		<div class="grid gap-3">
			{@render arpButton("justify-self-start")}
			{@render arpMenuBlock()}
		</div>
	{/snippet}

	{#snippet compactMenuBlock()}
		<div class="grid grid-cols-1 -mt-3">
			<div class="contents @4xl-hidden">
				{#if withMetronome}{@render section("Metronome", metronomeMenuBlock)}{/if}
			</div>
			<div class="contents @4xl-hidden">
				{@render section("Volume", volumeSliderMenuBlock, true)}
			</div>
			<div class="contents @2xl-hidden">{@render section("Arpeggiator", arpMenuBlock)}</div>
			<div class="contents @2xl-hidden">{@render section("Effects", fxSlidersMenuBlock)}</div>
			<div class="contents">{@render section("Fidelity", hiresButtonMenuBlock)}</div>
			<div class="contents">{@render section("Midi", midiButtonMenuBlock)}</div>
			<div class="contents">{@render section("Scale Guides", scaleGuidesMenuBlock)}</div>
			<div class="contents">{@render section("Share", shareMenuBlock)}</div>
		</div>
	{/snippet}

	{#snippet slotButtons(classes: string)}
		{#each SLOT_NUMBERS as n (n)}
			{@const p = slots[n - 1]}
			<button
				class="{classes} {activeSlot === n - 1 ? 'text-accent' : ''} {p ? '' : 'opacity-50'}"
				type="button"
				aria-pressed={activeSlot === n - 1}
				aria-label="Preset {n}{p ? `: ${p.name}` : ' (empty)'}"
				title={
					p
						? `${p.name} (⌘-click or hold to save here)`
						: `Empty preset ${n}: click to save the sound here`
				}
				onclick={(e) => slotClick(e, n)}
				onpointerdown={holdStart}
				onpointerup={holdEnd}
				onpointerleave={holdEnd}
				onpointercancel={holdEnd}
				oncontextmenu={(e) => e.preventDefault()}
			>
				{n}
			</button>
		{/each}
	{/snippet}

	{#snippet presetsMenuBlock()}
		<div
			class="px-3 pt-2 grid grid-cols-1 gap-3 text-13px text-blue-100/90 [&_span.device-button-label]-(block mb-1)"
		>
			<!-- save -->
			<form
				class="grid gap-2"
				onsubmit={(e) => {
					e.preventDefault();
					void savePreset();
				}}
			>
				<label class="block">
					<span class="device-button-label">Name</span>
					<input
						class="w-full rounded-md bg-slate-900 border border-current/20 px-2 py-1.5 text-14px"
						type="text"
						maxlength="120"
						placeholder="Warm hall, Chapel organ…"
						bind:value={saveName}
						aria-label="Preset name"
					/>
				</label>
				<div>
					<span class="device-button-label">Slot</span>
					<div class="flex gap-1" role="group" aria-label="Save to slot">
						{#each SLOT_NUMBERS as n (n)}
							<button
								class="device-button-xs w-8 border {saveSlot === n ? 'text-accent' : ''}"
								type="button"
								aria-pressed={saveSlot === n}
								onclick={() => (saveSlot = saveSlot === n ? null : n)}
							>
								{n}
							</button>
						{/each}
					</div>
				</div>
				<div class="flex flex-wrap gap-2 items-center">
					<button
						class="device-button-xs px-3 border"
						type="submit"
						disabled={saving || (!account?.canEdit && !saveSlot)}
						title={
							account?.canEdit
								? "Keep the sound as a preset in the account"
								: "Keep the sound on this slot in this browser"
						}
					>
						{account?.canEdit ? "Save" : "Save in this browser"}
					</button>
					{#if presetAdmin}
						<button
							class="device-button-xs px-3 border"
							type="button"
							disabled={saving || !saveSlot}
							title="What every visitor's button holds until they save their own"
							onclick={() => void saveSitePreset()}
						>
							Save as site default
						</button>
					{/if}
					<button
						class="device-button-xs px-3 border"
						type="button"
						title="A link that opens the piano with this sound"
						onclick={() => void copyLink()}
					>
						<span class="i-ph-link" aria-hidden="true"></span>
						Copy link
					</button>
				</div>
				{#if !account}
					<div class="text-12px opacity-70">
						{account === null && saveSlot === null
							? "Choose a slot: signed out, presets live on the five buttons in this browser. Sign in to keep more and share them with your band."
							: "Signed out, a preset lives in this browser only. Sign in to keep more and share them with your band."}
					</div>
				{:else if !account.canEdit}
					<div class="text-12px opacity-70">
						Viewers can load the account's presets, not save them.
					</div>
				{/if}
			</form>

			<!-- the slots as they stand -->
			<div>
				<span class="device-button-label">On the buttons</span>
				<ul class="m-0 p-0 list-none grid gap-1">
					{#each SLOT_NUMBERS as n (n)}
						{@const p = slots[n - 1]}
						<li class="flex items-center gap-2">
							<span class="w-5 text-center opacity-70">{n}</span>
							{#if p}
								<button
									class="flex-1 min-w-0 text-left truncate hover-text-accent {activeSlot === n - 1
										? 'text-accent'
										: ''}"
									type="button"
									title="Load this preset"
									onclick={() => loadPreset(p)}
								>
									{p.name}
								</button>
								<span class="text-11px opacity-50">
									{p.source === "site" ? "site" : p.source === "browser" ? "this browser" : ""}
								</span>
								<button
									class="opacity-70 hover-opacity-100 inline-grid place-items-center w-6 h-6 text-14px shrink-0"
									type="button"
									title="Copy a link to this preset"
									aria-label="Copy a link to {p.name}"
									onclick={() => void copyLink(p)}
								>
									<span class="i-ph-link" aria-hidden="true"></span>
								</button>
								{#if p.source === "browser"}
									<button
										class="opacity-70 hover-opacity-100 inline-grid place-items-center w-6 h-6 text-14px shrink-0"
										type="button"
										title="Back to the site's preset"
										aria-label="Clear preset {n} in this browser"
										onclick={() => clearBrowserSlot(n)}
									>
										<span class="i-ph-x" aria-hidden="true"></span>
									</button>
								{:else if p.source === "site" && presetAdmin}
									<button
										class="opacity-70 hover-opacity-100 inline-grid place-items-center w-6 h-6 text-14px shrink-0"
										type="button"
										title="Clear the site's preset"
										aria-label="Clear site preset {n}"
										onclick={() => void clearSitePreset(n)}
									>
										<span class="i-ph-x" aria-hidden="true"></span>
									</button>
								{/if}
							{:else}
								<span class="flex-1 opacity-50">empty</span>
							{/if}
						</li>
					{/each}
				</ul>
			</div>

			<!-- a system admin: the site's five defaults in full, whatever the buttons show (presetAdmin) -->
			{#if presetAdmin}
				<div>
					<span class="device-button-label">Site defaults</span>
					<ul class="m-0 p-0 list-none grid gap-1" aria-label="Site presets">
						{#each SLOT_NUMBERS as n (n)}
							{@const p = site[n - 1] ?? null}
							<li class="flex items-center gap-1">
								<span class="w-5 text-center opacity-70">{n}</span>
								{#if p}
									<button
										class="flex-1 min-w-0 text-left truncate hover-text-accent"
										type="button"
										title="Load the site's preset"
										onclick={() => loadPreset(p)}
									>
										{p.name}
									</button>
								{:else}
									<span class="flex-1 opacity-50">empty</span>
								{/if}
								<button
									class="opacity-70 hover-opacity-100 inline-grid place-items-center w-6 h-6 text-14px shrink-0"
									type="button"
									title="Save the current sound as site preset {n}"
									aria-label="Save the current sound as site preset {n}"
									onclick={() => void siteSaveHere(n)}
								>
									<span class="i-ph-floppy-disk" aria-hidden="true"></span>
								</button>
								<button
									class="opacity-70 hover-opacity-100 inline-grid place-items-center w-6 h-6 text-14px shrink-0 disabled:opacity-20"
									type="button"
									disabled={!p}
									title="Rename site preset {n}"
									aria-label="Rename site preset {n}"
									onclick={() => void siteRename(n)}
								>
									<span class="i-ph-pencil-simple" aria-hidden="true"></span>
								</button>
								<button
									class="opacity-70 hover-opacity-100 inline-grid place-items-center w-6 h-6 text-14px shrink-0 disabled:opacity-20"
									type="button"
									disabled={n === 1 || (!p && !site[n - 2])}
									title="Move site preset {n} up"
									aria-label="Move site preset {n} up"
									onclick={() => void siteMove(n, -1)}
								>
									<span class="i-ph-arrow-up" aria-hidden="true"></span>
								</button>
								<button
									class="opacity-70 hover-opacity-100 inline-grid place-items-center w-6 h-6 text-14px shrink-0 disabled:opacity-20"
									type="button"
									disabled={n === PIANO_PRESET_SLOTS || (!p && !site[n])}
									title="Move site preset {n} down"
									aria-label="Move site preset {n} down"
									onclick={() => void siteMove(n, 1)}
								>
									<span class="i-ph-arrow-down" aria-hidden="true"></span>
								</button>
								<button
									class="opacity-70 hover-opacity-100 inline-grid place-items-center w-6 h-6 text-14px shrink-0 disabled:opacity-20"
									type="button"
									disabled={!p}
									title="Clear site preset {n}"
									aria-label="Clear site preset {n}"
									onclick={() => void clearSitePreset(n)}
								>
									<span class="i-ph-x" aria-hidden="true"></span>
								</button>
							</li>
						{/each}
					</ul>
					<p class="text-12px opacity-70 mt-1">
						What every visitor's buttons hold until they save their own; the list above shows yours.
					</p>
				</div>
			{/if}

			<!-- the account's library -->
			{#if account}
				<div>
					<span class="device-button-label">Saved in {account.name} · {saved.length}</span>
					{#if saved.length > 5}
						<input
							class="w-full rounded-md bg-slate-900 border border-current/20 px-2 py-1 text-13px mb-2"
							type="search"
							placeholder="Search presets"
							bind:value={search}
							aria-label="Search presets"
						/>
					{/if}
					<ul class="m-0 p-0 list-none grid gap-1 max-h-60 overflow-y-auto">
						{#each filtered as p (p.id)}
							<li class="flex items-center gap-2">
								<button
									class="flex-1 min-w-0 text-left truncate hover-text-accent {pianoPresetKey(
										p.data,
									) === currentKey
										? 'text-accent'
										: ''}"
									type="button"
									title="Load this preset"
									onclick={() => loadPreset(p)}
								>
									{p.name}
								</button>
								{#if account.canEdit}
									<div class="w-14 shrink-0" title="The button this preset sits on">
										<ComboBox
											ariaLabel="Slot for {p.name}"
											buttonClasses="!px-2 !py-0.5 !text-12px w-full"
											options={SLOT_OPTIONS}
											value={p.slot ? String(p.slot) : ""}
											onchange={(v) => void placeSaved(p, v ? Number(v) : null)}
										/>
									</div>
								{:else if p.slot}
									<span class="text-11px opacity-50">slot {p.slot}</span>
								{/if}
								<button
									class="opacity-70 hover-opacity-100 inline-grid place-items-center w-6 h-6 text-14px shrink-0"
									type="button"
									title="Copy a link to this preset"
									aria-label="Copy a link to {p.name}"
									onclick={() => void copyLink(p)}
								>
									<span class="i-ph-link" aria-hidden="true"></span>
								</button>
								{#if account.canEdit}
									<button
										class="opacity-70 hover-opacity-100 inline-grid place-items-center w-6 h-6 text-14px shrink-0"
										type="button"
										title="Rename"
										aria-label="Rename {p.name}"
										onclick={() => void renameSaved(p)}
									>
										<span class="i-ph-pencil-simple" aria-hidden="true"></span>
									</button>
									<button
										class="opacity-70 hover-opacity-100 inline-grid place-items-center w-6 h-6 text-14px shrink-0"
										type="button"
										title="Delete"
										aria-label="Delete {p.name}"
										onclick={() => void deleteSaved(p)}
									>
										<span class="i-ph-trash" aria-hidden="true"></span>
									</button>
								{/if}
							</li>
						{:else}
							<li class="opacity-60">{search ? "No preset matches" : "No presets saved yet"}</li>
						{/each}
					</ul>
				</div>
			{/if}
		</div>
	{/snippet}

	{#snippet volumeSlider()}
		<input
			class="w-full accent-maximumYellow"
			type="range"
			min="0"
			max="100"
			step="1"
			value={Math.round(piano.volume * 100)}
			oninput={(e) => piano.setVolume(Number(e.currentTarget.value) / 100)}
			aria-label="Volume"
		/>
	{/snippet}

	{#snippet volumeSliderMenuBlock()}
		<div class="px-3 pt-3 [&_span]-(block mb-2 text-blue-100/90) grid grid-cols-1 gap-y-2 mb-4">
			<label class="block">
				<span class="device-button-label">Volume · {Math.round(piano.volume * 100)}%</span>
				{@render volumeSlider()}
			</label>
		</div>
	{/snippet}

	{#snippet scaleGuidesMenuBlock()}
		<div
			class="grid grid-cols-2 gap-y-3 gap-x-3 px-3 min-w-200px pt-3 pb-8 text-blue-100/90 text-14px w-full"
		>
			<!-- select a key -->
			<div>
				<span class="block mb-2">Key</span>
				<ComboBox
					ariaLabel="Key"
					clearDefaultButtonClasses={true}
					buttonClasses="w-full device-button-sm bg-slate-800 border"
					popoverClasses="text-blue-100 [&_li]-bg-blue-100/10 min-w-auto"
					options={ROOT_OPTIONS}
					value={String(piano.key?.root ?? 0)}
					onchange={(v) => setKeyRoot(Number(v))}
				/>
			</div>
			<!-- select scale -->
			<div class="w-full">
				<span class="block mb-2">Scale</span>
				<ComboBox
					ariaLabel="Scale"
					clearDefaultButtonClasses={true}
					buttonClasses="w-full device-button-sm bg-slate-800 border"
					popoverClasses="text-blue-100 [&_li]-bg-blue-100/10 min-w-auto"
					options={MODE_OPTIONS}
					value={piano.key?.mode ?? "major"}
					onchange={(v) => setKeyMode(v as ScaleModeId)}
				/>
			</div>
			<!-- toggle dots -->
			<div>
				<span class="block mb-2">Show Dots Guide</span>
				<button
					class="w-full device-button-sm bg-slate-800 border px-3 disabled:opacity-40 {piano.dots
						? 'text-accent'
						: ''}"
					type="button"
					aria-pressed={piano.dots}
					disabled={!piano.key}
					title="Mark the keys in the key, the root stronger"
					onclick={() => piano.setDots(!piano.dots)}
				>
					Dots
				</button>
			</div>
			<!-- toggle numbers -->
			<div>
				<span class="block mb-2">Show Numbers Guide</span>
				<button
					class="w-full device-button-sm bg-slate-800 border px-3 disabled:opacity-40 {piano.degrees
						? 'text-accent'
						: ''}"
					type="button"
					aria-pressed={piano.degrees}
					disabled={!piano.key}
					title="Number the keys by their degree in the key"
					onclick={() => piano.setDegrees(!piano.degrees)}
				>
					1–7
				</button>
			</div>

			<hr class="border-current/10 col-span-full" />
			<div class="w-full">
				<span class="block mb-2">Toggle Guides</span>
				<button
					class="w-full device-button-sm bg-slate-800 border px-3"
					type="button"
					onclick={() => {
						piano.setDegrees(false);
						piano.setDots(false);
					}}
				>
					Turn Off All Guides
				</button>
			</div>
		</div>
	{/snippet}

	{#snippet midiButton(buttonClasses?: string)}
		{#if piano.midi.status === "on"}
			<button
				class="text-accent {buttonClasses}"
				type="button"
				title={
					piano.midi.inputs.length
						? `Listening to ${piano.midi.inputs.join(", ")}`
						: "Listening; plug a controller in"
				}
				onclick={() => piano.disconnectMidi()}
			>
				<span class="i-ph-usb" aria-hidden="true"></span>
				<span class="">{piano.midi.inputs.length ? "Connected" : "No Controller"}</span>
			</button>
		{:else}
			<button
				class={buttonClasses}
				type="button"
				title="Play from a MIDI keyboard or pad (the browser asks once)"
				onclick={() => void piano.connectMidi()}
			>
				<span class="i-ph-usb" aria-hidden="true"></span>
				<span class="">
					{piano.midi.status === "denied" ? "MIDI refused" : "Enable MIDI Control"}
				</span>
			</button>
		{/if}
	{/snippet}

	{#snippet midiButtonMenuBlock()}
		<div class="px-3 pt-3 grid grid-cols-2 w-full text-blue-100/90">
			{@render midiButton("device-button-sm bg-slate-800 border")}
		</div>
	{/snippet}

	<!-- user tips -->
	<div
		aria-label="Keyboard shortcuts"
		class="absolute bottom-3 left-5 hidden @xl-flex flex-wrap justify-center gap-x-4 gap-y-1 text-12px text-dark [&_kbd]-(inline-block rounded border border-current/40 px-1.5 py-px font-mono text-11px leading-tight)"
	>
		<span><kbd>Space</kbd> sustain</span>
		<span><kbd>Esc</kbd> all off</span>
		<span><kbd>↑</kbd><kbd>↓</kbd> octave</span>
	</div>

	<!-- branding, as the other devices wear it -->
	<div
		class="absolute bottom-3 right-5 text-12px uppercase font-sans text-oxford text-shadow opacity-90 font-600 select-none pointer-events-none"
	>
		SS Keys 001
	</div>
</div>
