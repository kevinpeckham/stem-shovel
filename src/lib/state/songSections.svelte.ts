import { barSecondsAt, snapToAnchor, snapToDownbeat, type BarGrid } from "#lib/audio/measures.js";
import { detectSections, saveSections } from "#lib/remote/songs.remote.js";
import type { SectionsAnswer } from "#lib/server/aiDetect.js";
import { notify } from "#lib/state/notifications.svelte.js";
import type { SongChanges } from "#lib/state/songChanges.svelte.js";
import { errorMessage } from "#lib/utils/errorMessage.js";
import { nextSectionName } from "#lib/utils/nextSectionName.js";
import { placedSections, type AlignedChart } from "#lib/utils/placedSections.js";
import { snappedToBarsNotice } from "#lib/utils/snappedToBarsNotice.js";
import { snapRowsToBars } from "#lib/utils/snapRowsToBars.js";
import { sectionsSourceWords } from "#lib/utils/sectionsSourceWords.js";
import type { SongChange } from "#lib/val/SongChangeSchema.js";
import type { SongSection } from "#lib/val/SongSectionSchema.js";

/** One row of the editor: the name, and the start as typed (and as first shown, with its exact seconds). */
interface SectionRow {
	name: string;
	time: string;
	shown: string;
	seconds: number | null;
	/** The row "Add row" just made: the tab puts the cursor in its name, selected, so typing replaces it. */
	fresh?: boolean;
}

/** What the page supplies: the song, the position helpers, the chart alignment and what to do after a save. */
export interface SongSectionsOptions {
	/** The song's id, its saved sections and its tempo, key and meter changes (the page's data, so a function). */
	song: () => { id: string; sections: SongSection[]; changes: SongChange[] };
	/** The song's bar grid, which detected starts snap to (null without a tempo and a time signature). */
	grid: () => BarGrid | null;
	/** The song has a chart the AI can read with the mix. */
	hasScore: () => boolean;
	/** The position helpers every editor shares (editPos, rowSeconds, positionMessage). */
	changes: SongChanges;
	/** The chart aligned to the stems (SongCheck's alignChart). */
	alignChart: () => Promise<AlignedChart>;
	/** After a save: the page's data again (refreshAll). */
	onsaved: () => Promise<void>;
}

/**
 * The song settings' Sections tab (SongSectionsTab.svelte): the rows of
 * name and start, filled from the song, edited and saved; "Detect"
 * (the listening model) and "Place from chart" (the chart aligned to the
 * stems), each saved at once when the song has no sections, else offered.
 */
export class SongSections {
	rows = $state<SectionRow[]>([]);
	error = $state<string | null>(null);
	saving = $state(false);
	busy = $state(false);
	answer = $state<SectionsAnswer | null>(null);
	/** Where the offered sections came from: the listening model, or the chart aligned to the stems. */
	source = $state<"ai" | "chart">("ai");
	#opts: SongSectionsOptions;

	constructor(opts: SongSectionsOptions) {
		this.#opts = opts;
	}

