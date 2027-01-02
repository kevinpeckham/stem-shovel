<script lang="ts">
	import LevelMeter from "#lib/components/LevelMeter.svelte";
	import { stepZoom } from "#lib/utils/stepZoom.js";
	import { MAX_PX_PER_SECOND, MIN_PX_PER_SECOND, ZOOM_STEP } from "#lib/constants/timelineZoom.js";
	import ChordPlayer from "#lib/components/ChordPlayer.svelte";
	import ContextMenu from "#lib/components/ContextMenu.svelte";
	import DrumMachine from "#lib/components/DrumMachine.svelte";
	import IconDrumKit from "#lib/components/IconDrumKit.svelte";
	import Piano from "#lib/components/Piano.svelte";
	import PracticeAmp from "#lib/components/PracticeAmp.svelte";
	import TunerPanel from "#lib/components/TunerPanel.svelte";
	import { amp } from "#lib/audio/amp.svelte.js";
	import FloatingPanel from "#lib/components/FloatingPanel.svelte";
	import IdeaDocTabs from "#lib/components/IdeaDocTabs.svelte";
	import IdeaDocs from "#lib/components/IdeaDocs.svelte";
	import InputSourceSettings from "#lib/components/InputSourceSettings.svelte";
	import Metronome from "#lib/components/Metronome.svelte";
	import PageCopyHeader from "#lib/components/PageCopyHeader.svelte";
	import PageCopySection from "#lib/components/PageCopySection.svelte";
	import StudioChartSections from "#lib/components/StudioChartSections.svelte";
	import StudioTimeline from "#lib/components/StudioTimeline.svelte";
	import ExportPanel from "#lib/components/ExportPanel.svelte";
	import LibraryPanel from "#lib/components/LibraryPanel.svelte";
	import MixerConsole from "#lib/components/MixerConsole.svelte";
	import MixerStage from "#lib/components/MixerStage.svelte";
	import StudioTrackMenu from "#lib/components/StudioTrackMenu.svelte";
	import { studioMixerModel } from "#lib/audio/mixerModel.js";
	import { chordPlayer } from "#lib/audio/chordPlayer.svelte.js";
	import { drumMachine } from "#lib/audio/drumMachine.svelte.js";
	import { inputSources } from "#lib/audio/inputs.svelte.js";
	import { metronome } from "#lib/audio/metronome.svelte.js";
	import { chordPiano, piano } from "#lib/audio/piano.svelte.js";
	import { isInstrument, studio, type StudioTake } from "#lib/audio/studio.svelte.js";
	import StudioLoadProgress from "#lib/components/StudioLoadProgress.svelte";
	import { stemsLoadedText } from "#lib/utils/stemsLoadedText.js";
	import {
		bundleExport,
		exportSong,
		type ExportFile,
		type ExportOptions,
	} from "#lib/audio/studioExport.js";
	import { StudioQueue } from "#lib/audio/studioQueue.svelte.js";
	import { STUDIO_MEMORY_WARNING_BYTES, STUDIO_SAMPLE_RATES } from "#lib/constants/studio.js";
	import { audioSampleRate } from "#lib/utils/audioSampleRate.js";
	import { formatKhz } from "#lib/utils/formatKhz.js";
	import { songSampleRate } from "#lib/utils/songSampleRate.js";
	import { DEMO_ACCEPT, DEMO_FORMATS } from "#lib/constants/demoFormats.js";
	import { parseMidi } from "#lib/audio/midi.js";
	import { encodeMp3 } from "#lib/audio/encodeMp3.js";
	import PianoRoll from "#lib/components/PianoRoll.svelte";
	import { MAX_TAKE_BYTES } from "#lib/constants/takeLimits.js";
	import {
		createIdea,
		deleteIdeaNow,
		renameIdea,
		saveIdeaInstruments,
		saveIdeaNotes,
	} from "#lib/remote/ideas.remote.js";
	import {
		autosaveArrangement,
		deleteStudioRevision,
		deleteStudioSource,
		renameStudioRevision,
		restoreStudioRevision,
		saveStudioRevision,
		setStudioShared,
		studioRevisionData,
		studioSong,
		importSongStems,
		createSongWithChanges,
		saveDawproject,
	} from "#lib/remote/studio.remote.js";
	import {
		createStudioComment,
		deleteStudioComment,
		studioComments,
	} from "#lib/remote/studioComments.remote.js";
	import StudioComments from "#lib/components/StudioComments.svelte";
	import { StudioPersistence } from "#lib/audio/studioPersistence.svelte.js";
	import {
		LOCAL_SONG,
		clearLocalSong,
		loadLocalSong,
		localSourceViews,
		saveLocalSong,
	} from "#lib/audio/studioLocal.js";
	import { diffArrangements } from "#lib/utils/diffArrangements.js";
	import type { StudioCommentView } from "#lib/val/StudioSchema.js";
	import { notify } from "#lib/state/notifications.svelte.js";
	import { copyShortLink } from "#lib/utils/copyShortLink.js";
	import {
		postJson,
		uploadDemoFile,
		uploadStemFile,
		type DemoReservation,
		type Reservation,
	} from "#lib/upload.js";
	import { errorMessage } from "#lib/utils/errorMessage.js";
	import { orNotify } from "#lib/utils/orNotify.js";
	import { formatBytes } from "#lib/utils/formatBytes.js";
	import { songChangeValueError } from "#lib/utils/songChangeValueError.js";
	import { studioChangesToSong } from "#lib/utils/studioChanges.js";
	import { downloadBlob } from "#lib/utils/downloadBlob.js";
	import { formatTime } from "#lib/utils/formatTime.js";
	import { barAt } from "#lib/audio/measures.js";
	import { warpUniformRatio } from "#lib/audio/warp.js";
	import { isTextEntry } from "#lib/utils/isTextEntry.js";
	import type { IdeaInstruments } from "#lib/val/IdeaSchema.js";
	import type {
		StudioClip,
		StudioInputSource,
		StudioSongView,
		StudioTrack,
	} from "#lib/val/StudioSchema.js";
	import { refreshAll, replaceState } from "$app/navigation";
	import { page } from "$app/state";
	import { onMount, untrack } from "svelte";

	/**
	 * Dawn, the multitrack recorder (docs/multitrack-recorder.md; "Studio" in the code): the user's own multitrack
	 * recorder. A song is an idea of kind "song"; its arrangement autosaves
	 * as it changes and can be kept under a name as a revision; its takes
	 * upload through a queue as sources. The device holds the transport and
	 * the timeline; the songs, the notes, the inputs and the metronome live
	 * in panels as on the looper page.
	 */
	let { data } = $props();
	if (import.meta.env.DEV && typeof window !== "undefined")
		Object.assign(window, {
			__studio: studio,
			__inputs: inputSources,
			__metronome: metronome,
			__piano: piano,
			__chordPiano: chordPiano,
			__chords: chordPlayer,
			__drums: drumMachine,
		});

	// ── The song open on the device ────────────────────────────────────────
	const LAST_KEY = "stemshovel.studio.last-song";
	let songId = $state<string | null>(null);
	let song = $derived(data.songs.find((s) => s.id === songId) ?? null);
	let title = $state("");
	let notes = $state("");
	/** The song's barmark chord chart (signed in only: a song kept in the browser has none). */
	let chart = $state("");
	/** Which of the song's documents the notes panel shows. */
	let doc = $state<"notes" | "chart">("notes");
	let notesKey = $state(0);
	// ── The song kept in the browser (studioLocal.ts; docs/multitrack-recorder.md, "Signed out"): a visitor, or a member of no editing account ──
	const local = $derived(!data.account);
	const signInHref = "/sign-in?next=%2Fmultitrack-recorder";
	/** The browser-kept song came back on this visit ("back from last time"). */
	let localBack = $state(false);
	/** A browser-kept song found after sign-in, offered into the account ("Into the account"). */
	let keptOffer = $state<{ title: string; takes: number } | null>(null);
	let keptBusy = $state(false);
	let localNotesTimer: ReturnType<typeof setTimeout> | null = null;
	function saveLocalNow() {
		return saveLocalSong({
			title,
			notes,
			arrangement: $state.snapshot(studio.arrangement),
			savedAt: Date.now(),
		});
	}
	/** The browser-kept song onto the device: its arrangement from the store, its recordings from the queue's kept items. */
	async function openLocalSong() {
		const saved = await loadLocalSong();
		const kept = await queue.restore();
		const sources = localSourceViews(kept);
		songId = null;
		title = saved?.title ?? "";
		notes = saved?.notes ?? "";
		chart = "";
		notesKey++;
		selected = null;
		persistence.open(0);
		loadedKey = LOCAL_SONG;
		localBack = !!saved || kept.length > 0;
		await studio.load({ current: saved?.arrangement ?? null, sources });
	}
	/** Signed in with an account: a song kept here from before is offered into it. */
	async function findKeptSong() {
		const kept = await queue.restore();
		const saved = await loadLocalSong();
		if (!kept.length && !saved?.arrangement.clips.length) return;
		keptOffer = { title: saved?.title || "Untitled", takes: kept.length };
	}
	/** The kept song becomes a song of the account: made, its arrangement and notes saved, its recordings adopted by the queue (uploaded in order), and opened here playing from the blobs meanwhile. */
	async function saveKept() {
		if (!data.account) return;
		keptBusy = true;
		try {
			if (studio.running) studio.stop();
			await autosaveNow();
			const saved = await loadLocalSong();
			const kept = queue.kept;
			const created = await createIdea({
				accountId: data.account.id,
				title: saved?.title.trim() || defaultTitle(),
				kind: "song",
			});
			if (saved)
				await autosaveArrangement({ ideaId: created.id, data: saved.arrangement, base: 0 });
			if (saved?.notes.trim()) await saveIdeaNotes({ id: created.id, markdown: saved.notes });
			const sources = localSourceViews(kept);
			await queue.adopt(created.id);
			await clearLocalSong();
			keptOffer = null;
			await refreshAll();
			const fresh = data.songs.find((x) => x.id === created.id);
			if (fresh) openSong({ ...fresh, sources: [...fresh.sources, ...sources] });
			notify(
				`“${created.title}” is in ${data.account.name}${kept.length ? `; ${kept.length} ${kept.length === 1 ? "recording is" : "recordings are"} uploading` : ""}`,
			);
		} catch (e) {
			notify(`Could not save the song: ${errorMessage(e)}`, { kind: "error" });
		} finally {
			keptBusy = false;
		}
	}
	async function discardKept() {
		if (
			!confirm("Discard the song kept in this browser, recordings and all? This cannot be undone.")
		)
			return;
		await queue.discardKept();
		await clearLocalSong();
		keptOffer = null;
	}
	/** Signed out: a fresh song means the kept one goes. */
	async function startOverLocal(ask = true) {
		if (ask && !confirm("Start over? The song kept in this browser, recordings and all, goes."))
			return;
		if (studio.running) studio.stop();
		persistence.cancel();
		await queue.discardKept();
		await clearLocalSong();
		title = "";
		notes = "";
		chart = "";
		notesKey++;
		selected = null;
		localBack = false;
		persistence.open(0);
		await studio.load({ current: null, sources: [] });
	}
	/** The song the engine holds ("" for none); starts unset so the first open always loads. */
	let loadedKey = "unloaded";
	let selected = $state<string | null>(null);
	/** Every selected clip (D4): Shift-click in the timeline adds; the tools below act on them all. */
	let selectedIds = $state<string[]>([]);
	let pxPerSecond = $state(40);
	/** Tracks (the lanes), the Stage (docs/visual-mixer.md) or the Mixer (docs/dawn-daw-plan.md, D2): remembered in this browser. */
	const VIEW_KEY = "stemshovel.studio.view";
	type StudioView = "tracks" | "stage" | "mixer";
	let view = $state<StudioView>("tracks");
	function setView(v: StudioView) {
		view = v;
		try {
			localStorage.setItem(VIEW_KEY, v);
		} catch {
			// no storage: the choice lasts for this page
		}
	}
	const stageModel = studioMixerModel(studio);

	// ── Collaboration (docs/dawn-daw-plan.md, D7) ────────────────────────
	let comments = $state<StudioCommentView[]>([]);
	let commentsOpen = $state(false);
	let commentsBusy = $state(false);
	const me = $derived(data.user?.id ?? "");
	const isAdmin = $derived(
		data.memberships?.some(
			(m) => m.accountId === data.account?.id && (m.role === "owner" || m.role === "admin"),
		) ?? false,
	);
	async function loadComments(id: string | null) {
		comments = id ? await studioComments({ id }).catch(() => []) : [];
	}
	async function postComment(input: { body: string; at: number | null }) {
		const id = songId;
		if (!id) return;
		commentsBusy = true;
		try {
			const made = await createStudioComment({ ideaId: id, ...input });
			comments = [...comments, made];
		} catch (e) {
			notify(`Comment not posted: ${errorMessage(e)}`, { kind: "error" });
		} finally {
			commentsBusy = false;
		}
	}
	async function removeComment(id: string) {
		try {
			await deleteStudioComment({ id });
			comments = comments.filter((c) => c.id !== id);
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
		}
	}
	/** Shares the open song with the band, or takes it back (the creator's call). */
	async function toggleShared() {
		const s = song;
		if (!s) return;
		try {
			const { shared } = await setStudioShared({ ideaId: s.id, shared: !s.shared });
			await refreshAll();
			notify(
				shared ? "Shared with the band: every editor can open it in Dawn" : "No longer shared",
			);
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
		}
	}
	/** Someone else saved since this browser loaded: the newest comes in and replaces what is here. */
	async function reloadFromServer(id: string) {
		const fresh = await studioSong({ id });
		const i = data.songs.findIndex((x) => x.id === id);
		if (i >= 0) data.songs[i] = fresh;
		if (studio.running) studio.stop();
		loadedKey = "";
		openSong(fresh);
		persistence.markSaved(fresh.revisions[0]?.number ?? 0);
	}
	/** What a revision's arrangement differs in from the song as it stands now (utils/diffArrangements.ts). */
	let diffs = $state<Record<string, string[]>>({});
	async function compareRevision(rev: { id: string }) {
		if (diffs[rev.id]) {
			const { [rev.id]: _gone, ...rest } = diffs;
			diffs = rest;
			return;
		}
		try {
			const then = await studioRevisionData({ id: rev.id });
			const lines = diffArrangements(then, $state.snapshot(studio.arrangement));
			diffs = { ...diffs, [rev.id]: lines.length ? lines : ["Nothing differs from now"] };
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
		}
	}

	/** After the notes or the chart saved: emptying one on a song holding nothing else removed the song. */
	async function songDocSaved({ ideaDeleted }: { ideaDeleted: boolean }) {
		if (ideaDeleted) {
			loadedKey = "";
			songId = null;
		}
		await refreshAll();
	}

	/** The song's notes and chart into their panel (empty for no song). */
	const NO_DOCS = { notes: "", chart: "" };
	function seedDocs(s: { notes: string; chart: string }) {
		notes = s.notes;
		chart = s.chart;
		notesKey++;
	}

	/** Open a song on the device: its arrangement and sources into the engine (once per song). */
	function openSong(s: StudioSongView | null) {
		songId = s?.id ?? null;
		title = s?.title ?? "";
		seedDocs(s ?? NO_DOCS);
		selected = null;
		persistence.open(s?.revisions[0]?.number ?? 0);
		diffs = {};
		void loadComments(s?.id ?? null);
		loadInstruments(s?.instruments ?? null);
		try {
			if (s) localStorage.setItem(LAST_KEY, s.id);
			else localStorage.removeItem(LAST_KEY);
		} catch {
			// Private mode: the choice lasts for this page only.
		}
		const key = s?.id ?? "";
		if (key === loadedKey) return;
		loadedKey = key;
		void studio.load(s ?? { current: null, sources: [] });
	}
	onMount(() => {
		let last: string | null = null;
		try {
			last = localStorage.getItem(LAST_KEY);
			pxPerSecond = Number(localStorage.getItem("stemshovel.studio.zoom")) || 40;
			const saved = localStorage.getItem(VIEW_KEY);
			if (saved === "stage" || saved === "mixer") view = saved;
		} catch {
			// As above.
		}
		// A link from a notification (D7): the song it names, and its Comments panel when asked.
		const wanted = page.url.searchParams.get("song");
		if (page.url.searchParams.get("open") === "comments") commentsOpen = true;
		if (!data.account) void openLocalSong();
		else {
			openSong(
				data.songs.find((s) => s.id === wanted) ??
					data.songs.find((s) => s.id === last) ??
					data.songs[0] ??
					null,
			);
			void findKeptSong();
			// A DAWproject attachment sent here from a song's Files ("Open in Dawn"): fetched and opened as a new song.
			if (data.openFile?.url) void openAttachment(data.openFile);
		}
		return () => {
			autosaveNow();
			studio.dispose();
			void amp.setOn(false);
		};
	});
	// The zoom is remembered per browser.
	// why $effect: the zoom is bound into the timeline, which changes it from the wheel; this remembers it
	$effect(() => {
		try {
			localStorage.setItem("stemshovel.studio.zoom", String(Math.round(pxPerSecond)));
		} catch {
			// As above.
		}
	});

	const defaultTitle = () =>
		`Song · ${new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" })} · ${new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
	/** The song's id, making the song when the device holds none yet (the first take, the first note). */
	async function ensureSong(): Promise<string> {
		if (songId) return songId;
		// No account to hold it: the song is the browser-kept one (studioLocal.ts).
		if (!data.account) return LOCAL_SONG;
		const created = await createIdea({
			accountId: data.account.id,
			title: title.trim() || defaultTitle(),
			kind: "song",
		});
		songId = created.id;
		title = created.title;
		loadedKey = created.id;
		try {
			localStorage.setItem(LAST_KEY, created.id);
		} catch {
			// As above.
		}
		await refreshAll();
		return created.id;
	}
	async function newSong() {
		if (studio.running) studio.stop();
		await autosaveNow();
		if (!data.account) {
			await startOverLocal();
			return;
		}
		try {
			const created = await createIdea({
				accountId: data.account.id,
				title: defaultTitle(),
				kind: "song",
			});
			await refreshAll();
			openSong(data.songs.find((s) => s.id === created.id) ?? null);
		} catch (e) {
			notify(`Could not make a song: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	async function titleChanged(value: string) {
		const next = value.trim().slice(0, 120);
		if (!next) {
			title = song?.title ?? "";
			return;
		}
		title = next;
		if (!data.account) {
			void saveLocalNow();
			return;
		}
		try {
			const id = await ensureSong();
			await renameIdea({ id, title: next });
			await refreshAll();
		} catch (e) {
			notify(`Title not saved: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	async function removeSong(s: StudioSongView) {
		const n = s.sources.length;
		if (
			!confirm(
				`Delete “${s.title}”${n ? ` and its ${n} ${n === 1 ? "recording" : "recordings"}` : ""}? This cannot be undone.`,
			)
		)
			return;
		try {
			if (s.id === songId) {
				studio.stop();
				loadedKey = "";
			}
			await deleteIdeaNow({ id: s.id });
			// The recordings' copies on this device go with the song (docs/multitrack-recorder.md "Scale and structure").
			for (const src of s.sources) void studio.pcmCache.forget(src.id);
			await refreshAll();
			if (s.id === songId) openSong(data.songs[0] ?? null);
			notify(`“${s.title}” deleted`);
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
		}
	}

	// ── Autosave and revisions (studioPersistence.svelte.ts, D8) ──────────
	const persistence = new StudioPersistence({
		isDirty: () => studio.dirty,
		setDirty: (v) => (studio.dirty = v),
		snapshot: () => $state.snapshot(studio.arrangement),
		ensureSong,
		save: (ideaId, data, base) =>
			// The browser-kept song saves to IndexedDB instead (studioLocal.ts).
			ideaId === LOCAL_SONG
				? saveLocalNow().then(() => ({ number: base + 1 }))
				: autosaveArrangement({ ideaId, data, base }),
		onConflict: async (ideaId) => {
			notify("Someone else saved this song since you opened it: their version is in", {
				kind: "error",
			});
			await reloadFromServer(ideaId);
		},
		notify: (message, opts) => notify(message, opts),
	});
	// why $effect: schedules the debounced autosave when the engine turns dirty: the engine is state outside the component, dirtied from many places
	$effect(() => {
		if (!studio.dirty) return;
		// Debounced: a burst of edits saves once, a second and a half after the last.
		persistence.schedule();
	});
	const autosaveNow = () => persistence.saveNow();
	async function saveRevision() {
		const name = prompt("Name this revision", `Revision ${(song?.revisions.length ?? 0) + 1}`);
		if (!name?.trim()) return;
		try {
			const id = await ensureSong();
			await saveStudioRevision({
				ideaId: id,
				name: name.trim(),
				data: $state.snapshot(studio.arrangement),
			});
			await refreshAll();
			persistence.markSaved(song?.revisions[0]?.number ?? persistence.baseNumber);
			notify(`Revision “${name.trim()}” saved`);
		} catch (e) {
			notify(`Revision not saved: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	async function restoreRevision(rev: { id: string; name: string | null; number: number }) {
		const label = rev.name ?? `autosave ${rev.number}`;
		if (
			studio.dirty &&
			!confirm(`Restore “${label}”? Unsaved changes here become an autosave first.`)
		)
			return;
		try {
			await autosaveNow();
			if (studio.running) studio.stop();
			const { data: arrangement } = await restoreStudioRevision({ id: rev.id });
			studio.replaceArrangement(arrangement);
			await refreshAll();
			persistence.markSaved(song?.revisions[0]?.number ?? persistence.baseNumber);
			notify(`Restored “${label}”`);
		} catch (e) {
			notify(`Could not restore: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	async function renameRevision(rev: { id: string; name: string | null }) {
		const name = prompt("Rename this revision", rev.name ?? "");
		if (!name?.trim()) return;
		try {
			await renameStudioRevision({ id: rev.id, name: name.trim() });
			await refreshAll();
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
		}
	}
	async function removeRevision(rev: { id: string; name: string | null }) {
		if (!confirm(`Delete the revision “${rev.name}”?`)) return;
		try {
			await deleteStudioRevision({ id: rev.id });
			await refreshAll();
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
		}
	}

	// ── Recording and the upload queue ─────────────────────────────────────
	/** The song's source URLs as the server has them now (a saved recording's, or a WAV turned FLAC by the jobs function). */
	async function refreshSourceUrls() {
		await refreshAll();
		const s = data.songs.find((x) => x.id === songId);
		if (s) studio.noteSourceUrls(s.sources);
	}
	studio.refreshUrls = refreshSourceUrls;
	const queue = new StudioQueue({
		onsaved: (sourceId) => {
			studio.markSourceSaved(sourceId);
			// The refreshed song carries the file's URL, so the recording can go cold and come back (D8).
			void refreshSourceUrls();
		},
	});
	let uploading = $derived(queue.items.filter((u) => u.status !== "failed").length);
	let failed = $derived(queue.items.filter((u) => u.status === "failed"));
	/**
	 * The instruments as the song had them, into the engines (the recorder's
	 * way, docs/demo-recording.md): a song without any leaves them alone.
	 */
	function loadInstruments(saved: IdeaInstruments | null) {
		if (!saved) return;
		drumMachine.load();
		piano.load();
		if (saved.drums) drumMachine.loadProject(saved.drums, "replace", title || "Dawn");
		if (saved.piano) piano.applyPreset(saved.piano);
		if (saved.chords) chordPlayer.applyPresetSettings(saved.chords);
	}
	/** A take from an instrument track landed: that instrument's settings onto the song (the server keeps the others). */
	let instrumentsToSave: { drums: boolean; piano: boolean; chords: boolean } | null = null;
	function noteInstrumentTake(source: StudioInputSource | null) {
		// The sampler's sound lives on the track itself, not in a panel's settings.
		if (!source || !isInstrument(source) || source === "sampler") return;
		const pending = instrumentsToSave ?? { drums: false, piano: false, chords: false };
		pending[source] = true;
		if (!instrumentsToSave) {
			instrumentsToSave = pending;
			// Every take of the pass lands in one tick; one save for them all.
			queueMicrotask(() => void saveInstruments());
		} else instrumentsToSave = pending;
	}
	async function saveInstruments() {
		const which = instrumentsToSave;
		instrumentsToSave = null;
		const id = songId;
		if (!which || !id) return;
		drumMachine.load();
		piano.load();
		try {
			await saveIdeaInstruments({
				id,
				drums: which.drums ? $state.snapshot(drumMachine.project) : null,
				piano: which.piano ? piano.currentPreset() : null,
				chords: which.chords ? $state.snapshot(chordPlayer.presetSettings) : null,
				looper: null,
			});
		} catch (e) {
			notify(`Instrument settings not saved: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	studio.ontake = (take: StudioTake) => {
		// Signed out, the take is kept in the browser under the local song (the queue holds it until an account adopts it).
		const id = songId ?? (data.account ? null : LOCAL_SONG);
		if (!id) return;
		noteInstrumentTake(
			studio.arrangement.tracks.find((t) => t.id === take.trackId)?.input?.source ?? null,
		);
		queue.enqueue({
			sourceId: take.sourceId,
			ideaId: id,
			kind: take.kind,
			filename: take.filename,
			trackLabel: take.trackLabel,
			takeNumber: take.takeNumber,
			durationSeconds: take.durationSeconds,
			sampleRate: take.buffer.sampleRate,
			channels: take.buffer.numberOfChannels === 2 ? 2 : 1,
			peaks: Array.from(studio.sources[take.sourceId]?.peaks ?? []),
			createdAt: Date.now(),
			blob: take.blob,
		});
		// Kept in the browser, the take is as saved as it gets (nothing uploads until an account adopts it).
		if (id === LOCAL_SONG) studio.markSourceSaved(take.sourceId);
		// A take is a big change: saved at once, not after the debounce (a reload right after would lose it).
		void autosaveNow();
	};
	/** Leaving with an edit still unsaved (the debounce pending, a save failed): the browser asks first. */
	function onbeforeunload(e: BeforeUnloadEvent) {
		if (!studio.dirty && !persistence.saving) return;
		e.preventDefault();
	}
	/** Record: the song exists first (its takes need a home), the armed inputs are open, then the engine runs. */
	async function record() {
		if (studio.running) {
			studio.stop();
			return;
		}
		try {
			await ensureSong();
			for (const t of studio.armedTracks) await armInput(t);
			const ok = await studio.record();
			if (!ok && studio.notice) notify(studio.notice, { kind: "error" });
			studio.notice = null;
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
		}
	}
	/** A track armed: its input opens (the microphone asks on its first turn). */
	async function armInput(track: StudioTrack) {
		const input = track.input;
		if (!input) return;
		// An instrument's panel comes out (it plays into the song from there); an outside input opens.
		if (isInstrument(input.source)) {
			if (input.source === "piano" && !pianoOpen) togglePiano();
			if (input.source === "chords" && !chordsOpen) toggleChords();
			if (input.source === "drums" && !drumsOpen) toggleDrums();
			return;
		}
		// The amp's panel comes out and the amp switches on (which opens its own input).
		if (input.source === "amp") {
			if (!ampOpen) toggleAmp();
			if (!amp.on) {
				const ok = await studio.requestInput("amp");
				if (!ok) notify(amp.error ?? "The amp could not open its input.", { kind: "error" });
			}
			return;
		}
		if (inputSources.has(input.source)) return;
		const ok = await studio.requestInput(input.source);
		if (!ok) {
			const err = inputSources.errors[input.source];
			notify(err ?? `Could not open the ${input.source}`, { kind: "error" });
		}
	}
	/** Audio files onto the selected clip's track (else the first, else a new one) at the playhead, one after another; each uploads as a source. */
	let importing = $state(false);
	async function importFiles(files: File[]) {
		if (!files.length) return;
		importing = true;
		try {
			// A DAWproject (or a zip holding one), a Reaper project or a Live set is a whole song of its own, opened as a new one
			// (docs/dawproject-plan.md); the other files are that project's media when it names them, else they land on this song.
			const projects = files.filter((f) => /\.(dawproject|rpp|als|zip)$/i.test(f.name));
			files = files.filter((f) => !projects.includes(f));
			for (const f of projects) {
				const used = await importDawproject(f, files);
				files = files.filter((x) => !used.includes(x));
			}
			if (!files.length) return;
			await ensureSong();
			let track: StudioTrack | null =
				studio.arrangement.tracks.find(
					(t) => t.id === studio.arrangement.clips.find((c) => c.id === selected)?.trackId,
				) ??
				studio.arrangement.tracks[0] ??
				studio.addTrack(null, "Imports");
			let at = studio.position;
			for (const file of files) {
				if (/\.midi?$/i.test(file.name)) {
					// A MIDI file: one clip of its notes on a MIDI track (docs/multitrack-recorder.md, phase 3).
					const midiTrack = midiTrackFor();
					if (!midiTrack) break;
					try {
						const clip = studio.importMidi(
							midiTrack,
							parseMidi(await file.arrayBuffer()),
							at,
							file.name,
						);
						if (!clip) {
							if (studio.notice) notify(studio.notice, { kind: "error" });
							studio.notice = null;
							continue;
						}
						selected = clip.id;
						at = studio.snap(at + clip.duration);
					} catch {
						notify(`${file.name} could not be read as MIDI`, { kind: "error" });
					}
					continue;
				}
				if (!track) break;
				if (file.size > MAX_TAKE_BYTES) {
					notify(`${file.name} is over the ${Math.round(MAX_TAKE_BYTES / 1048576)} MB limit`, {
						kind: "error",
					});
					continue;
				}
				let buffer: AudioBuffer;
				let fileRate: number | null = null;
				try {
					const bytes = await file.arrayBuffer();
					fileRate = audioSampleRate(new Uint8Array(bytes));
					buffer = await studio.decodeFile(bytes);
				} catch {
					notify(`${file.name} could not be decoded`, { kind: "error" });
					continue;
				}
				const take = studio.importBuffer(
					track,
					buffer,
					{ blob: file, filename: file.name },
					at,
					fileRate ?? undefined,
				);
				if (!take) {
					if (studio.notice) notify(studio.notice, { kind: "error" });
					studio.notice = null;
					break;
				}
				noteOddRate(file.name, fileRate);
				studio.ontake?.(take);
				selected = studio.arrangement.clips[studio.arrangement.clips.length - 1]?.id ?? null;
				at = studio.snap(at + buffer.duration);
				track = studio.arrangement.tracks.find((t) => t.id === track!.id) ?? null;
			}
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
		} finally {
			importing = false;
		}
	}
	/**
	 * A DAWproject opened as a new song (docs/dawproject-plan.md, phase 1):
	 * the archive unzipped in the browser, `project.xml` read into Dawn's
	 * shape (utils/dawprojectRead.ts), each audio file decoded and adopted
	 * as a source under the id the reader minted (uploaded by the queue
	 * signed in, kept in the browser signed out), the arrangement replaced,
	 * the title and notes set, and a report of what did not come across.
	 */
	async function importDawproject(file: File, loose: File[] = []): Promise<File[]> {
		const { unpackProject } = await import("#lib/utils/unpackProject.js");
		const looseBytes = new Map<string, Uint8Array>();
		for (const f of loose) looseBytes.set(f.name, new Uint8Array(await f.arrayBuffer()));
		const { read, entryOf, format } = unpackProject(
			new Uint8Array(await file.arrayBuffer()),
			file.name,
			looseBytes,
		);
		const used = loose.filter((f) =>
			read.files.some((r) => entryOf(r.path) === looseBytes.get(f.name)),
		);
		// A fresh song to hold it: made in the account, or the browser-kept one started over.
		if (studio.running) studio.stop();
		if (data.account) {
			await autosaveNow();
			const created = await createIdea({
				accountId: data.account.id,
				title: read.title,
				kind: "song",
			});
			await refreshAll();
			openSong(data.songs.find((s) => s.id === created.id) ?? null);
		} else {
			if (
				studio.arrangement.clips.length &&
				!confirm(`Open “${read.title}” in place of the song kept in this browser?`)
			)
				return used;
			await startOverLocal(false);
			title = read.title;
		}
		// The audio: each file found in the archive, decoded, adopted under its source id.
		const takes: StudioTake[] = [];
		const lost = new Set<string>();
		const odd: string[] = [];
		for (const f of read.files) {
			const bytes = entryOf(f.path);
			if (!bytes) {
				read.dropped.push(
					format !== "dawproject"
						? `${f.label}: ${f.path.replace(/^.*[\\/]/, "")} was not chosen with the project`
						: `${f.label}: its file is not in the archive`,
				);
				lost.add(f.sourceId);
				continue;
			}
			if (bytes.byteLength > MAX_TAKE_BYTES) {
				read.dropped.push(`${f.label}: over the ${Math.round(MAX_TAKE_BYTES / 1048576)} MB limit`);
				lost.add(f.sourceId);
				continue;
			}
			const filename = f.path.replace(/^.*\//, "") || `${f.label}.wav`;
			const fileRate = audioSampleRate(bytes) ?? f.sampleRate ?? null;
			if (fileRate && fileRate !== songSampleRate(read.arrangement))
				odd.push(`${filename} (${formatKhz(fileRate)} kHz)`);
			let buffer: AudioBuffer;
			try {
				buffer = await studio.decodeFile(
					bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
				);
			} catch {
				read.dropped.push(`${f.label}: ${filename} could not be decoded`);
				lost.add(f.sourceId);
				continue;
			}
			const ext = filename.replace(/^.*\./, "").toLowerCase();
			const blob = new Blob([bytes as BlobPart], { type: DEMO_FORMATS[ext] ?? "" });
			takes.push(
				studio.adoptSource(f.sourceId, buffer, { blob, filename }, f.label, fileRate ?? undefined),
			);
		}
		const arrangement = {
			...read.arrangement,
			clips: read.arrangement.clips.filter((c) => !c.sourceId || !lost.has(c.sourceId)),
		};
		studio.replaceArrangement(arrangement);
		if (odd.length) {
			const khz = formatKhz(songSampleRate(arrangement));
			notify(
				`${odd.length === 1 ? "One file is" : `${odd.length} files are`} at another rate than the song's ${khz} kHz: ${odd.join(", ")}. They play in time, and exports come out at ${khz} kHz.`,
				{ kind: "info" },
			);
		}
		for (const t of takes) {
			t.trackId = arrangement.clips.find((c) => c.sourceId === t.sourceId)?.trackId ?? "";
			studio.ontake?.(t);
		}
		notes = read.notes;
		notesKey++;
		if (data.account && songId && read.notes.trim())
			await saveIdeaNotes({ id: songId, markdown: read.notes });
		if (!data.account) await saveLocalNow();
		selected = null;
		selectedIds = [];
		const tracks = arrangement.tracks.length;
		const clips = arrangement.clips.length;
		const fixedNote = read.fixed.length
			? ` Read into Dawn's ways: ${read.fixed.slice(0, 6).join("; ")}${read.fixed.length > 6 ? `; and ${read.fixed.length - 6} more` : ""}.`
			: "";
		const opened = `“${read.title}” opened: ${tracks} ${tracks === 1 ? "track" : "tracks"}, ${clips} ${clips === 1 ? "clip" : "clips"}${fixedNote}`;
		// A big session drops hundreds of plugins: the first dozen by name, the rest as a count.
		const shown = read.dropped.slice(0, 12);
		const more = read.dropped.length - shown.length;
		if (read.dropped.length)
			notify(
				`${opened}. Did not come across: ${shown.join("; ")}${more ? `; and ${more} more` : ""}.`,
				{ kind: "error" },
			);
		else notify(opened);
		return used;
	}
	/** A DAWproject attachment opened from a song's Files (docs/dawproject-plan.md, phase 2). */
	async function openAttachment(file: { url: string; filename: string; title: string }) {
		importing = true;
		try {
			const res = await fetch(file.url);
			if (!res.ok) throw new Error(`${res.status} fetching ${file.filename}`);
			await importDawproject(new File([await res.blob()], file.filename));
			replaceState("/multitrack-recorder", {});
		} catch (e) {
			notify(`Could not open ${file.title || file.filename}: ${errorMessage(e)}`, {
				kind: "error",
			});
		} finally {
			importing = false;
		}
	}
	// ── A DAWproject of this song into a song's files (docs/dawproject-plan.md, phase 2) ──
	let dawprojectAudio = $state<"flac" | "wav24" | "wav16">("flac");
	let savingDawproject = $state(false);
	async function saveDawprojectToSong() {
		if (!targetSong || !songId) return;
		savingDawproject = true;
		try {
			await autosaveNow();
			await saveDawproject({ ideaId: songId, songId: targetSong.id, audio: dawprojectAudio });
			notify(
				`The DAWproject of “${title || "this song"}” is being made for ${targetSong.title}: you will hear, with its link, when it is in the song's files`,
			);
		} catch (e) {
			notify(`Could not start the DAWproject: ${errorMessage(e)}`, { kind: "error" });
		} finally {
			savingDawproject = false;
		}
	}
	let selectedClip = $derived(studio.arrangement.clips.find((c) => c.id === selected) ?? null);
	/** The selected clip's gain line shown on the timeline (docs/multitrack-recorder.md "Clip gain envelopes"). */
	let gainLineOn = $state(false);
	/** The time range selected on the ruler (Alt-drag; docs/multitrack-recorder.md "Range edits"); the range bar acts on it. */
	let timeRange = $state<{ start: number; end: number } | null>(null);
	/** A range edit's refusal (the clip limit) said as the engine put it; nothing to do is no news. */
	function rangeEdit(ok: boolean) {
		if (!ok && studio.notice) {
			notify(studio.notice, { kind: "error" });
			studio.notice = null;
		}
		return ok;
	}
	function splitSelected() {
		if (!selectedClip) return;
		const right = studio.splitClip(selectedClip.id, studio.position);
		if (right) selected = right.id;
		else if (studio.notice) {
			notify(studio.notice, { kind: "error" });
			studio.notice = null;
		}
	}
	function duplicateSelected() {
		if (!selectedClip) return;
		const copy = studio.duplicateClip(selectedClip.id);
		if (copy) selected = copy.id;
	}
	function toggleLoopSelected() {
		if (!selectedClip) return;
		studio.setClipLoop(selectedClip.id, !selectedClip.loop);
	}
	function toggleMutedSelected() {
		if (!selectedClip) return;
		studio.setClipMuted(selectedClip.id, !selectedClip.muted);
	}
	function addTrack(kind: "audio" | "midi" = "audio") {
		const t =
			kind === "midi"
				? studio.addTrack({ source: "piano", channel: "stereo" }, undefined, "midi")
				: studio.addTrack({ source: "mic", channel: "stereo" });
		if (!t && studio.notice) {
			notify(studio.notice, { kind: "error" });
			studio.notice = null;
		}
	}
	/** The MIDI track a file or a take goes to: the selected clip's, else the first, else a new one. */
	function midiTrackFor(): StudioTrack | null {
		const selectedTrack = studio.arrangement.tracks.find(
			(t) => t.id === studio.arrangement.clips.find((c) => c.id === selected)?.trackId,
		);
		return (
			(selectedTrack?.kind === "midi" ? selectedTrack : null) ??
			studio.arrangement.tracks.find((t) => t.kind === "midi") ??
			studio.addTrack({ source: "piano", channel: "stereo" }, undefined, "midi")
		);
	}
	/** The piano-roll editor (docs/multitrack-recorder.md, phase 3b): the MIDI clip whose notes it shows, or null when closed. */
	let rollClipId = $state<string | null>(null);
	let rollClip = $derived(
		rollClipId ? (studio.arrangement.clips.find((c) => c.id === rollClipId) ?? null) : null,
	);
	function openRoll(clip: StudioClip) {
		if (!clip.notes) return;
		selected = clip.id;
		rollClipId = clip.id;
	}
	/** The selected MIDI clip as a .mid file, downloaded. */
	function exportMidi(clip: StudioClip) {
		const blob = studio.midiBlobOf(clip.id);
		if (blob) downloadBlob(blob, `${clip.name || "clip"}.mid`);
	}
	/** A track frozen into one rendering (D8), or thawed; the rendering uploads like an import. */
	async function freezeTrack(track: StudioTrack) {
		notify(`Freezing ${track.name}…`);
		try {
			if (await studio.freezeTrack(track.id))
				notify(`${track.name} is frozen: one rendering stands in for its clips`);
			else notify(`${track.name} has nothing to freeze`, { kind: "error" });
		} catch (e) {
			notify(`Could not freeze: ${errorMessage(e)}`, { kind: "error" });
		}
	}
	function unfreezeTrack(track: StudioTrack) {
		if (studio.unfreezeTrack(track.id)) notify(`${track.name} is back as it was`);
	}
	/** The buffers nothing plays dropped from memory (D8); they come back from the server when wanted. */
	/** The song menu's "Clear the copies on this device": what the disk cache holds, then dropped (docs/multitrack-recorder.md "Scale and structure"). */
	async function clearDiskCopies() {
		const { bytes, entries } = await studio.pcmCache.estimate();
		if (!entries) {
			notify("No recordings are kept on this device");
			return;
		}
		if (
			!confirm(
				`Clear the ${entries} ${entries === 1 ? "recording" : "recordings"} (${formatBytes(bytes)}) kept on this device? They come back from the server when a song wants them.`,
			)
		)
			return;
		await studio.pcmCache.clear();
		notify(`Cleared ${formatBytes(bytes)} kept on this device`);
	}
	function freeMemory() {
		const n = studio.releaseUnused();
		notify(
			n
				? `Unloaded ${n} ${n === 1 ? "recording" : "recordings"} nothing plays`
				: "Everything in memory is in use",
		);
	}
	/** A MIDI track rendered to an audio track (the track's menu), so it can bounce and go to a song. */
	async function renderMidiTrack(track: StudioTrack) {
		notify(`Rendering ${track.name} to audio, in real time…`);
		const made = await studio.renderMidiTrack(track.id);
		if (made) notify(`${track.name} rendered to “${made.name}”; the MIDI track is muted`);
		else notify(`${track.name} has no notes to render`, { kind: "error" });
	}

	// ── Bounces: a WAV, a demo, stems ──────────────────────────────────────
	let bouncing = $state(false);
	async function downloadMix(format: "wav" | "mp3" = "wav") {
		bouncing = true;
		try {
			const mix = await studio.render();
			if (format === "mp3") {
				// Encoded in the browser (audio/encodeMp3.ts), signed in or not.
				const channels = Array.from({ length: mix.numberOfChannels }, (_, i) =>
					mix.getChannelData(i),
				);
				downloadBlob(await encodeMp3(channels, mix.sampleRate), `${title || "song"}.mp3`);
			} else downloadBlob(studio.wavOf(mix), `${title || "song"}.wav`);
		} catch (e) {
			notify(`Could not bounce: ${errorMessage(e)}`, { kind: "error" });
		} finally {
			bouncing = false;
		}
	}
	// ── Export (docs/dawn-daw-plan.md, D3): the panel chooses, studioExport.ts renders, the files download ──
	let exportOpen = $state(false);
	let exportStep = $state<string | null>(null);
	let exportResults = $state<ExportFile[]>([]);
	async function runExport(options: ExportOptions, zip: boolean) {
		bouncing = true;
		exportResults = [];
		try {
			const files = await exportSong(
				studio,
				title || "song",
				options,
				{ name: "Stem Shovel Dawn", version: __APP_VERSION__ },
				(step) => (exportStep = step),
				// The song's notes ride as the DAWproject's comment (docs/multitrack-recorder.md "Song metadata in the files").
				notes.trim() ? { comment: notes.trim().slice(0, 2000) } : undefined,
			);
			exportResults = files;
			if (files.length === 0) return;
			if (zip && files.length > 1) {
				exportStep = "Zipping…";
				const bundle = await bundleExport(title || "song", files);
				downloadBlob(bundle.blob, bundle.name);
			} else for (const f of files) downloadBlob(f.blob, f.name);
			notify(`Exported ${files.length} ${files.length === 1 ? "file" : "files"}`);
		} catch (e) {
			notify(`Could not export: ${errorMessage(e)}`, { kind: "error" });
		} finally {
			exportStep = null;
			bouncing = false;
		}
	}
	let targetSongId = $state("");
	let firstWithSongs = $derived(data.projects.find((p) => p.songs.length > 0));
	let targetSong = $derived(
		data.projects.flatMap((p) => p.songs).find((s) => s.id === targetSongId) ??
			firstWithSongs?.songs[0] ??
			null,
	);
	/** The chosen song's stems into a new Dawn song, opened here (the current one autosaved first). */
	let loadingStems = $state(false);
	async function loadSongStems() {
		if (!targetSong) return;
		loadingStems = true;
		try {
			if (studio.running) studio.stop();
			await autosaveNow();
			const made = await importSongStems({ songId: targetSong.id });
			await refreshAll();
			openSong(data.songs.find((s) => s.id === made.ideaId) ?? null);
			void stemsLoadedNotice(made.ideaId, made.tracks);
		} catch (e) {
			notify(`Could not load the stems: ${errorMessage(e)}`, { kind: "error" });
		} finally {
			loadingStems = false;
		}
	}
	/** "8 stems loaded" once their audio is in, not when the song opened with nothing playable yet; said only if that song is still the one open. */
	async function stemsLoadedNotice(ideaId: string, tracks: number) {
		await studio.ensureReferenced();
		if (songId !== ideaId) return;
		const failed = Object.values(studio.sources).filter((s) => s.status === "failed").length;
		notify(stemsLoadedText(tracks, failed), failed ? { kind: "error" } : {});
	}
	/** The transport's Play button: Play, Stop while it runs, and a spinner while a start waits for the audio (pressing it again calls the start off). */
	const PLAY_BUTTON = {
		idle: { title: "Play (Space)", label: "Play", icon: "i-ph-play-fill" },
		running: { title: "Stop (Space)", label: "Stop", icon: "i-ph-stop-fill" },
		waiting: {
			title: "Waiting for the audio to load; press to call the start off (Space)",
			label: "Waiting for the audio to load; cancel",
			icon: "i-ph-circle-notch animate-spin",
		},
	};
	let playButton = $derived(
		PLAY_BUTTON[studio.waiting ? "waiting" : studio.running ? "running" : "idle"],
	);
	async function addAsDemo() {
		if (!targetSong) return;
		bouncing = true;
		try {
			const mix = await studio.render();
			const file = new File([studio.wavOf(mix)], `${title || "song"} (studio).wav`, {
				type: "audio/wav",
			});
			const target = targetSong;
			await uploadDemoFile(file, () =>
				postJson<DemoReservation>("/api/demos", {
					songId: target.id,
					filename: file.name,
					sizeBytes: file.size,
				}),
			);
			notify(`Added to ${target.title} as a demo`);
		} catch (e) {
			notify(`Could not add the demo: ${errorMessage(e)}`, { kind: "error" });
		} finally {
			bouncing = false;
		}
	}
	/** A fresh song from this Dawn song (Kevin, 2026-10-20): made in the chosen project with Dawn's tempo, meter and key as its changes, then the tracks uploaded as its stems. */
	let newSongProjectId = $state("");
	let newSongProject = $derived(
		data.projects.find((p) => p.id === newSongProjectId) ?? data.projects[0] ?? null,
	);
	async function newSongFromTracks() {
		if (!newSongProject) return;
		bouncing = true;
		try {
			const made = await createSongWithChanges({
				projectId: newSongProject.id,
				title: title || "Untitled",
				changes: studioChangesToSong(studio.arrangement),
			});
			bouncing = false;
			await addAsStems({ id: made.id, title: made.title });
			await refreshAll();
			targetSongId = made.id;
			notify(`"${made.title}" is a song in ${newSongProject.name}, with the tempo, meter and key`);
		} catch (e) {
			notify(`Could not make the song: ${errorMessage(e)}`, { kind: "error" });
		} finally {
			bouncing = false;
		}
	}
	async function addAsStems(into: { id: string; title: string } | null = targetSong) {
		if (!into) return;
		bouncing = true;
		const ctx = new AudioContext();
		try {
			const target = into;
			let n = 0;
			for (const track of studio.arrangement.tracks) {
				// A MIDI track renders through its instrument offline, as an audio one does from its clips.
				if (!studio.arrangement.clips.some((c) => c.trackId === track.id)) continue;
				const buffer = await studio.render({ track: track.id });
				const file = new File([studio.wavOf(buffer)], `${track.name || "Track"}.wav`, {
					type: "audio/wav",
				});
				await uploadStemFile(
					file,
					() =>
						postJson<Reservation>("/api/stems", {
							songId: target.id,
							filename: file.name,
							sizeBytes: file.size,
						}),
					{ ctx },
				);
				n++;
			}
			notify(`Added ${n} ${n === 1 ? "stem" : "stems"} to ${target.title}`);
		} catch (e) {
			notify(`Could not add the stems: ${errorMessage(e)}`, { kind: "error" });
		} finally {
			void ctx.close();
			bouncing = false;
		}
	}
	/** Sources no clip uses, removed from the song (and the server). */
	async function cleanUpSources() {
		const unused = studio.unusedSources;
		if (!unused.length) {
			notify("Every recording is in use.");
			return;
		}
		if (
			!confirm(
				`Remove ${unused.length} unused ${unused.length === 1 ? "recording" : "recordings"}? Earlier revisions that used them will play without them.`,
			)
		)
			return;
		for (const s of unused) {
			try {
				await deleteStudioSource({ id: s.id });
				studio.forgetSource(s.id);
			} catch (e) {
				notify(errorMessage(e), { kind: "error" });
			}
		}
		await refreshAll();
	}

	// ── Panels and keys ────────────────────────────────────────────────────
	type PanelMode = "docked" | "floating" | "minimised";
	let songsMode = $state<PanelMode>("docked");
	let notesMode = $state<PanelMode>("docked");
	let inputsOpen = $state(false);
	/** The library (D6): the song's recordings, to hear and to drag onto a track. */
	let libraryOpen = $state(false);
	let previewing = $state<string | null>(null);
	let libraryItems = $derived(
		Object.values(studio.sources).map((src) => ({
			id: src.id,
			label: src.label,
			durationSeconds: src.durationSeconds,
			channels: src.channels,
			sampleRate: src.sampleRate,
			status: src.status,
			pending: src.pending,
			uses: studio.arrangement.clips.filter((c) => c.sourceId === src.id).length,
		})),
	);
	function previewSource(id: string | null) {
		orNotify(studio.previewSource(id));
		previewing = id;
	}
	/** An import at another rate than the song's: it plays in time (resampled on load) and the exports come out at the song's rate; worth a word. */
	function noteOddRate(name: string, rate: number | null) {
		const song = songSampleRate(studio.arrangement);
		if (!rate || rate === song) return;
		notify(
			`${name} is ${formatKhz(rate)} kHz; this song is ${formatKhz(song)} kHz. It plays in time, and exports come out at ${formatKhz(song)} kHz.`,
			{ kind: "info" },
		);
	}
	/** The recordings a sampler track can play: the song's, by label. */
	let samplerChoices = $derived(
		Object.values(studio.sources)
			.filter((src) => src.status === "ready")
			.sort((a, b) => a.label.localeCompare(b.label)),
	);
	let metroOpen = $state(false);
	/** The Practice Amp's panel (docs/practice-amp.md, "The band"): a track's input, as heard. */
	let ampOpen = $state(false);
	/** The tuner's panel, from the amp's Tuner button: it hears the amp's input while the amp is on, and goes away with the amp's panel. */
	let tunerOpen = $state(false);
	function toggleAmp(e?: Event) {
		ampOpen = !ampOpen;
		if (!ampOpen) tunerOpen = false;
		(e?.currentTarget as HTMLElement | null)?.blur();
	}
	onMount(() => {
		// A preset link (docs/practice-amp.md, "Presets") made on this page: the amp's panel opens and reads it.
		if (window.location.hash.startsWith("#amp=")) ampOpen = true;
	});
	// The instruments' panels (docs/multitrack-recorder.md, phase 2): floating from lg, docked below; the space bar goes to the instrument touched last, else the transport.
	let drumsOpen = $state(false);
	let pianoOpen = $state(false);
	let chordsOpen = $state(false);
	let spaceOwner = $state<"drums" | "piano" | "chords" | null>(null);
	function toggleDrums(e?: Event) {
		drumsOpen = !drumsOpen;
		if (drumsOpen) spaceOwner = "drums";
		else if (spaceOwner === "drums")
			spaceOwner = pianoOpen ? "piano" : chordsOpen ? "chords" : null;
		(e?.currentTarget as HTMLElement | null)?.blur();
	}
	function togglePiano(e?: Event) {
		pianoOpen = !pianoOpen;
		if (pianoOpen) spaceOwner = "piano";
		else if (spaceOwner === "piano")
			spaceOwner = chordsOpen ? "chords" : drumsOpen ? "drums" : null;
		(e?.currentTarget as HTMLElement | null)?.blur();
	}
	function toggleChords(e?: Event) {
		chordsOpen = !chordsOpen;
		if (chordsOpen) spaceOwner = "chords";
		else {
			chordPlayer.allOff();
			if (spaceOwner === "chords") spaceOwner = pianoOpen ? "piano" : drumsOpen ? "drums" : null;
		}
		(e?.currentTarget as HTMLElement | null)?.blur();
	}
	let deviceFloating = $state(false);
	onMount(() => {
		try {
			songsMode = (localStorage.getItem("stemshovel.studio.songs-mode") as PanelMode) || "docked";
			notesMode = (localStorage.getItem("stemshovel.studio.notes-mode") as PanelMode) || "docked";
			deviceFloating = localStorage.getItem("stemshovel.studio.device-floating") === "1";
		} catch {
			// As above.
		}
	});
	function setMode(which: "songs" | "notes", mode: PanelMode) {
		if (which === "songs") songsMode = mode;
		else notesMode = mode;
		try {
			localStorage.setItem(`stemshovel.studio.${which}-mode`, mode);
		} catch {
			// As above.
		}
	}
	function setDeviceFloating(on: boolean) {
		deviceFloating = on;
		try {
			localStorage.setItem("stemshovel.studio.device-floating", on ? "1" : "0");
		} catch {
			// As above.
		}
	}
	function onkeydown(e: KeyboardEvent) {
		if (isTextEntry(e.target) || e.altKey) return;
		const mod = e.metaKey || e.ctrlKey;
		if (mod && e.key.toLowerCase() === "z") {
			e.preventDefault();
			if (e.shiftKey) studio.redo();
			else studio.undo();
			return;
		}
		if (mod && e.key.toLowerCase() === "d" && selectedClip) {
			e.preventDefault();
			duplicateSelected();
			return;
		}
		if (mod) return;
		if ((e.key === "s" || e.key === "S") && selectedClip) {
			e.preventDefault();
			splitSelected();
			return;
		}
		if (e.key === "L" && e.shiftKey && selectedClip) {
			e.preventDefault();
			toggleLoopSelected();
			return;
		}
		if (e.key === "M" && e.shiftKey && selectedClip) {
			e.preventDefault();
			toggleMutedSelected();
			return;
		}
		if (e.code === "Space") {
			// An instrument panel touched last has the space bar (the piano's sustain, the drums' play).
			if (spaceOwner !== null) return;
			if ((e.target as HTMLElement | null)?.closest("button, a, select")) return;
			e.preventDefault();
			if (!e.repeat) studio.toggle();
		} else if (e.key === "r" || e.key === "R") {
			e.preventDefault();
			void record();
		} else if (e.key === "Home") {
			e.preventDefault();
			studio.rewind();
		} else if (e.key === "l" || e.key === "L") {
			studio.toggleLoop();
		} else if (e.key === "m" || e.key === "M") {
			e.preventDefault();
			addMarker();
		}
	}
	/** A marker at the playhead (M); the ruler shows it. `section` makes it open a section. */
	function addMarker(section = false) {
		if (!studio.addMarker(undefined, undefined, section) && studio.notice) {
			notify(studio.notice, { kind: "error" });
			studio.notice = null;
		}
	}
	/** The clip tools (D4): the result of one becomes the selection. */
	/** The clip tools read samples: a clip playing from this device's copy is decoded first (docs/multitrack-recorder.md "Scale and structure"). */
	async function decodedSelected(): Promise<boolean> {
		if (!selectedClip?.sourceId) return !!selectedClip;
		await studio.ensureDecoded([selectedClip.sourceId]);
		return true;
	}
	async function reverseSelected() {
		if (!(await decodedSelected())) return;
		if (selectedClip && !studio.reverseClip(selectedClip.id))
			notify("Nothing to reverse: the clip's audio is not loaded", { kind: "error" });
	}
	async function normalizeSelected() {
		if (!(await decodedSelected())) return;
		if (selectedClip && !studio.normalizeClip(selectedClip.id))
			notify("Nothing to do: the clip is already at full level or near silence");
	}
	async function consolidateSelected() {
		const ids = selectedIds.length ? selectedIds : selected ? [selected] : [];
		await studio.ensureDecoded(
			ids.flatMap((id) => {
				const c = studio.arrangement.clips.find((x) => x.id === id);
				return c?.sourceId ? [c.sourceId] : [];
			}),
		);
		const made = studio.consolidateClips(ids);
		if (made) {
			selected = made.id;
			selectedIds = [made.id];
		} else notify("Consolidate takes audio clips on one track", { kind: "error" });
	}
	/** Whether the selection can consolidate: audio clips, all on one track. */
	let canConsolidate = $derived.by(() => {
		const clips = studio.arrangement.clips.filter((c) => selectedIds.includes(c.id) && c.sourceId);
		return clips.length > 0 && new Set(clips.map((c) => c.trackId)).size === 1;
	});
	const mb = (bytes: number) => `${Math.round(bytes / 1048576)} MB`;
	/** The position as bars and beats on the grid, else as time. */
	let readout = $derived.by(() => {
		const a = studio.arrangement;
		const p = studio.position;
		if (!a.gridOn) return formatTime(p);
		// Bars and beats on the tempo map (audio/measures.ts, D5).
		const pos = barAt(studio.grid, p);
		return `${pos.bar} | ${pos.beat}`;
	});
	// ── The tempo map (D5): a change at the playhead from the Timing menu ──
	let tempoChangeBpm = $state(120);
	/** Whether the next tempo change ramps to its tempo from the one before (a ritardando or accelerando) rather than jumping. */
	let tempoChangeRamp = $state(false);
	let meterChangeBeats = $state(4);
	let meterChangeUnit = $state(4);
	let keyChangeText = $state("");
	function addKeyChange() {
		const problem = songChangeValueError("key", keyChangeText);
		if (problem) {
			notify(problem, { kind: "error" });
			return;
		}
		studio.setKeyChange(studio.position, keyChangeText);
		notify(`${keyChangeText.trim()} from ${formatTime(studio.position)}`);
	}
	function addTempoChange() {
		studio.setTempoChange(studio.position, tempoChangeBpm, tempoChangeRamp ? "beats" : null);
		notify(
			tempoChangeRamp
				? `${tempoChangeBpm} bpm reached at ${formatTime(studio.position)}, ramping from the tempo before`
				: `${tempoChangeBpm} bpm from ${formatTime(studio.position)}`,
		);
	}
	function addMeterChange() {
		studio.setMeterChange(studio.position, meterChangeBeats, meterChangeUnit);
		notify(`${meterChangeBeats}/${meterChangeUnit} from ${formatTime(studio.position)}`);
	}
	/** The clip's tempo from its onsets, into the song's tempo. */
	async function detectTempoOfSelected() {
		if (!selectedClip) return;
		await decodedSelected();
		const bpm = studio.detectClipTempo(selectedClip.id);
		if (bpm === null) {
			notify("Could not tell the tempo: too quiet or too short", { kind: "error" });
			return;
		}
		studio.setBpm(bpm);
		notify(`Detected ${bpm} bpm; the song's tempo follows`);
	}
	let stretchRatio = $state(1);
	let stretchSemitones = $state(0);
	// Warping (docs/multitrack-recorder.md "Warping a clip"): the clip's own tempo typed in, the clip stretched to play it at the song's.
	let clipTempoField = $state<{ clipId: string; bpm: number } | null>(null);
	const clipTempoShown = (clip: StudioClip) =>
		clipTempoField?.clipId === clip.id ? clipTempoField.bpm : studio.clipTempoOf(clip);
	function fitSelectedTempo() {
		if (!selectedClip) return;
		const bpm = clipTempoShown(selectedClip);
		if (!bpm || !(bpm > 0)) return;
		if (!studio.fitClipTempo(selectedClip.id, bpm)) {
			notify("Nothing to change: the clip already plays at that tempo", { kind: "error" });
			return;
		}
		clipTempoField = null;
		const ratio = selectedClip.warp ? warpUniformRatio(selectedClip.warp) : 1;
		notify(
			`${bpm} bpm fitted to the song${ratio ? ` (×${ratio.toFixed(2)}, pitch kept)` : ", pitch kept"}`,
		);
	}
	function unwarpSelected() {
		if (!selectedClip?.warp) return;
		studio.setClipWarp(selectedClip.id, null);
		clipTempoField = null;
		notify("Back to the recording's own speed");
	}
	async function stretchSelected() {
		if (!selectedClip) return;
		await decodedSelected();
		if (!studio.stretchClip(selectedClip.id, { ratio: stretchRatio, semitones: stretchSemitones }))
			notify("Nothing to stretch: set a ratio or a shift, with the clip's audio loaded", {
				kind: "error",
			});
	}
	// why $effect: keeps the engine's tempo on the session tempo the metronome panel sets: two engines, both outside the component
	$effect(() => {
		// The session tempo follows the song's (the metronome panel shows and sets it).
		const bpm = metronome.bpm;
		untrack(() => {
			if (bpm !== studio.arrangement.bpm) studio.setBpm(bpm);
		});
	});
</script>

<svelte:head>
	<title>{data.copy.title || "Dawn Multitrack Recorder"}</title>
	<meta
		name="description"
		content="A multitrack recorder in the browser: record tracks from the microphone, a line in or the computer over what you have, arrange clips on a timeline, keep revisions, and bounce the song to a demo or its tracks to stems."
	/>
</svelte:head>

<svelte:window {onkeydown} {onbeforeunload} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="@container" onpointerdowncapture={() => studio.warm()}>
	<main class="page-x-padding main-y-padding max-w-full w-full">
		<PageCopyHeader copy={data.copy}>
			{#snippet controls()}
				<button
					class="button button-sm shrink-0 {songsMode !== 'minimised'
						? 'bg-accent text-oxford border-accent opacity-100'
						: ''}"
					type="button"
					aria-pressed={songsMode !== "minimised"}
					title="Recordings: your Dawn songs and their revisions"
					onclick={() => setMode("songs", songsMode === "minimised" ? "docked" : "minimised")}
				>
					<span class="i-ph-list-bullets" aria-hidden="true"></span>
					Recordings
				</button>
				<button
					class="button button-sm shrink-0 {notesMode !== 'minimised'
						? 'bg-accent text-oxford border-accent opacity-100'
						: ''}"
					type="button"
					aria-pressed={notesMode !== "minimised"}
					title="Notes"
					onclick={() => setMode("notes", notesMode === "minimised" ? "docked" : "minimised")}
				>
					<span class="i-ph-note-pencil" aria-hidden="true"></span>
					Notes
				</button>
				<button
					class="button button-sm shrink-0 {inputsOpen
						? 'bg-accent text-oxford border-accent opacity-100'
						: ''}"
					type="button"
					aria-pressed={inputsOpen}
					title="Inputs"
					onclick={() => (inputsOpen = !inputsOpen)}
				>
					<span class="i-ph-plugs" aria-hidden="true"></span>
					Inputs
				</button>
				<button
					class="button button-sm shrink-0 {commentsOpen
						? 'bg-accent text-oxford border-accent opacity-100'
						: ''}"
					type="button"
					aria-pressed={commentsOpen}
					title="Comments on this song, pinned to moments in it"
					onclick={() => (commentsOpen = !commentsOpen)}
				>
					<span class="i-ph-chat-circle-text" aria-hidden="true"></span>
					Comments{comments.length ? ` ${comments.length}` : ""}
				</button>
				<button
					class="button button-sm shrink-0 {libraryOpen
						? 'bg-accent text-oxford border-accent opacity-100'
						: ''}"
					type="button"
					aria-pressed={libraryOpen}
					title="Library: the song's recordings, to hear and to drag onto a track"
					onclick={() => (libraryOpen = !libraryOpen)}
				>
					<span class="i-ph-books" aria-hidden="true"></span>
					Library
				</button>
				<button
					class="button button-sm shrink-0 {metroOpen
						? 'bg-accent text-oxford border-accent opacity-100'
						: metronome.running
							? 'text-accent'
							: ''}"
					type="button"
					aria-pressed={metroOpen}
					title={metroOpen ? "Close the metronome" : "Open the metronome"}
					onclick={() => (metroOpen = !metroOpen)}
				>
					<span class="i-ph-metronome" aria-hidden="true"></span>
				</button>
				<button
					class="button button-sm shrink-0 {drumsOpen
						? 'bg-accent text-oxford border-accent opacity-100'
						: drumMachine.running
							? 'text-accent'
							: ''}"
					type="button"
					aria-pressed={drumsOpen}
					aria-label={drumsOpen ? "Close the drum machine" : "Open the drum machine"}
					title={drumsOpen ? "Close the drum machine" : "Open the drum machine"}
					onclick={toggleDrums}
				>
					<span class="grid place-items-center" aria-hidden="true"><IconDrumKit /></span>
				</button>
				<button
					class="button button-sm shrink-0 {pianoOpen
						? 'bg-accent text-oxford border-accent opacity-100'
						: ''}"
					type="button"
					aria-pressed={pianoOpen}
					aria-label={pianoOpen ? "Put the piano away" : "Piano"}
					title={pianoOpen ? "Put the piano away" : "Open the piano"}
					onclick={togglePiano}
				>
					<span class="i-ph-piano-keys" aria-hidden="true"></span>
				</button>
				<button
					class="button button-sm shrink-0 {chordsOpen
						? 'bg-accent text-oxford border-accent opacity-100'
						: ''}"
					type="button"
					aria-pressed={chordsOpen}
					aria-label={chordsOpen ? "Put the chord player away" : "Chord player"}
					title={chordsOpen ? "Put the chord player away" : "Open the chord player"}
					onclick={toggleChords}
				>
					<span class="i-ph-circle-dashed" aria-hidden="true"></span>
				</button>
				<button
					class="button button-sm shrink-0 {ampOpen
						? 'bg-accent text-oxford border-accent opacity-100'
						: amp.on
							? 'text-accent'
							: ''}"
					type="button"
					aria-pressed={ampOpen}
					aria-label={ampOpen ? "Put the amp away" : "Practice amp"}
					title={ampOpen ? "Put the amp away" : "Open the practice amp"}
					onclick={toggleAmp}
				>
					<span class="i-ph-speaker-high" aria-hidden="true"></span>
				</button>
			{/snippet}
		</PageCopyHeader>

		<!-- The device: transport over the timeline, in a docked panel with a pop-out from lg as the looper. -->
		<FloatingPanel
			open={true}
			floating={deviceFloating}
			closable={false}
			title="Dawn"
			storageKey="stemshovel.studio.device-panel"
			width={1100}
			height={720}
			onminimise={() => setDeviceFloating(false)}
		>
			{#snippet controls()}
				<span class="text-12px opacity-70 tabular-nums">
					{#if persistence.saving}saving…{:else if studio.dirty}unsaved{:else if songId}saved{/if}
					{#if uploading}· uploading {uploading}{/if}
				</span>
				<button
					class="button button-xs hidden lg-inline-flex"
					type="button"
					title={
						deviceFloating ? "Put the studio back in the page" : "Pop the studio out into a panel"
					}
					aria-label={deviceFloating ? "Dock the studio" : "Pop out the studio"}
					onclick={() => setDeviceFloating(!deviceFloating)}
				>
					<span
						class={deviceFloating ? "i-ph-arrows-in-simple" : "i-ph-arrows-out-simple"}
						aria-hidden="true"
					></span>
				</button>
			{/snippet}
			<section
				class="device-chrome grid gap-3 px-3 py-4 pb-6 @xl-px-5 @xl-pt-5 w-full max-w-full relative"
				aria-label="Dawn"
			>
				<!-- the song's title -->
				<div class="flex flex-wrap items-center gap-2">
					<label class="block grow device-window-bevel-md min-w-200px">
						<span class="sr-only">Song title</span>
						<input
							class="device-field w-full"
							type="text"
							maxlength="120"
							autocomplete="off"
							data-1p-ignore
							data-lpignore="true"
							data-bwignore
							placeholder={defaultTitle()}
							value={title}
							onchange={(e) => void titleChanged(e.currentTarget.value)}
							onkeydown={(e) => {
								if (e.key === "Enter") e.currentTarget.blur();
							}}
						/>
					</label>
					<button class="device-button-sm px-3" type="button" onclick={() => void newSong()}>
						<span class="i-ph-plus" aria-hidden="true"></span> New song
					</button>
					<ContextMenu
						ariaLabel="Song actions"
						buttonBaseClasses="device-button-sm px-3"
						position="bottom right"
						popoverClasses="min-w-72 max-w-sm !max-h-[calc(100%-0.5rem)] overflow-y-auto whitespace-nowrap [&_li>button]-(whitespace-nowrap)"
						items={[
							{
								id: "rev",
								kind: "button",
								label: "Save revision…",
								iconClass: "i-ph-bookmark-simple",
								title: local
									? "Sign in to keep revisions: the song lives in this browser for now"
									: undefined,
								disabled: !studio.arrangement.tracks.length || local,
								action: saveRevision,
							},
							{ id: "d1", kind: "divider" },
							{
								id: "wav",
								kind: "button",
								label: "Download mix (WAV)",
								iconClass: "i-ph-download-simple",
								disabled: bouncing || !studio.arrangement.clips.length,
								action: () => void downloadMix("wav"),
							},
							{
								id: "mp3",
								kind: "button",
								label: "Download mix (MP3)",
								iconClass: "i-ph-download-simple",
								title: "The mix as a 192 kbps MP3, encoded in the browser",
								disabled: bouncing || !studio.arrangement.clips.length,
								action: () => void downloadMix("mp3"),
							},
							{
								id: "export",
								kind: "button",
								label: "Export…",
								iconClass: "i-ph-export",
								title: "The mix, stems per track and bus, a DAWproject; normalized if you like",
								disabled: !studio.arrangement.clips.length,
								action: () => {
									exportOpen = true;
								},
							},
							{
								id: "demo",
								kind: "snippet",
								snippet: sendBlock,
							},
							{ id: "d2", kind: "divider" },
							{
								id: "share",
								kind: "button",
								label: song?.shared ? "Stop sharing with the band" : "Share with the band",
								iconClass: song?.shared ? "i-ph-users-three" : "i-ph-share-network",
								title:
									"Shared, every editor of the account opens and works on this song in Dawn; the creator alone shares it",
								condition: !!song?.own,
								action: () => void toggleShared(),
							},
							{
								id: "free",
								kind: "button",
								label: "Unload recordings from memory",
								iconClass: "i-ph-memory",
								title:
									"Drop from memory what no clip plays and what plays from this device's copy; it comes back from the copy or the server when wanted",
								action: freeMemory,
							},
							{
								id: "link",
								kind: "button",
								label: "Copy link to this song",
								iconClass: "i-ph-link",
								title: "A short link that opens this song in the Studio for whoever may see it",
								condition: !!songId,
								action: () =>
									void copyShortLink(
										`${page.url.origin}/multitrack-recorder?song=${encodeURIComponent(songId ?? "")}`,
										"studio",
									),
							},
							{
								id: "disk",
								kind: "button",
								label: "Clear the copies on this device",
								iconClass: "i-ph-hard-drives",
								title:
									"Recordings are kept decoded in this browser's private storage so a song reopens without fetching; drop them all",
								condition: studio.pcmCache.available,
								action: () => void clearDiskCopies(),
							},
							{
								id: "clean",
								kind: "button",
								label: "Clean up unused recordings",
								iconClass: "i-ph-broom",
								action: cleanUpSources,
							},
							{
								id: "del",
								kind: "button",
								label: "Delete song",
								iconClass: "i-ph-trash",
								condition: !!song && song.id !== data.homeDemoId,
								action: () => song && removeSong(song),
							},
						]}
					/>
				</div>
				{#if keptOffer && data.account}
					<!-- A song kept in this browser from before sign-in (docs/multitrack-recorder.md, "Into the account"). -->
					<div
						class="device-window-bevel-md px-3 py-2 text-13px flex flex-wrap items-center gap-x-3 gap-y-2"
						data-kept-offer
					>
						<span>
							A song from before you signed in is in this browser:
							<strong>{keptOffer.title}</strong>, {keptOffer.takes}
							{keptOffer.takes === 1 ? "recording" : "recordings"}.
						</span>
						<button
							class="device-button-sm px-3 text-accent"
							type="button"
							disabled={keptBusy}
							onclick={() => void saveKept()}
						>
							{keptBusy ? "Saving…" : `Save to ${data.account.name}`}
						</button>
						<button
							class="device-button-sm px-3"
							type="button"
							disabled={keptBusy}
							onclick={() => void discardKept()}
						>
							Discard
						</button>
					</div>
				{:else if local}
					<p class="text-12px text-dark" data-local-notice>
						{localBack
							? "Back from last time: this song is kept in this browser"
							: "This song is kept in this browser"}, not on Stem Shovel.
						{#if data.signedIn}
							<a class="link" href="/accounts">Make or join an account</a>
						{:else}
							<a class="link" href={signInHref}>Sign in or create an account</a>
						{/if}
						to save it, share it with the band and send it to a song; it comes along.
					</p>
				{/if}

				<!-- the screen -->
				<div
					class="device-screen flex flex-wrap items-end justify-between gap-x-6 gap-y-2 px-4 py-3"
				>
					<div class="min-w-0 grow">
						<div class="text-28px @xl-text-36px leading-none tabular-nums" aria-live="off">
							{readout}
							<span class="text-14px opacity-60 ml-2">{formatTime(studio.position)}</span>
						</div>
						<div class="mt-2 text-12px opacity-70 flex flex-wrap gap-x-2 tabular-nums">
							<span>
								{studio.arrangement.bpm} bpm · {studio.arrangement.beatsPerBar}/{studio.arrangement
									.beatUnit ?? 4}{#if studio.keyAt(studio.position)}
									· {studio.keyAt(studio.position)}
								{/if}
								· {studio.arrangement.tracks.length}
								{studio.arrangement.tracks.length === 1 ? "track" : "tracks"} ·
								{studio.arrangement.clips.length}
								{studio.arrangement.clips.length === 1 ? "clip" : "clips"} ·
								{formatTime(studio.duration, 0)}
							</span>
							{#if studio.phase === "counting"}
								<span class="text-accent" role="status">· count-in</span>
							{:else if studio.phase === "recording"}
								<span class="text-red-300" role="status">
									· ● recording {studio.armedTracks.length}
									{studio.armedTracks.length === 1 ? "track" : "tracks"}
								</span>
							{:else if studio.phase === "playing"}
								<span>· playing</span>
							{/if}
							{#if studio.memoryBytes > 0}
								<span
									class={studio.memoryBytes > STUDIO_MEMORY_WARNING_BYTES ? "text-red-300" : ""}
								>
									· {mb(studio.memoryBytes)} in memory
								</span>
							{/if}
							{#if studio.diskBytes > 0}
								<span title="Played from this device's copy, not held in memory">
									· {mb(studio.diskBytes)} on disk
								</span>
							{/if}
							{#each failed as f (f.sourceId)}
								<span class="text-red-300">
									· {f.trackLabel} not saved: {f.error}
									<button class="underline" type="button" onclick={() => queue.retry(f.sourceId)}>
										retry
									</button>
									·
									<button
										class="underline"
										type="button"
										title="Give up on this take (its clip stays, without audio after a reload)"
										onclick={() => void queue.discard(f.sourceId)}
									>
										discard
									</button>
								</span>
							{/each}
						</div>
						<!-- Loading, said on the page (docs/multitrack-recorder.md): a song's stems on their way in, then the audio, ready out of the total. -->
						<StudioLoadProgress
							remaining={studio.decoding}
							total={studio.decodingTotal}
							waiting={studio.waiting}
							importing={loadingStems ? (targetSong?.title ?? "the song") : null}
						/>
					</div>
					<div class="flex items-center gap-2 text-12px opacity-80">
						<span>Master</span>
						<input
							type="range"
							class="w-28 accent-blue-300"
							min="0"
							max="1"
							step="0.01"
							value={studio.arrangement.master}
							aria-label="Master level"
							oninput={(e) => studio.setMaster(e.currentTarget.valueAsNumber)}
						/>
						<!-- The master's level after its fader, with a peak-hold mark and a clip light that sticks until clicked (as the stem player's). -->
						<LevelMeter
							class="w-24"
							state={studio.masterLevel}
							label="Master"
							onreset={() => studio.resetClips()}
						/>
						<!-- The master's short-term loudness while it plays (docs/dawn-daw-plan.md, D3), K-weighted as the streaming services measure it. -->
						<span
							class="tabular-nums text-11px opacity-70 min-w-16"
							title="Short-term loudness (the last three seconds), as the streaming services measure it; −14 LUFS is their reference"
							aria-label="Loudness"
						>
							{studio.masterLoudness.shortTerm === null
								? "– LUFS"
								: `${studio.masterLoudness.shortTerm.toFixed(1)} LUFS`}
						</span>
					</div>
				</div>

				<!-- the transport and the settings -->
				<div class="flex flex-wrap items-center gap-2" role="group" aria-label="Transport">
					<button
						class="device-button-sm px-3 min-w-32px {studio.recording
							? 'text-red-400'
							: 'text-red-300'}"
						type="button"
						title="Record (R)"
						aria-label={studio.recording ? "Stop recording" : "Record"}
						aria-pressed={studio.recording}
						onclick={() => void record()}
					>
						<span class="i-ph-record-fill" aria-hidden="true"></span>
					</button>
					<button
						class="device-button-sm px-3 min-w-32px"
						type="button"
						title={playButton.title}
						aria-label={playButton.label}
						onclick={() => studio.toggle()}
					>
						<span class={playButton.icon} aria-hidden="true"></span>
					</button>
					<button
						class="device-button-sm px-3 min-w-32px"
						type="button"
						title="Pause where it is"
						aria-label="Pause"
						disabled={!studio.running}
						onclick={() => studio.pause()}
					>
						<span class="i-ph-pause-fill" aria-hidden="true"></span>
					</button>
					<button
						class="device-button-sm px-3 min-w-32px"
						type="button"
						title="To the start (Home)"
						aria-label="To the start"
						onclick={() => studio.rewind()}
					>
						<span class="i-ph-skip-back-fill" aria-hidden="true"></span>
					</button>
					<button
						class="device-button-sm px-3 min-w-32px {studio.arrangement.loop?.on
							? 'text-accent'
							: ''}"
						type="button"
						title="Loop the region on the ruler (L)"
						aria-label="Loop"
						aria-pressed={studio.arrangement.loop?.on ?? false}
						onclick={() => studio.toggleLoop()}
					>
						<span class="i-ph-repeat" aria-hidden="true"></span>
					</button>
					<button
						class="device-button-sm px-3 min-w-32px"
						type="button"
						title="A marker at the playhead (M): a named spot on the ruler to jump to"
						aria-label="Add marker"
						onclick={() => addMarker()}
					>
						<span class="i-ph-flag" aria-hidden="true"></span>
					</button>
					<button
						class="device-button-sm px-3 min-w-32px"
						type="button"
						title="A section from the playhead: a named band on the ruler that runs to the next section"
						aria-label="Add section"
						onclick={() => addMarker(true)}
					>
						<span class="i-ph-bookmark-simple" aria-hidden="true"></span>
					</button>
					<StudioChartSections
						text={chart}
						grid={studio.grid}
						from={studio.position}
						onadd={(s) => {
							const r = studio.addSectionMarkers(s);
							if (studio.notice) {
								notify(studio.notice, { kind: "error" });
								studio.notice = null;
							}
							return r;
						}}
					/>
					<button
						class="device-button-sm px-3 min-w-32px {studio.arrangement.punch ? 'text-accent' : ''}"
						type="button"
						title="Punch: a take keeps only what falls in the loop region"
						aria-label="Punch"
						aria-pressed={studio.arrangement.punch ?? false}
						disabled={!studio.arrangement.loop}
						onclick={() => studio.setPunch(!studio.arrangement.punch)}
					>
						<span class="i-ph-selection" aria-hidden="true"></span>
					</button>
					<span class="w-2"></span>
					<button
						class="device-button-sm px-3"
						type="button"
						title="Undo (⌘Z)"
						disabled={!studio.canUndo}
						onclick={() => studio.undo()}
					>
						<span class="i-ph-arrow-counter-clockwise" aria-hidden="true"></span>
					</button>
					<button
						class="device-button-sm px-3"
						type="button"
						title="Redo (⌘⇧Z)"
						disabled={!studio.canRedo}
						onclick={() => studio.redo()}
					>
						<span class="i-ph-arrow-clockwise" aria-hidden="true"></span>
					</button>
					<span class="w-2"></span>
					<!-- A split button, as the chord player's: the tempo switches the click; the caret opens the Timing menu (Kevin). -->
					<div class="flex gap-px" role="group" aria-label="Timing">
						<button
							class="device-button-sm px-3 rounded-r-none tabular-nums {studio.arrangement.click
								? 'text-accent'
								: ''}"
							type="button"
							aria-pressed={studio.arrangement.click}
							title={
								studio.arrangement.click
									? "Silence the click while the song plays"
									: "A click while the song plays, at this tempo"
							}
							aria-label="Click at {studio.arrangement.bpm} bpm"
							onclick={() => studio.setClick(!studio.arrangement.click)}
						>
							<span class="i-ph-metronome" aria-hidden="true"></span>
							{studio.arrangement.bpm}
						</button>
						<ContextMenu
							ariaLabel="Timing"
							title="Tempo, beats to the bar, count-in and the click"
							iconClass="i-ph-caret-down"
							position="bottom left"
							buttonBaseClasses="device-button-sm px-2 !min-w-0 rounded-l-none"
							popoverClasses="min-w-72 max-w-sm !max-h-[calc(100%-0.5rem)] overflow-y-auto"
							items={[
								{ id: "timing-heading", kind: "heading", label: "Timing" },
								{ id: "timing", kind: "snippet", snippet: timingBlock },
							]}
						/>
					</div>
					<label class="device-button-sm px-3 flex items-center gap-2 cursor-pointer">
						<input
							type="checkbox"
							class="accent-maximumYellow"
							checked={studio.arrangement.gridOn}
							onchange={(e) => studio.setGridOn(e.currentTarget.checked)}
						/>
						Grid
					</label>
					<span class="ml-auto flex items-center gap-1">
						<span class="inline-flex" role="group" aria-label="View">
							<button
								class="device-button-sm px-3 rounded-r-none {view === 'tracks'
									? 'text-accent'
									: ''}"
								type="button"
								aria-pressed={view === "tracks"}
								title="Tracks: the lanes and their clips"
								onclick={() => setView("tracks")}
							>
								<span class="i-ph-rows" aria-hidden="true"></span> Tracks
							</button>
							<button
								class="device-button-sm px-3 rounded-none border-x-0 {view === 'stage'
									? 'text-accent'
									: ''}"
								type="button"
								aria-pressed={view === "stage"}
								title="Stage: every track a puck, left to right is pan, up is level"
								onclick={() => setView("stage")}
							>
								<span class="i-ph-circles-three" aria-hidden="true"></span> Stage
							</button>
							<button
								class="device-button-sm px-3 rounded-l-none {view === 'mixer' ? 'text-accent' : ''}"
								type="button"
								aria-pressed={view === "mixer"}
								title="Mixer: a strip per track and bus with its inserts, sends, output and fader"
								onclick={() => setView("mixer")}
							>
								<span class="i-ph-faders" aria-hidden="true"></span> Mixer
							</button>
						</span>
						<button
							class="device-button-sm px-3"
							type="button"
							title="Zoom out"
							aria-label="Zoom out"
							onclick={() =>
								(pxPerSecond = stepZoom(
									pxPerSecond,
									-1,
									ZOOM_STEP,
									MIN_PX_PER_SECOND,
									MAX_PX_PER_SECOND,
								))
							}
						>
							<span class="i-ph-magnifying-glass-minus" aria-hidden="true"></span>
						</button>
						<button
							class="device-button-sm px-3"
							type="button"
							title="Zoom in"
							aria-label="Zoom in"
							onclick={() =>
								(pxPerSecond = stepZoom(
									pxPerSecond,
									1,
									ZOOM_STEP,
									MIN_PX_PER_SECOND,
									MAX_PX_PER_SECOND,
								))
							}
						>
							<span class="i-ph-magnifying-glass-plus" aria-hidden="true"></span>
						</button>
					</span>
				</div>

				<!-- the timeline, or the Stage (docs/visual-mixer.md) over the same tracks; under a scrim while another song's stems are brought in, since what shows is about to be replaced -->
				<div class="relative min-w-0">
					{#if loadingStems}
						<!-- The screen above says the same as a status; this one is for the eye. -->
						<div
							class="absolute inset-0 z-40 grid place-items-center rounded-md bg-oxford-900/75 text-15px"
							aria-hidden="true"
						>
							<span class="flex items-center gap-2">
								<span class="i-ph-circle-notch animate-spin" aria-hidden="true"></span>
								Loading the stems of {targetSong?.title ?? "the song"}…
							</span>
						</div>
					{/if}
					{#if view === "stage"}
						{#snippet stageMenu(id: string)}
							{@const index = studio.arrangement.tracks.findIndex((t) => t.id === id)}
							{@const track = studio.arrangement.tracks[index]}
							{#if track}
								<StudioTrackMenu
									{track}
									{index}
									onrender={(t) => void renderMidiTrack(t)}
									buttonClasses="device-fader-menu-button-sm"
									position="bottom left"
								/>
							{/if}
						{/snippet}
						<MixerStage model={stageModel} menu={stageMenu} />
					{:else if view === "mixer"}
						<MixerConsole />
					{:else}
						<StudioTimeline
							bind:selected
							bind:selectedIds
							bind:pxPerSecond
							bind:envelope={gainLineOn}
							bind:range={timeRange}
							onfreeze={(t) => void freezeTrack(t)}
							onunfreeze={unfreezeTrack}
							comments={comments
								.filter((c) => c.at !== null)
								.map((c) => ({ id: c.id, at: c.at!, by: c.userName }))}
							oncomment={() => (commentsOpen = true)}
							onarm={(t) => orNotify(armInput(t))}
							onrender={(t) => void renderMidiTrack(t)}
							onopen={openRoll}
						/>
					{/if}
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<button class="device-button-sm px-3" type="button" onclick={() => addTrack()}>
						<span class="i-ph-plus" aria-hidden="true"></span> Add track
					</button>
					<button
						class="device-button-sm px-3"
						type="button"
						title="A track of notes, played and recorded through the piano, the chord player or the drum machine"
						onclick={() => addTrack("midi")}
					>
						<span class="i-ph-piano-keys" aria-hidden="true"></span> Add MIDI track
					</button>
					<button
						class="device-button-sm px-3"
						type="button"
						title="A group: a row that holds tracks and folds them away, with a bus of its own in the mixer (a track joins from its menu)"
						onclick={() => {
							if (!studio.addGroup())
								notify("A song holds at most thirty-two buses and groups", { kind: "error" });
						}}
					>
						<span class="i-ph-folder-simple" aria-hidden="true"></span> Add group
					</button>
					<label class="device-button-sm px-3 cursor-pointer {importing ? 'opacity-60' : ''}">
						<span class="i-ph-file-audio" aria-hidden="true"></span>
						{importing ? "Importing…" : "Import audio, MIDI or a project…"}
						<input
							type="file"
							class="sr-only"
							accept="{DEMO_ACCEPT},.mid,.midi,.dawproject,.rpp,.als,.zip"
							multiple
							disabled={importing}
							onchange={(e) => {
								// Copied first: clearing the input empties its live FileList.
								const files = Array.from(e.currentTarget.files ?? []);
								e.currentTarget.value = "";
								void importFiles(files);
							}}
						/>
					</label>
					<span class="text-12px text-dark/80 ml-auto hidden @2xl-inline">
						Space play · R record · Home start · L loop · S split · ⌘D duplicate · ⇧L loop clip · ⇧M
						clip off · ⌥-drag ruler range · ⌘-wheel zooms
					</span>
				</div>
				{#if selectedClip}
					{@const clip = selectedClip}
					<!-- The selected clip's own controls (docs/multitrack-recorder.md, phase 1b). -->
					<div
						class="device-screen flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-12px"
						role="group"
						aria-label="Clip"
					>
						<input
							class="device-field min-w-0 w-48 text-13px"
							type="text"
							maxlength="60"
							value={clip.name}
							aria-label="Clip name"
							onchange={(e) => studio.renameClip(clip.id, e.currentTarget.value)}
							onkeydown={(e) => {
								if (e.key === "Enter") e.currentTarget.blur();
							}}
						/>
						<label class="flex items-center gap-2">
							{clip.notes ? "Velocity" : "Gain"}
							<input
								type="range"
								class="w-24 accent-blue-300"
								min="0"
								max={clip.notes ? 1 : 2}
								step="0.01"
								value={clip.gain}
								aria-label={clip.notes ? "Clip velocity" : "Clip gain"}
								onchange={(e) => studio.setClipGain(clip.id, e.currentTarget.valueAsNumber)}
								ondblclick={() => studio.setClipGain(clip.id, 1)}
							/>
							<span class="tabular-nums w-10">
								{clip.notes
									? `${Math.round(clip.gain * 100)}%`
									: `${Math.round(20 * Math.log10(clip.gain || 0.001))} dB`}
							</span>
						</label>
						{#if clip.notes}
							<!-- A MIDI clip (docs/multitrack-recorder.md, phase 3): its notes onto the grid, up or down, or out as a file. -->
							<span class="flex items-center gap-1" role="group" aria-label="Quantize">
								Quantize
								<button
									class="device-button-xs px-2"
									type="button"
									title="Every note's start to the nearest beat"
									onclick={() => studio.quantizeClip(clip.id, 1)}
								>
									Beat
								</button>
								<button
									class="device-button-xs px-2"
									type="button"
									title="To the nearest half beat"
									onclick={() => studio.quantizeClip(clip.id, 2)}
								>
									½
								</button>
								<button
									class="device-button-xs px-2"
									type="button"
									title="To the nearest quarter beat (a sixteenth in 4/4)"
									onclick={() => studio.quantizeClip(clip.id, 4)}
								>
									¼
								</button>
							</span>
							{@const feelTrack = studio.arrangement.tracks.find((t) => t.id === clip.trackId)}
							<!-- The track's feel (D5): swing of the off-beat eighths and humanize, as the notes play. -->
							{#if feelTrack}
								<label class="flex items-center gap-2">
									Swing
									<input
										type="range"
										class="w-20 accent-maximumYellow"
										min="0"
										max="1"
										step="0.05"
										value={feelTrack.swing ?? 0}
										aria-label="Swing"
										title="Swing: the off-beat eighths delayed toward a triplet feel, for the whole track"
										onchange={(e) =>
											studio.setTrackSwing(feelTrack.id, e.currentTarget.valueAsNumber)
										}
									/>
									<span class="tabular-nums w-8">{Math.round((feelTrack.swing ?? 0) * 100)}%</span>
								</label>
								{#if feelTrack.input?.source === "sampler"}
									<!-- The sampler's sound (D6): one of the song's recordings across the keys. -->
									<span class="flex flex-wrap items-center gap-2" role="group" aria-label="Sampler">
										<select
											class="device-field text-12px py-0 max-w-40"
											value={feelTrack.sampler?.sourceId ?? ""}
											aria-label="Sample"
											title="The recording the sampler plays, at its root note as it is"
											onchange={(e) =>
												e.currentTarget.value &&
												studio.setSampler(feelTrack.id, { sourceId: e.currentTarget.value })
											}
										>
											<option value="">Choose a recording…</option>
											{#each samplerChoices as src (src.id)}
												<option value={src.id}>{src.label}</option>
											{/each}
										</select>
										{#if feelTrack.sampler}
											<label class="flex items-center gap-1">
												Root
												<input
													type="number"
													class="device-field w-16 text-12px py-0"
													min="0"
													max="127"
													step="1"
													value={feelTrack.sampler.root}
													aria-label="Root note"
													onchange={(e) =>
														studio.setSampler(feelTrack.id, {
															root: e.currentTarget.valueAsNumber,
														})
													}
												/>
											</label>
											<label class="flex items-center gap-1">
												Attack
												<input
													type="number"
													class="device-field w-16 text-12px py-0"
													min="0"
													max="5"
													step="0.01"
													value={feelTrack.sampler.attack}
													aria-label="Sampler attack, seconds"
													onchange={(e) =>
														studio.setSampler(feelTrack.id, {
															attack: e.currentTarget.valueAsNumber || 0,
														})
													}
												/>
											</label>
											<label class="flex items-center gap-1">
												Release
												<input
													type="number"
													class="device-field w-16 text-12px py-0"
													min="0"
													max="5"
													step="0.01"
													value={feelTrack.sampler.release}
													aria-label="Sampler release, seconds"
													onchange={(e) =>
														studio.setSampler(feelTrack.id, {
															release: e.currentTarget.valueAsNumber || 0,
														})
													}
												/>
											</label>
											<label class="flex items-center gap-1">
												<input
													type="checkbox"
													class="accent-maximumYellow"
													checked={feelTrack.sampler.loop}
													aria-label="Loop the sample"
													onchange={(e) =>
														studio.setSampler(feelTrack.id, { loop: e.currentTarget.checked })
													}
												/>
												Loop
											</label>
										{/if}
									</span>
								{/if}
								<label class="flex items-center gap-2">
									Humanize
									<input
										type="range"
										class="w-20 accent-maximumYellow"
										min="0"
										max="1"
										step="0.05"
										value={feelTrack.humanize ?? 0}
										aria-label="Humanize"
										title="Humanize: a little scatter in time and touch, for the whole track"
										onchange={(e) =>
											studio.setTrackHumanize(feelTrack.id, e.currentTarget.valueAsNumber)
										}
									/>
									<span class="tabular-nums w-8">
										{Math.round((feelTrack.humanize ?? 0) * 100)}%
									</span>
								</label>
							{/if}
							<span class="flex items-center gap-1" role="group" aria-label="Transpose">
								Transpose
								<button
									class="device-button-xs px-2"
									type="button"
									title="Down an octave"
									aria-label="Down an octave"
									onclick={() => studio.transposeClip(clip.id, -12)}
								>
									−12
								</button>
								<button
									class="device-button-xs px-2"
									type="button"
									title="Down a semitone"
									aria-label="Down a semitone"
									onclick={() => studio.transposeClip(clip.id, -1)}
								>
									−1
								</button>
								<button
									class="device-button-xs px-2"
									type="button"
									title="Up a semitone"
									aria-label="Up a semitone"
									onclick={() => studio.transposeClip(clip.id, 1)}
								>
									+1
								</button>
								<button
									class="device-button-xs px-2"
									type="button"
									title="Up an octave"
									aria-label="Up an octave"
									onclick={() => studio.transposeClip(clip.id, 12)}
								>
									+12
								</button>
							</span>
							<button
								class="device-button-xs px-2"
								type="button"
								title="Open the notes in the piano-roll editor (or double-click the clip)"
								aria-pressed={rollClipId === clip.id}
								onclick={() => (rollClipId === clip.id ? (rollClipId = null) : openRoll(clip))}
							>
								<span class="i-ph-piano-keys" aria-hidden="true"></span> Edit notes
							</button>
							<button
								class="device-button-xs px-2"
								type="button"
								title="Download the clip's notes as a MIDI file at the song's tempo"
								onclick={() => exportMidi(clip)}
							>
								<span class="i-ph-download-simple" aria-hidden="true"></span> Export MIDI
							</button>
						{:else}
							<label class="flex items-center gap-2">
								Fade in
								<input
									type="number"
									class="device-field w-16 text-12px py-0"
									min="0"
									max={Math.floor((clip.duration / 2) * 100) / 100}
									step="0.05"
									value={clip.fadeIn}
									aria-label="Fade in, seconds"
									onchange={(e) =>
										studio.setClipFades(clip.id, { fadeIn: e.currentTarget.valueAsNumber || 0 })
									}
								/>
								s
							</label>
							<label class="flex items-center gap-2">
								Fade out
								<input
									type="number"
									class="device-field w-16 text-12px py-0"
									min="0"
									max={Math.floor((clip.duration / 2) * 100) / 100}
									step="0.05"
									value={clip.fadeOut}
									aria-label="Fade out, seconds"
									onchange={(e) =>
										studio.setClipFades(clip.id, { fadeOut: e.currentTarget.valueAsNumber || 0 })
									}
								/>
								s
							</label>
							<label class="flex items-center gap-2">
								Shape
								<select
									class="device-field text-12px py-0"
									value={clip.fadeShape ?? "linear"}
									aria-label="Fade shape"
									title="How the fades curve; where clips overlap they crossfade equal power whatever this says"
									onchange={(e) =>
										studio.setClipFadeShape(
											clip.id,
											e.currentTarget.value === "power" ? "power" : "linear",
										)
									}
								>
									<option value="linear">Linear</option>
									<option value="power">Equal power</option>
								</select>
							</label>
							<!-- The gain line (docs/multitrack-recorder.md "Clip gain envelopes"): drawn over the clip on the timeline, its points dragged there. -->
							<button
								class="device-button-xs px-2"
								type="button"
								aria-pressed={gainLineOn}
								title="Draw a gain line over the clip: with it shown, a press on the clip adds a point; drag points (Shift for free timing), arrows nudge, Delete or Alt-click removes one"
								onclick={() => (gainLineOn = !gainLineOn)}
							>
								<span class="i-ph-chart-line" aria-hidden="true"></span> Gain line{clip.gainEnvelope
									?.length
									? ` (${clip.gainEnvelope.length})`
									: ""}
							</button>
							{#if clip.gainEnvelope?.length}
								<button
									class="device-button-xs px-2"
									type="button"
									title="Take every point of the gain line away"
									onclick={() => studio.setClipGainEnvelope(clip.id, [])}
								>
									<span class="i-ph-eraser" aria-hidden="true"></span> Clear line
								</button>
							{/if}
						{/if}
						<span class="flex items-center gap-1">
							<button
								class="device-button-xs px-2"
								type="button"
								title="Split at the playhead (S)"
								disabled={
									studio.position <= clip.start || studio.position >= clip.start + clip.duration
								}
								onclick={splitSelected}
							>
								<span class="i-ph-scissors" aria-hidden="true"></span> Split
							</button>
							<button
								class="device-button-xs px-2"
								type="button"
								title="Duplicate after itself (⌘D)"
								onclick={duplicateSelected}
							>
								<span class="i-ph-copy" aria-hidden="true"></span> Duplicate
							</button>
							<!-- Loop (docs/multitrack-recorder.md, "Looping a clip"): what the clip shows becomes its loop, and its right edge drags out to repeat it. -->
							<button
								class="device-button-xs px-2"
								type="button"
								aria-pressed={!!clip.loop}
								aria-label="Loop clip"
								title={
									clip.loop
										? "Looped: play once again, and trim the clip back to what it holds (Shift+L)"
										: "Loop what the clip shows: drag its right edge out to repeat it (Shift+L)"
								}
								onclick={toggleLoopSelected}
							>
								<span class="i-ph-repeat" aria-hidden="true"></span> Loop
							</button>
							<!-- Switched off (docs/multitrack-recorder.md, "Switched-off clips"): the clip stays, dimmed, and plays nothing. -->
							<button
								class="device-button-xs px-2"
								type="button"
								aria-pressed={!!clip.muted}
								aria-label="Switch clip off"
								title={
									clip.muted
										? "Switched off: plays nothing; press to switch it on again (Shift+M)"
										: "Switch the clip off: it stays here, dimmed, and plays nothing (Shift+M)"
								}
								onclick={toggleMutedSelected}
							>
								<span class="i-ph-speaker-slash" aria-hidden="true"></span> Off
							</button>
							<button
								class="device-button-xs px-2"
								type="button"
								title="Remove (Delete); Shift+Delete closes the gap"
								onclick={() => {
									studio.deleteClips(selectedIds.length ? selectedIds : [clip.id]);
									selected = null;
									selectedIds = [];
								}}
							>
								<span class="i-ph-trash" aria-hidden="true"></span> Remove{selectedIds.length > 1
									? ` ${selectedIds.length}`
									: ""}
							</button>
						</span>
						<!-- Beats-anchored (docs/multitrack-recorder.md "Beats-anchored clips"): the clip keeps its beats when the tempo changes, a MIDI clip's notes with it, an audio clip stretched to fit. -->
						<label
							class="flex items-center gap-1 text-11px text-white/70"
							title="When the tempo changes, keep the clip's place and length in beats (a MIDI clip's notes move with it; an audio clip is stretched, pitch kept) instead of its seconds"
						>
							<input
								type="checkbox"
								checked={clip.anchor === "beats"}
								aria-label="Follow tempo"
								onchange={(e) =>
									studio.setClipAnchor(clip.id, e.currentTarget.checked ? "beats" : "seconds")
								}
							/>
							Follow tempo
						</label>
						{#if clip.sourceId}
							<!-- The clip tools (D4): each makes a new recording of the clip's audio and uploads it as an import. -->
							<span class="flex items-center gap-1">
								<button
									class="device-button-xs px-2"
									type="button"
									title="The clip's audio back to front, as a recording of its own"
									onclick={reverseSelected}
								>
									<span class="i-ph-arrows-left-right" aria-hidden="true"></span> Reverse
								</button>
								<button
									class="device-button-xs px-2"
									type="button"
									title="The clip's audio brought up to −1 dBFS, as a recording of its own"
									onclick={normalizeSelected}
								>
									<span class="i-ph-arrows-out-line-vertical" aria-hidden="true"></span> Normalize
								</button>
								<button
									class="device-button-xs px-2"
									type="button"
									title="The selected clips of this track rendered into one recording, gains, fades and crossfades baked in"
									disabled={!canConsolidate}
									onclick={consolidateSelected}
								>
									<span class="i-ph-arrows-in-line-horizontal" aria-hidden="true"></span>
									Consolidate
								</button>
								<button
									class="device-button-xs px-2"
									type="button"
									title="The tempo of this recording from its onsets, into the song's tempo"
									onclick={detectTempoOfSelected}
								>
									<span class="i-ph-metronome" aria-hidden="true"></span> Detect tempo
								</button>
							</span>
							<!-- Warp (docs/multitrack-recorder.md "Warping a clip"): the recording's own tempo, and the clip stretched (pitch kept) to play it at the song's; Alt-drag of the clip's right edge stretches by hand. -->
							<span class="flex items-center gap-2" role="group" aria-label="Warp">
								<label class="flex items-center gap-1">
									Clip tempo
									<input
										type="number"
										class="device-field w-18 text-12px py-0"
										min="20"
										max="400"
										step="0.1"
										value={clipTempoShown(clip) ?? ""}
										placeholder="uneven"
										aria-label="Clip tempo, beats per minute"
										oninput={(e) => {
											const bpm = Number((e.currentTarget as HTMLInputElement).value);
											clipTempoField = bpm > 0 ? { clipId: clip.id, bpm } : null;
										}}
										onkeydown={(e) => {
											if (e.key === "Enter") fitSelectedTempo();
										}}
									/>
									bpm
								</label>
								<button
									class="device-button-xs px-2"
									type="button"
									title="Stretch the clip so a recording at that tempo plays at the song's, pitch kept (no new recording); Alt-drag its right edge stretches by hand"
									onclick={fitSelectedTempo}
								>
									<span class="i-ph-arrows-out-line-horizontal" aria-hidden="true"></span> Fit to
									song
								</button>
								{#if clip.warp}
									{@const ratio = warpUniformRatio(clip.warp)}
									<span class="text-11px text-white/70" data-warp-readout>
										{ratio === null ? "warped unevenly" : `×${ratio.toFixed(2)}`}
									</span>
									<button
										class="device-button-xs px-2"
										type="button"
										title="Back to the recording's own speed"
										onclick={unwarpSelected}
									>
										<span class="i-ph-arrow-counter-clockwise" aria-hidden="true"></span> Unwarp
									</button>
								{/if}
							</span>
							<!-- Time-stretch and pitch (D5): a new recording at the ratio and shift; the clip follows its length. -->
							<span class="flex items-center gap-2" role="group" aria-label="Stretch">
								<label class="flex items-center gap-1">
									Length ×
									<input
										type="number"
										class="device-field w-16 text-12px py-0"
										min="0.25"
										max="4"
										step="0.05"
										bind:value={stretchRatio}
										aria-label="Stretch ratio"
									/>
								</label>
								<label class="flex items-center gap-1">
									Pitch
									<input
										type="number"
										class="device-field w-14 text-12px py-0"
										min="-24"
										max="24"
										step="1"
										bind:value={stretchSemitones}
										aria-label="Transpose, semitones"
									/>
									st
								</label>
								<button
									class="device-button-xs px-2"
									type="button"
									title="Stretch the clip's audio to the length and pitch, as a recording of its own"
									disabled={Math.abs(stretchRatio - 1) < 1e-6 && stretchSemitones === 0}
									onclick={stretchSelected}
								>
									<span class="i-ph-arrows-horizontal" aria-hidden="true"></span> Apply stretch
								</button>
							</span>
						{/if}
						{#if clip.alternates?.length}
							<span class="flex items-center gap-1 ml-auto">
								<button
									class="device-button-xs px-2"
									type="button"
									title="The previous take"
									aria-label="Previous take"
									onclick={() => studio.cycleTake(clip.id, -1)}
								>
									<span class="i-ph-caret-left" aria-hidden="true"></span>
								</button>
								<span class="tabular-nums">{studio.takesOf(clip.id)} takes</span>
								<button
									class="device-button-xs px-2"
									type="button"
									title="The next take"
									aria-label="Next take"
									onclick={() => studio.cycleTake(clip.id, 1)}
								>
									<span class="i-ph-caret-right" aria-hidden="true"></span>
								</button>
							</span>
						{/if}
					</div>
				{:else if timeRange}
					{@const r = timeRange}
					<!-- The ruler's range with no clip selected (docs/multitrack-recorder.md "Range edits"): edits across every track. -->
					<div
						class="device-screen flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-12px"
						role="group"
						aria-label="Range"
					>
						<span class="tabular-nums">Range {formatTime(r.start)} – {formatTime(r.end)}</span>
						<button
							class="device-button-xs px-2"
							type="button"
							title="Remove what the range covers on every track (Delete)"
							onclick={() => rangeEdit(studio.deleteRange(r.start, r.end, false))}
						>
							<span class="i-ph-trash" aria-hidden="true"></span> Delete
						</button>
						<button
							class="device-button-xs px-2"
							type="button"
							title="Remove it and close the gap: everything after moves earlier (Shift+Delete)"
							onclick={() => {
								if (rangeEdit(studio.deleteRange(r.start, r.end, true))) timeRange = null;
							}}
						>
							<span class="i-ph-arrows-in-line-horizontal" aria-hidden="true"></span> Ripple delete
						</button>
						<button
							class="device-button-xs px-2"
							type="button"
							title="Push everything from the range's start later by its length (Insert)"
							onclick={() => rangeEdit(studio.insertRange(r.start, r.end - r.start))}
						>
							<span class="i-ph-arrows-out-line-horizontal" aria-hidden="true"></span> Insert
							silence
						</button>
						<button
							class="device-button-xs px-2"
							type="button"
							title="Loop the range"
							onclick={() => studio.setLoop({ on: true, start: r.start, end: r.end })}
						>
							<span class="i-ph-repeat" aria-hidden="true"></span> Loop range
						</button>
						<button
							class="device-button-xs px-2"
							type="button"
							title="Clear the range (Escape on the timeline)"
							onclick={() => (timeRange = null)}
						>
							<span class="i-ph-x" aria-hidden="true"></span> Clear
						</button>
					</div>
				{/if}
			</section>
		</FloatingPanel>

		<!-- The songs and the notes, side by side from xl; each docks, floats or minimizes. -->
		<div class="mt-6 grid grid-cols-1 xl-grid-cols-2 gap-6 items-start">
			<!-- The Recordings panel (Kevin: "Songs" read as the project songs): the user's Studio songs and their revisions. -->
			<section aria-label="Recordings" class={songsMode === "minimised" ? "hidden" : ""}>
				<FloatingPanel
					open={songsMode !== "minimised"}
					floating={songsMode === "floating"}
					title="Recordings"
					storageKey="stemshovel.studio.songs-panel"
					width={520}
					height={560}
					onminimise={() => setMode("songs", "minimised")}
				>
					{#snippet controls()}
						<button
							class="button button-xs hidden lg-inline-flex"
							type="button"
							title={songsMode === "floating" ? "Dock the recordings" : "Pop out the recordings"}
							onclick={() => setMode("songs", songsMode === "floating" ? "docked" : "floating")}
						>
							<span
								class={
									songsMode === "floating" ? "i-ph-arrows-in-simple" : "i-ph-arrows-out-simple"
								}
								aria-hidden="true"
							></span>
						</button>
					{/snippet}
					{#if local}
						<p class="text-dim text-14px" data-local-recordings>
							This song is kept in this browser, recordings and all. Your songs live here once you
							{#if data.signedIn}
								<a class="link" href="/accounts">make or join an account</a>
							{:else}
								<a class="link" href={signInHref}>sign in or create an account</a>
							{/if}: the song kept here is then offered into it.
						</p>
					{:else if data.songs.length === 0}
						<p class="text-dim text-14px">No songs yet. Add a track, arm it and press Record.</p>
					{:else}
						<ul class="grid gap-1">
							{#each data.songs as s (s.id)}
								<li
									class="rounded-md border {s.id === songId
										? 'border-accent/60 bg-accent/5'
										: 'border-white/10'}"
									data-home-demo={s.id === data.homeDemoId ? "" : undefined}
								>
									<details open={s.id === songId}>
										<summary class="flex items-center gap-2 px-3 py-2 cursor-pointer list-none">
											<span class="i-ph-caret-right text-12px opacity-60" aria-hidden="true"></span>
											<button
												class="grow text-left font-500 truncate hover-text-accent"
												type="button"
												onclick={(e) => {
													e.preventDefault();
													if (studio.running) studio.stop();
													void autosaveNow().then(() => openSong(s));
												}}
											>
												{s.title}
											</button>
											<span class="text-11px opacity-60 tabular-nums shrink-0">
												{s.sources.length} {s.sources.length === 1 ? "take" : "takes"} ·
												{s.revisions.filter((r) => r.name).length} saved{s.shared
													? s.own
														? " · shared"
														: " · the band's"
													: ""}{s.id === data.homeDemoId ? " · home demo" : ""}
											</span>
											<ContextMenu
												ariaLabel="{s.title} actions"
												buttonBaseClasses="button button-xs opacity-70 hover-opacity-100 px-1"
												position="bottom right"
												items={[
													{
														id: "open",
														kind: "button",
														label: "Open",
														iconClass: "i-ph-folder-open",
														action: () => void autosaveNow().then(() => openSong(s)),
													},
													{
														id: "del",
														kind: "button",
														label: "Delete song",
														iconClass: "i-ph-trash",
														// The home page's demo stays until an admin chooses another (docs/multitrack-recorder.md, "The home demo").
														condition: s.id !== data.homeDemoId,
														action: () => removeSong(s),
													},
												]}
											/>
										</summary>
										<ul class="px-3 pb-2 grid gap-1 text-13px">
											{#each s.revisions as rev (rev.id)}
												<li class="flex flex-wrap items-center gap-2">
													<span class={rev.name ? "" : "opacity-60"}>
														{rev.name ?? `Autosave ${rev.number}`}
													</span>
													<span class="text-11px opacity-50 tabular-nums">
														{new Date(rev.createdAt).toLocaleString(undefined, {
															month: "short",
															day: "numeric",
															hour: "2-digit",
															minute: "2-digit",
														})}
													</span>
													<span class="ml-auto flex gap-1">
														<button
															class="button button-xs"
															type="button"
															title="What this revision differs in from the song as it stands now"
															aria-pressed={!!diffs[rev.id]}
															onclick={() => void compareRevision(rev)}
														>
															Compare
														</button>
														<button
															class="button button-xs"
															type="button"
															title="Restore this revision"
															onclick={() => void restoreRevision(rev)}
														>
															Restore
														</button>
														{#if rev.name}
															<ContextMenu
																ariaLabel="Revision actions"
																buttonBaseClasses="button button-xs px-1"
																position="bottom right"
																items={[
																	{
																		id: "rn",
																		kind: "button",
																		label: "Rename…",
																		iconClass: "i-ph-pencil-simple",
																		action: () => renameRevision(rev),
																	},
																	{
																		id: "rm",
																		kind: "button",
																		label: "Delete revision",
																		iconClass: "i-ph-trash",
																		action: () => removeRevision(rev),
																	},
																]}
															/>
														{/if}
													</span>
													{#if diffs[rev.id]}
														<ul
															class="basis-full grid gap-0.5 pl-4 text-12px opacity-80"
															aria-label="Changes since {rev.name ?? `autosave ${rev.number}`}"
														>
															{#each diffs[rev.id] as line (line)}
																<li>{line}</li>
															{/each}
														</ul>
													{/if}
												</li>
											{:else}
												<li class="opacity-60">Nothing saved yet.</li>
											{/each}
										</ul>
									</details>
								</li>
							{/each}
						</ul>
					{/if}
				</FloatingPanel>
			</section>

			<section aria-label="Notes" class={notesMode === "minimised" ? "hidden" : ""}>
				<FloatingPanel
					open={notesMode !== "minimised"}
					floating={notesMode === "floating"}
					title={`${!local && doc === "chart" ? "Chart" : "Notes"} for “${title || "this song"}”`}
					storageKey="stemshovel.studio.notes-panel"
					width={560}
					height={620}
					onminimise={() => setMode("notes", "minimised")}
				>
					{#snippet controls()}
						{#if !local}
							<IdeaDocTabs bind:doc />
						{/if}
						<button
							class="button button-xs hidden lg-inline-flex"
							type="button"
							title={notesMode === "floating" ? "Dock the notes" : "Pop out the notes"}
							onclick={() => setMode("notes", notesMode === "floating" ? "docked" : "floating")}
						>
							<span
								class={
									notesMode === "floating" ? "i-ph-arrows-in-simple" : "i-ph-arrows-out-simple"
								}
								aria-hidden="true"
							></span>
						</button>
					{/snippet}
					{#if local}
						<!-- Signed out, the notes live with the song in this browser (studioLocal.ts). -->
						{#key notesKey}
							<label class="block">
								<span class="sr-only">Notes</span>
								<textarea
									class="block w-full min-h-200px rounded-md border border-current/40 bg-black/40 px-3 py-2 font-mono text-13px leading-relaxed focus:(border-accent outline-none)"
									placeholder="Notes: lyrics, chords, a tuning… kept in this browser with the song"
									value={notes}
									oninput={(e) => {
										notes = e.currentTarget.value;
										if (localNotesTimer) clearTimeout(localNotesTimer);
										localNotesTimer = setTimeout(() => void saveLocalNow(), 600);
									}}
								></textarea>
							</label>
						{/key}
					{:else}
						{#key `${songId ?? "new"}/${notesKey}`}
							<IdeaDocs
								{doc}
								idea={{ id: songId, notes, chart, title: title || "this song" }}
								ensureIdea={ensureSong}
								onnotes={(m) => (notes = m)}
								onchart={(m) => (chart = m)}
								onsaved={songDocSaved}
							/>
						{/key}
					{/if}
				</FloatingPanel>
			</section>
		</div>

		<PageCopySection
			html={data.copy.bodyHtml}
			docsHref="/docs/studio"
			docsLabel="Dawn docs"
			docsLead="Learn more about using Dawn, the multitrack recorder, in the user docs."
		/>
	</main>

	{#snippet timingBlock()}
		<div
			class="px-3 pt-3 pb-4 grid gap-4 [&_span.device-button-label]-(block mb-2 text-blue-100/90)"
		>
			<div class="flex items-end gap-3">
				<label class="block grow">
					<span class="device-button-label">Tempo · {studio.arrangement.bpm} bpm</span>
					<input
						class="w-full accent-maximumYellow"
						type="range"
						min="30"
						max="300"
						step="1"
						value={studio.arrangement.bpm}
						aria-label="Tempo in beats per minute"
						onchange={(e) => studio.setBpm(Number(e.currentTarget.value))}
					/>
				</label>
				<button
					class="device-button-xs px-3 mb-1"
					type="button"
					aria-label="Tap the tempo"
					title="Tap the tempo"
					onclick={() => metronome.tap()}
				>
					Tap
				</button>
			</div>
			<!-- The meter: beats a bar over the note a beat is (docs/multitrack-recorder.md "Time-signature denominators"); the tempo stays in quarter notes. -->
			<div class="grid grid-cols-2 gap-2">
				<label class="block">
					<span class="device-button-label">Beats per bar</span>
					<select
						class="device-field w-full"
						value={studio.arrangement.beatsPerBar}
						aria-label="Beats per bar"
						onchange={(e) => studio.setBeatsPerBar(Number(e.currentTarget.value))}
					>
						{#each [2, 3, 4, 5, 6, 7] as n (n)}<option value={n}>{n}</option>{/each}
					</select>
				</label>
				<label class="block">
					<span class="device-button-label">Beat note</span>
					<select
						class="device-field w-full"
						value={studio.arrangement.beatUnit ?? 4}
						aria-label="Beat note"
						title="The time signature's bottom number: 8 for 6/8. The tempo stays in quarter notes a minute, as a DAW counts it."
						onchange={(e) =>
							studio.setBeatsPerBar(studio.arrangement.beatsPerBar, Number(e.currentTarget.value))
						}
					>
						{#each [2, 4, 8, 16] as n (n)}<option value={n}>{n}</option>{/each}
					</select>
				</label>
			</div>
			<!-- The song's rate (docs/multitrack-recorder.md "Sample rates"): what the renders come out at; recording stays at the device's. -->
			<label class="block">
				<span class="device-button-label">Sample rate</span>
				<select
					class="device-field w-full"
					value={songSampleRate(studio.arrangement)}
					aria-label="Sample rate"
					onchange={(e) => studio.setSampleRate(Number(e.currentTarget.value))}
				>
					{#each STUDIO_SAMPLE_RATES as r (r)}<option value={r}>{formatKhz(r)} kHz</option>{/each}
				</select>
				<span class="mt-1 block text-12px text-blue-100/70">
					The mix, the stems and the project files come out at this rate{studio.sampleRate !==
					songSampleRate(studio.arrangement)
						? `; this device records at ${formatKhz(studio.sampleRate)} kHz, resampled on the way out`
						: ""}.
				</span>
			</label>
			<!-- The tempo map (D5): a change from the playhead on, shown as a flag on the ruler. -->
			<div class="grid gap-2" role="group" aria-label="Changes at the playhead">
				<span class="device-button-label !mb-0">
					Changes at {formatTime(studio.position)}
					{#if studio.tempoChanges.length || studio.meterChanges.length || studio.keyChanges.length}
						·
						{studio.tempoChanges.length + studio.meterChanges.length + studio.keyChanges.length} on
						the ruler
					{/if}
				</span>
				<div class="flex items-center gap-2 text-13px">
					<input
						type="number"
						class="device-field w-20 text-12px py-0"
						min="30"
						max="300"
						step="1"
						bind:value={tempoChangeBpm}
						aria-label="Tempo at the playhead, beats per minute"
					/>
					<button
						class="device-button-xs px-2"
						type="button"
						title="A tempo change at the playhead: this tempo from here on"
						disabled={studio.position <= 0}
						onclick={addTempoChange}
					>
						Add tempo change
					</button>
					<label
						class="flex items-center gap-1 text-11px text-white/70"
						title="Reach the tempo gradually from the tempo before, each beat a little longer or shorter than the last"
					>
						<input type="checkbox" bind:checked={tempoChangeRamp} /> Ramp
					</label>
				</div>
				<div class="flex items-center gap-2 text-13px">
					<select
						class="device-field w-16 text-12px py-0"
						bind:value={meterChangeBeats}
						aria-label="Beats per bar at the playhead"
					>
						{#each [2, 3, 4, 5, 6, 7] as n (n)}<option value={n}>{n}</option>{/each}
					</select>
					<span class="text-white/50">/</span>
					<select
						class="device-field w-16 text-12px py-0"
						bind:value={meterChangeUnit}
						aria-label="Beat note at the playhead"
					>
						{#each [2, 4, 8, 16] as n (n)}<option value={n}>{n}</option>{/each}
					</select>
					<button
						class="device-button-xs px-2"
						type="button"
						title="A meter change at the playhead: this many beats a bar from here on"
						disabled={studio.position <= 0}
						onclick={addMeterChange}
					>
						Add meter change
					</button>
				</div>
				<div class="flex items-center gap-2 text-13px">
					<input
						type="text"
						class="device-field w-24 text-12px py-0"
						maxlength="20"
						placeholder="F#m"
						bind:value={keyChangeText}
						aria-label="Key at the playhead"
					/>
					<button
						class="device-button-xs px-2"
						type="button"
						title="A key change at the playhead: this key from here on"
						disabled={studio.position <= 0}
						onclick={addKeyChange}
					>
						Add key change
					</button>
				</div>
			</div>
			<label class="block">
				<span class="device-button-label">Key · {studio.arrangement.key || "none"}</span>
				<input
					type="text"
					class="device-field w-full text-13px"
					maxlength="20"
					placeholder="C major, F#m, A♭"
					aria-label="Song key"
					value={studio.arrangement.key ?? ""}
					onchange={(e) => studio.setKey(e.currentTarget.value)}
				/>
			</label>
			<label class="flex items-center gap-2 text-13px text-blue-100/90">
				<input
					type="checkbox"
					class="accent-maximumYellow"
					checked={studio.arrangement.click}
					onchange={(e) => studio.setClick(e.currentTarget.checked)}
				/>
				Click while the song plays
			</label>
			<label class="flex items-center gap-2 text-13px text-blue-100/90">
				<input
					type="checkbox"
					class="accent-maximumYellow"
					checked={studio.arrangement.countIn}
					onchange={(e) => studio.setCountIn(e.currentTarget.checked)}
				/>
				Count in a bar before recording
			</label>
			<label class="flex items-center gap-2 text-13px text-blue-100/90">
				<input
					type="checkbox"
					class="accent-maximumYellow"
					checked={studio.playArmed}
					onchange={(e) => (studio.playArmed = e.currentTarget.checked)}
				/>
				Hear an armed track's clips while recording over them
			</label>
			<p class="text-12px opacity-70">
				Output latency {studio.outputLatencyMs} ms · input shift
				{Math.round(inputSources.latencyMs)} ms (Calibrate in the Inputs panel).
			</p>
		</div>
	{/snippet}

	{#snippet sendBlock()}
		{#if local}
			<div class="px-3 py-2 text-13px text-dim whitespace-normal max-w-72">
				Sending to a song, and loading a song's stems, need an account.
				{#if data.signedIn}
					<a class="link" href="/accounts">Make or join one</a>
				{:else}
					<a class="link" href={signInHref}>Sign in or create one</a>
				{/if}
				and this song comes along.
			</div>
		{:else}
			<div class="px-3 py-2 grid gap-2 text-13px">
				<label class="block">
					<span class="block mb-1 opacity-80">Send to a song</span>
					<select
						class="field w-full"
						value={targetSong?.id ?? ""}
						aria-label="Song"
						onchange={(e) => (targetSongId = e.currentTarget.value)}
					>
						{#each data.projects as p (p.id)}
							{#if p.songs.length}
								<optgroup label={p.name}>
									{#each p.songs as s (s.id)}<option value={s.id}>{s.title}</option>{/each}
								</optgroup>
							{/if}
						{/each}
					</select>
				</label>
				<div class="grid gap-2">
					<button
						class="button button-xs justify-start"
						type="button"
						disabled={bouncing || !targetSong || !studio.arrangement.clips.length}
						onclick={() => void addAsDemo()}
					>
						<span class="i-ph-waveform" aria-hidden="true"></span> Add mix as demo
					</button>
					<button
						class="button button-xs justify-start"
						type="button"
						disabled={bouncing || !targetSong || !studio.arrangement.clips.length}
						onclick={() => void addAsStems()}
					>
						<span class="i-ph-stack" aria-hidden="true"></span> Add tracks as stems
					</button>
					<!-- A DAWproject into the song's files, rendered by the jobs function; the link arrives as a notification. -->
					<div class="flex flex-wrap items-center gap-2">
						<button
							class="button button-xs justify-start"
							type="button"
							disabled={
								savingDawproject || !targetSong || !songId || !studio.arrangement.clips.length
							}
							title="A DAWproject of this song, made in the background and kept in the song's files with a permanent link; opens in Bitwig, Studio One, Cubase, Nuendo and Dawn"
							onclick={() => void saveDawprojectToSong()}
						>
							<span class="i-ph-archive" aria-hidden="true"></span>
							{savingDawproject ? "Starting…" : "Save a DAWproject to the song"}
						</button>
						<select
							class="field"
							aria-label="Audio inside the DAWproject"
							value={dawprojectAudio}
							onchange={(e) => (dawprojectAudio = e.currentTarget.value as typeof dawprojectAudio)}
						>
							<option value="flac">FLAC</option>
							<option value="wav24">24-bit WAV</option>
							<option value="wav16">16-bit WAV</option>
						</select>
					</div>
				</div>
				<!-- A fresh song from these tracks, with Dawn's tempo, meter and key as the song's changes. -->
				<label class="block border-t border-white/10 pt-2">
					<span class="block mb-1 opacity-80">New song in</span>
					<select
						class="field w-full"
						value={newSongProject?.id ?? ""}
						aria-label="Project for the new song"
						onchange={(e) => (newSongProjectId = e.currentTarget.value)}
					>
						{#each data.projects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
					</select>
				</label>
				<div class="grid gap-2">
					<button
						class="button button-xs justify-start"
						type="button"
						disabled={bouncing || !newSongProject || !studio.arrangement.clips.length}
						title="A new song named after this one, with its tempo, meter and key, and the tracks as its stems"
						onclick={() => void newSongFromTracks()}
					>
						<span class="i-ph-plus" aria-hidden="true"></span> New song with these tracks
					</button>
					<!-- The other way: the song's stems as a new Dawn song (docs/multitrack-recorder.md, "A song's stems in"). -->
					<button
						class="button button-xs justify-start"
						type="button"
						disabled={bouncing || loadingStems || !targetSong}
						title="The song's stems as they are now, each on a track of a new Dawn song named after it"
						onclick={() => void loadSongStems()}
					>
						<span class="i-ph-download-simple" aria-hidden="true"></span>
						{loadingStems ? "Loading…" : "Load the song's stems"}
					</button>
				</div>
			</div>
		{/if}
	{/snippet}

	<!-- The piano-roll editor: a MIDI clip's notes, floating from lg, docked below (docs/multitrack-recorder.md, phase 3b). -->
	<FloatingPanel
		open={rollClip !== null}
		title="Notes · {rollClip?.name ?? ''}"
		storageKey="stemshovel.studio.roll-panel"
		width={820}
		height={460}
		onminimise={() => (rollClipId = null)}
	>
		{#if rollClip}
			{#key rollClip.id}
				<PianoRoll clipId={rollClip.id} />
			{/key}
		{/if}
	</FloatingPanel>

	<!-- Export (docs/dawn-daw-plan.md, D3): what to render and how; the files download when done. -->
	<FloatingPanel
		open={exportOpen}
		title="Export · {title || 'this song'}"
		storageKey="stemshovel.studio.export-panel"
		width={560}
		height={520}
		onminimise={() => (exportOpen = false)}
	>
		<div class="p-4">
			<ExportPanel
				trackCount={
					studio.arrangement.tracks.filter((t) =>
						studio.arrangement.clips.some((c) => c.trackId === t.id),
					).length
				}
				busCount={studio.arrangement.buses?.length ?? 0}
				busy={bouncing}
				step={exportStep}
				results={exportResults}
				onexport={(o, zip) => void runExport(o, zip)}
			/>
		</div>
	</FloatingPanel>

	<!-- Comments on the song (docs/dawn-daw-plan.md, D7): a thread pinned to moments; the markers sit on the ruler. -->
	<FloatingPanel
		open={commentsOpen}
		title="Comments · {title || 'this song'}"
		storageKey="stemshovel.studio.comments-panel"
		width={460}
		height={520}
		onminimise={() => (commentsOpen = false)}
	>
		<div class="p-3">
			{#if local}
				<p class="text-13px text-dim">
					Comments go on a song in an account. <a class="link" href={signInHref}>Sign in</a> to keep
					this one there first.
				</p>
			{:else if songId}
				<StudioComments
					{comments}
					position={studio.position}
					userId={me}
					canDelete={(c: StudioCommentView) => c.userId === me || isAdmin}
					busy={commentsBusy}
					onpost={(input) => void postComment(input)}
					ondelete={(id) => void removeComment(id)}
					onjump={(at) => studio.seek(at)}
				/>
			{:else}
				<p class="text-13px text-dim">Record or import something first: comments go on a song.</p>
			{/if}
		</div>
	</FloatingPanel>

	<!-- The library (docs/dawn-daw-plan.md, D6): every recording the song holds, dragged onto a track or heard alone. -->
	<FloatingPanel
		open={libraryOpen}
		title="Library"
		storageKey="stemshovel.studio.library-panel"
		width={480}
		height={520}
		onminimise={() => {
			libraryOpen = false;
			previewSource(null);
		}}
	>
		<div class="p-3">
			<LibraryPanel
				items={libraryItems}
				sampleRate={songSampleRate(studio.arrangement)}
				playing={previewing}
				onpreview={previewSource}
			/>
		</div>
	</FloatingPanel>

	<FloatingPanel
		open={inputsOpen}
		title="Inputs"
		storageKey="stemshovel.studio.inputs-panel"
		width={560}
		height={560}
		onminimise={() => (inputsOpen = false)}
	>
		<div class="grid gap-4 @2xl-grid-cols-3">
			{#each ["mic", "line", "computer"] as const as source (source)}
				<section class="rounded-md border border-white/10 p-2" aria-label="{source} settings">
					<div class="flex items-center justify-between gap-2 mb-2">
						<span class="font-600 text-13px capitalize">
							{source === "mic" ? "Microphone" : source === "line" ? "Line in" : "Computer"}
						</span>
						<button
							class="button button-xs"
							type="button"
							onclick={() => {
								if (inputSources.has(source)) inputSources.stop(source);
								else orNotify(studio.requestInput(source));
							}}
						>
							{inputSources.has(source) ? "Close" : "Open"}
						</button>
					</div>
					<span
						class="block h-1 w-full rounded bg-blue-100/10 overflow-hidden mb-2"
						aria-hidden="true"
					>
						<span
							class="block h-full rounded {inputSources.levels[source] > 0.85
								? 'bg-red-500'
								: 'bg-blue-300'}"
							style:width="{inputSources.levels[source] * 100}%"
						></span>
					</span>
					<InputSourceSettings {source} calibrateDisabled={studio.running} />
				</section>
			{/each}
		</div>
	</FloatingPanel>
	<FloatingPanel
		open={metroOpen}
		title="Metronome"
		storageKey="stemshovel.studio.metronome-panel"
		width={640}
		height={520}
		onminimise={() => (metroOpen = false)}
	>
		<Metronome />
	</FloatingPanel>
	<!-- The tuner, from the amp's Tuner button: before the amp in the page, so that docked it sits above it. -->
	<TunerPanel
		open={tunerOpen}
		storageKey="stemshovel.studio.tuner-panel"
		onclose={() => (tunerOpen = false)}
	/>
	<!-- The Practice Amp's panel (docs/practice-amp.md): hosted in the Studio's context, a track takes it as heard. -->
	<FloatingPanel
		open={ampOpen}
		title="Practice amp"
		storageKey="stemshovel.studio.amp-panel"
		width={900}
		height={600}
		onminimise={() => toggleAmp()}
	>
		<div class="p-2">
			<PracticeAmp
				sitePresets={data.ampSitePresets}
				account={data.account}
				presets={data.ampPresets}
				presetAdmin={data.presetAdmin}
				metronomeOpen={metroOpen}
				onmetronome={() => (metroOpen = !metroOpen)}
				{tunerOpen}
				ontuner={() => (tunerOpen = !tunerOpen)}
			/>
		</div>
	</FloatingPanel>
	<!-- The instruments' panels, as on the looper page: hosted in the Studio's context, they play into an armed track. -->
	<FloatingPanel
		open={drumsOpen}
		title="Drum machine"
		storageKey="stemshovel.studio.drum-panel"
		onminimise={() => toggleDrums()}
	>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div onpointerdowncapture={() => (spaceOwner = "drums")}>
			<DrumMachine
				kits={data.kits}
				keyboard={spaceOwner === "drums"}
				account={data.account}
				beats={data.beats}
				textToBeat={data.textToBeat}
			/>
		</div>
	</FloatingPanel>
	<FloatingPanel
		open={pianoOpen}
		title="Piano"
		storageKey="stemshovel.studio.piano-panel"
		width={980}
		onminimise={() => togglePiano()}
	>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div onpointerdowncapture={() => (spaceOwner = "piano")}>
			<Piano
				warm
				samplesBase={data.pianoSamplesBase}
				keyboard={spaceOwner === "piano"}
				sitePresets={data.sitePresets}
				account={data.account}
				presets={data.pianoPresets}
				presetAdmin={data.presetAdmin}
			/>
		</div>
	</FloatingPanel>
	<FloatingPanel
		open={chordsOpen}
		title="Chord player"
		storageKey="stemshovel.studio.chords-panel"
		width={760}
		height={720}
		onminimise={() => toggleChords()}
	>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div onpointerdowncapture={() => (spaceOwner = "chords")}>
			<ChordPlayer
				samplesBase={data.pianoSamplesBase}
				keyboard={spaceOwner === "chords"}
				sitePresets={data.chordPresets}
				account={data.account}
				presets={data.pianoPresets}
				presetAdmin={data.presetAdmin}
				chordStyles={data.chordStyles}
				pad={false}
			/>
		</div>
	</FloatingPanel>
</div>
