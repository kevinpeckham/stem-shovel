import { MIDI_MAX_BYTES } from "#lib/constants/midiFormats.js";
import {
	renameStem,
	reorderStems,
	setSongVersion,
	setStemDetail,
	setStemNotes,
	setStemTint,
} from "#lib/remote/songs.remote.js";
import type { StemDetailField } from "#lib/val/SongSchema.js";
import { notify } from "#lib/state/notifications.svelte.js";
import { postJson, type Reservation, uploadMidiFile, uploadStemFile } from "#lib/upload.js";
import { bumpVersion } from "#lib/utils/bumpVersion.js";
import { errorMessage } from "#lib/utils/errorMessage.js";
import { formatBytes } from "#lib/utils/formatBytes.js";
import { midiContentType } from "#lib/utils/midiContentType.js";

/** What the stem actions read of the song (the page's data). */
export interface StemActionsSong {
	id: string;
	version: string;
	/** The arrangement whose stems the page shows (docs/arrangements.md); null for Main. */
	arrangementId?: string | null;
}

/** What the page supplies: the song and what to do once something is saved. */
export interface StemActionsOptions {
	/** The song as saved (the page's data, so a function). */
	song: () => StemActionsSong;
	/** After a save: the page's data again (refreshAll). */
	onsaved: () => Promise<void>;
	/** Recolor a row in the player without saving, for a color still being picked (the engine's retint); none, no preview. */
	retint?: (stemId: string, tint: string | null) => void;
}

/** A stem's new file on its way: the upload's percent, then decoding, or why it failed. */
interface ReplaceJob {
	percent: number;
	stage: string;
	error?: string;
}

/** A stem's MIDI file on its way, or why it was refused or failed. */
interface MidiJob {
	percent: number;
	error?: string;
}

type BumpLevel = "major" | "minor" | "patch";

/**
 * What a member does to one stem from its row menu (docs/song-page.md, step 7):
 * a new version of its file, its MIDI file, its name and tint; the order of the
 * rows; and, after stems change, the offer to bump the song's version (the user
 * decides, nothing bumps itself).
 */
export class StemActions {
	/** "Upload new version" in flight, by stem id. */
	replacing = $state<Record<string, ReplaceJob>>({});
	/** A MIDI upload in flight or refused, by stem id. */
	midiJobs = $state<Record<string, MidiJob>>({});
	/** Stems changed: the banner offers a version bump. */
	versionOffer = $state(false);
	versionBusy = $state(false);
	#opts: StemActionsOptions;
	/** The tint each previewed row had before its preview began, to put back if the color is not saved. */
	#beforePreview = new Map<string, string | null>();

	constructor(opts: StemActionsOptions) {
		this.#opts = opts;
	}

	/** Stems changed (a replace here, or the uploader's callback): offer the bump. */
	offer = () => {
		this.versionOffer = true;
	};

	/** "Keep v…": no bump this time. */
	dismiss = () => {
		this.versionOffer = false;
	};

	/** Bump the song's version by one level, then drop the offer either way. */
	bump = async (level: BumpLevel) => {
		this.versionBusy = true;
		try {
			const song = this.#opts.song();
			const next = bumpVersion(song.version, level);
			await setSongVersion({ id: song.id, version: next });
			await this.#opts.onsaved();
			notify(`Version bumped to v${next}`);
		} finally {
			this.versionBusy = false;
			this.versionOffer = false;
		}
	};

	/**
	 * "Upload new version" for one stem: same pipeline as adding, but the
	 * reservation is /api/stems/[id]/replace, which keeps the row and label.
	 */
	replace = async (stemId: string, input: HTMLInputElement) => {
		const file = input.files?.[0];
		input.value = "";
		if (!file) return;
		const ctx = new AudioContext({ sampleRate: 32_000 });
		this.replacing[stemId] = { percent: 0, stage: "uploading" };
		try {
			await uploadStemFile(
				file,
				() =>
					postJson<Reservation>(`/api/stems/${stemId}/replace`, {
						filename: file.name,
						sizeBytes: file.size,
					}),
				{
					ctx,
					onProgress: (p) => (this.replacing[stemId] = { ...this.replacing[stemId], percent: p }),
					onDecoding: () =>
						(this.replacing[stemId] = { ...this.replacing[stemId], stage: "decoding" }),
				},
			);
			delete this.replacing[stemId];
			await this.#opts.onsaved();
			this.versionOffer = true;
		} catch (err) {
			this.replacing[stemId] = {
				...this.replacing[stemId],
				stage: "error",
				error: (err as Error).message,
			};
		} finally {
			await ctx.close();
		}
	};

