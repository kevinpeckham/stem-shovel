import type { ComponentProps } from "svelte";
import type ContextMenu from "#lib/components/ContextMenu.svelte";

/**
 * How a chart's grid numbers its bars: as written (the bars counted down
 * the page, a repeat's once and a section played again by its heading
 * counted again, what a printed chart and a band use) or as played (repeats, endings
 * and jumps counted out, `@barmark/render`'s `barNumbers: "played"`), which
 * is what the player beside it counts, and the mode a browser starts in
 * (Kevin, 2026-12-07; written before).
 */
export type BarNumbersMode = "written" | "played";
const BAR_NUMBER_MODES: { id: BarNumbersMode; label: string; short: string; title: string }[] = [
	{
		id: "written",
		label: "As written",
		short: "Written",
		title:
			"Counted down the page, as on a printed chart: a repeat's bars once, a section played again counted again",
	},
	{
		id: "played",
		label: "As played",
		short: "Played",
		title:
			"Repeats, endings and jumps counted out, to match the player's bar count (~ after an open repeat: about)",
	},
];
type MenuItems = NonNullable<ComponentProps<typeof ContextMenu>["items"]>;

const BAR_NUMBERS_KEY = "stemshovel.song.bar-numbers";
/** The mode before a browser has chosen: the song page's server draws its chart this way too (`songView`'s `barNumbers`). */
const DEFAULT_BAR_NUMBERS: BarNumbersMode = "played";

/**
 * The Bar numbers menu's state on the song page's chart: written or played,
 * this browser's choice. `load()` reads it once mounted.
 */
export class BarNumbersChoice {
	mode = $state<BarNumbersMode>(DEFAULT_BAR_NUMBERS);

	/** The renderer's `barNumbers` for the chosen mode, null for the renderer's own default (written). */
	get option(): "played" | null {
		return this.mode === "played" ? "played" : null;
	}
	/** The menu's trigger: the current mode, short. */
	get short() {
		return BAR_NUMBER_MODES.find((m) => m.id === this.mode)?.short ?? "Played";
	}
	/** The menu: the two modes, the current one checked. */
	get items(): MenuItems {
		return BAR_NUMBER_MODES.map((m) => ({
			id: m.id,
			label: m.label,
			title: m.title,
			iconClass: m.id === this.mode ? "i-ph-check" : "i-ph-check invisible",
			action: () => this.set(m.id),
		}));
	}

	/** The chart redraws in place, so nothing closes. */
	set(mode: BarNumbersMode) {
		this.mode = mode;
		try {
			localStorage.setItem(BAR_NUMBERS_KEY, mode);
		} catch {
			// Private mode: the choice lasts for this page only.
		}
	}

	/** Read this browser's choice (from onMount). */
	load() {
		try {
			const stored = BAR_NUMBER_MODES.find((m) => m.id === localStorage.getItem(BAR_NUMBERS_KEY));
			if (stored) this.mode = stored.id;
		} catch {
			// Private mode: the default, played numbers.
		}
	}
}