	/** How the tab names its offered answer ("the chart" / "placed", or the AI's). */
	get words() {
		return sectionsSourceWords(this.source, this.#opts.hasScore());
	}

	/** The rows as the song has them. */
	reset = () => {
		const { changes } = this.#opts;
		this.rows = this.#opts.song().sections.map((s) => ({
			name: s.name,
			time: changes.editPos(s.start),
			shown: changes.editPos(s.start),
			seconds: s.start,
		}));
	};

	/** "Add row": a name of its own (utils/nextSectionName.ts), starting at the top; it alone is the new one. */
	add = () => {
		this.rows = [
			...this.rows.map((row): SectionRow => ({ ...row, fresh: undefined })),
			{
				name: nextSectionName(this.rows.map((r) => r.name)),
				time: this.#opts.changes.editPos(0),
				shown: "",
				seconds: null,
				fresh: true,
			},
		];
	};

	/**
	 * A row starting at a position in the song, for the player's "add a section at the playhead": named as
	 * Add row names one, its start shown in the editor's format with the exact seconds under it, so saved
	 * untouched it starts where the playhead was. Call it once the settings are open: opening puts the saved rows back.
	 */
	addAt = (seconds: number) => {
		const at = this.#opts.changes.editPos(seconds);
		this.rows = [
			...this.rows.map((row): SectionRow => ({ ...row, fresh: undefined })),
			{
				name: nextSectionName(this.rows.map((r) => r.name)),
				time: at,
				shown: at,
				seconds,
				fresh: true,
			},
		];
	};

	remove = (i: number) => {
		this.rows = this.rows.filter((_, j) => j !== i);
	};

	/** The rows with each start that slipped off a bar line moved onto it (utils/snapRowsToBars.ts), and how many. */
	get #snapped() {
		return snapRowsToBars(this.rows, this.#opts.grid(), this.#opts.changes);
	}

	/** How many starts sit a fraction of a beat off a bar line: the tab's offer to snap them. */
	get offBar(): number {
		return this.#snapped.moved;
	}

	/** "Snap to bars": those starts onto their bar lines, in the rows only; Save sections stores them. */
	snapToBars = () => {
		const { rows, moved } = this.#snapped;
		if (!moved) return;
		this.rows = rows;
		notify(snappedToBarsNotice(moved, "start", "Save sections"), { kind: "info" });
	};

	async #persist(next: SongSection[]) {
		this.error = null;
		this.saving = true;
		try {
			await saveSections({ id: this.#opts.song().id, sections: next });
			await this.#opts.onsaved();
			this.reset();
			notify("Sections saved");
		} catch (e) {
			this.error = errorMessage(e);
		} finally {
			this.saving = false;
		}
	}

	// "Detect": the listening model splits the mix into sections, with the song's score when it has one
	// (docs/audio-engine.md, "Detect sections"); saved at once when the song has none, else offered.
	detect = async () => {
		this.busy = true;
		this.source = "ai";
		this.answer = null;
		this.error = null;
		try {
			const answer = await detectSections({ id: this.#opts.song().id });
			if (answer.sections.length === 0) {
				notify("The AI could not tell the sections apart", { kind: "info" });
				return;
			}
			if (this.#opts.song().sections.length === 0) {
				this.answer = answer;
				await this.useAnswer();
			} else this.answer = answer;
		} catch (e) {
			const status = (e as { status?: unknown }).status;
			this.error =
				status === 409 ? "The mix is still rendering; try again in a moment" : errorMessage(e);
		} finally {
			this.busy = false;
		}
	};

	/** "Use these": the offered sections become the song's, after a confirm when it has some. */
	useAnswer = async () => {
		const offered = this.answer;
		if (!offered) return;
		const song = this.#opts.song();
		if (
			song.sections.length > 0 &&
			!confirm(`Replace the song's sections with the ${this.words.ones} ones?`)
		)
			return;
		// Each start to the bar line it was heard near, and onto a key change within a bar of it (docs/audio-engine.md, "Snapped to the bar").
		// A snapped start is kept exact: rounded to the tenth of a second it would sit off its bar line again.
		// Without a grid it is a time as heard, and a tenth of a second is all it is good for.
		const grid = this.#opts.grid();
		const keyStarts = song.changes.filter((c) => c.kind === "key").map((c) => c.start);
		const snap = (at: number) => {
			if (!grid) return Math.round(at * 10) / 10;
			const bar = snapToDownbeat(grid, at);
			return snapToAnchor(bar, keyStarts, barSecondsAt(grid, bar));
		};
		const sections = offered.sections.map((s) => ({ name: s.name, start: snap(s.at) }));
		await this.#persist(sections);
		if (!this.error) {
			this.answer = null;
			notify(`${sections.length} sections set from ${this.words.from}`, { timeout: 8000 });
		}
	};

	// "Place from chart": the chart's own sections where the alignment puts them; saved at once
	// when the song has none, else offered (as "Detect" does).
	placeFromChart = async () => {
		this.busy = true;
		this.source = "chart";
		this.answer = null;
		this.error = null;
		try {
			const placed = placedSections(await this.#opts.alignChart());
			if (typeof placed === "string") {
				notify(placed, { kind: "info" });
				return;
			}
			this.answer = placed;
			if (this.#opts.song().sections.length === 0) await this.useAnswer();
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
		} finally {
			this.busy = false;
		}
	};

	/** "Save sections": every row's start checked, then saved; the first bad row's message otherwise. */
	save = async () => {
		const parsed: SongSection[] = [];
		const { changes } = this.#opts;
		for (const row of this.rows) {
			const start = changes.rowSeconds(row);
			if (start === null) {
				this.error = changes.positionMessage(row.time);
				return;
			}
			parsed.push({ name: row.name, start });
		}
		await this.#persist(parsed);
	};
}