	/**
	 * The row's tint from the menu (a preset's id, a `#rrggbb` or null): saved
	 * on the song, the player retints in place on the refresh. A save that
	 * fails puts back what the row wore before a preview.
	 */
	tint = async (stemId: string, tint: string | null) => {
		const before = this.#beforePreview.get(stemId);
		const previewed = this.#beforePreview.delete(stemId);
		try {
			await setStemTint({ id: stemId, tint });
			await this.#opts.onsaved();
		} catch (e) {
			if (previewed) this.#opts.retint?.(stemId, before ?? null);
			notify(`Could not set the tint: ${errorMessage(e)}`, { kind: "error" });
		}
	};

	/**
	 * A color still being picked: the row wears it at once, nothing is saved
	 * (a save is a command and a refresh, too much for every step of a drag).
	 * `current` is what the row wears now; the first preview remembers it.
	 */
	preview = (stemId: string, tint: string, current: string | null) => {
		if (!this.#opts.retint) return;
		if (!this.#beforePreview.has(stemId)) this.#beforePreview.set(stemId, current);
		this.#opts.retint(stemId, tint);
	};

	/** One save from the row menu's fields: refreshes on success; says what failed and answers false otherwise, so the field keeps what was typed. */
	async #saveField(what: string, save: () => Promise<unknown>): Promise<boolean> {
		try {
			await save();
			await this.#opts.onsaved();
			return true;
		} catch (e) {
			notify(`Could not save the ${what}: ${errorMessage(e)}`, { kind: "error" });
			return false;
		}
	}

	/** The name typed into the row menu's field (docs/stem-engine.md, "A stem's details"); an empty or unchanged one is not saved. */
	renameTo = async (stemId: string, current: string, typed: string): Promise<boolean> => {
		const label = typed.trim();
		if (!label || label === current) return false;
		return this.#saveField("name", () => renameStem({ id: stemId, label }));
	};

	/** The instrument or the player typed into the row menu's field; empty clears it. */
	setDetail = (stemId: string, field: StemDetailField, typed: string): Promise<boolean> =>
		this.#saveField(field, () => setStemDetail({ id: stemId, field, value: typed.trim() }));

	/** The stem's notes from the notes panel; empty clears them. */
	saveNotes = (stemId: string, notes: string): Promise<boolean> =>
		this.#saveField("notes", () => setStemNotes({ id: stemId, notes: notes.trim() }));

	/**
	 * Rename from the row menu. A prompt keeps this one-click; the load refresh
	 * carries the new label into the player without re-decoding (StemPlayer
	 * relabels in place).
	 */
	rename = async (stemId: string, current: string) => {
		const label = prompt("Stem name", current)?.trim();
		if (!label || label === current) return;
		await renameStem({ id: stemId, label });
		await this.#opts.onsaved();
	};

	/** A stem's optional MIDI file: uploaded from the row menu; a badge on the row when present. */
	uploadMidi = async (stemId: string, input: HTMLInputElement) => {
		const file = input.files?.[0];
		input.value = "";
		if (!file) return;
		if (!midiContentType(file.name)) {
			this.midiJobs = {
				...this.midiJobs,
				[stemId]: { percent: 0, error: `${file.name} is not a MIDI file (.mid or .midi).` },
			};
			return;
		}
		if (file.size > MIDI_MAX_BYTES) {
			this.midiJobs[stemId] = {
				percent: 0,
				error: `${file.name} is over ${formatBytes(MIDI_MAX_BYTES)}.`,
			};
			return;
		}
		this.midiJobs = { ...this.midiJobs, [stemId]: { percent: 0 } };
		try {
			await uploadMidiFile(
				stemId,
				file,
				(percent) => (this.midiJobs = { ...this.midiJobs, [stemId]: { percent } }),
			);
			await this.#opts.onsaved();
			// Reassign rather than delete: a removed key does not notify the row.
			this.midiJobs = Object.fromEntries(
				Object.entries(this.midiJobs).filter(([id]) => id !== stemId),
			);
		} catch (e) {
			this.midiJobs = {
				...this.midiJobs,
				[stemId]: { percent: 0, error: errorMessage(e) },
			};
		}
	};

	/** A member dragged the rows into a new order: it becomes the arrangement's order, for everyone. */
	saveOrder = async (ids: string[]) => {
		const song = this.#opts.song();
		try {
			await reorderStems({ songId: song.id, ids, arrangementId: song.arrangementId ?? null });
			await this.#opts.onsaved();
			notify("Stem order saved");
		} catch (e) {
			notify(`Could not save the stem order: ${errorMessage(e)}`, { kind: "error" });
		}
	};
}
