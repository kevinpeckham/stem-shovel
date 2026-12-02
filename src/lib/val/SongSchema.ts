import * as v from "valibot";
import { HEX_COLOR, STEM_TINT_IDS } from "../constants/stemTints";
import { FADER_MAX } from "../constants/fader";
import { ArrangementRefSchema } from "./ArrangementSchema";
import { NameSchema } from "./NameSchema";
import { NanoIdSchema } from "./NanoIdSchema";
import { SecondsFieldSchema } from "./SecondsFieldSchema";
import { SlugSchema } from "./SlugSchema";
import { SongDocSaveKindSchema } from "./SongDocKindSchema";

/** "major.minor.patch", each a plain number. */
export const SongVersionSchema = v.pipe(
	v.string(),
	v.trim(),
	v.regex(/^\d+\.\d+\.\d+$/, "Versions look like 1.2.3."),
);

/** Argument of the setSongVersion command. */
export const SongVersionSetSchema = v.object({ id: NanoIdSchema, version: SongVersionSchema });

/** Form boundary for the song settings form (title, URL, description). */
export const SongSettingsSchema = v.object({
	id: NanoIdSchema,
	title: NameSchema,
	slug: SlugSchema,
	description: v.optional(
		v.pipe(v.string(), v.trim(), v.maxLength(2000, "Keep the description under 2000 characters.")),
		"",
	),
	/** Start of bar 1 and the song's end, typed in any position format; the page converts to seconds. */
	startAt: SecondsFieldSchema,
	endAt: SecondsFieldSchema,
	/** Semantic version, user-managed: "1.2.3". */
	version: v.optional(SongVersionSchema, "0.0.1"),
	/** Frame rate for timecode, as a string from a select. */
	frameRate: v.optional(v.picklist(["23.976", "24", "25", "29.97", "30"]), "25"),
	/** "YYYY-MM-DD" from a date input, or empty. */
	writtenOn: v.optional(
		v.union(
			[v.literal(""), v.pipe(v.string(), v.isoDate("Enter the date as YYYY-MM-DD."))],
			"Enter the date as YYYY-MM-DD.",
		),
		"",
	),
});

export type SongSettings = v.InferOutput<typeof SongSettingsSchema>;

/** Form boundary for saving a song document (chart, lyrics or notes) or the caller's private note ("mynotes"). */
export const SongDocSaveSchema = v.object({
	songId: NanoIdSchema,
	kind: SongDocSaveKindSchema,
	markdown: v.pipe(v.string(), v.maxLength(200_000)),
	/** "true" on the second submit of an intentionally empty document (hidden inputs carry strings). */
	confirmEmpty: v.optional(v.picklist(["true", "false"]), "false"),
});

export type SongDocSave = v.InferOutput<typeof SongDocSaveSchema>;

/** Form boundary for creating a song in a project. */
export const SongCreateSchema = v.object({ projectId: NanoIdSchema, title: NameSchema });

/** Form boundary for deleting a song, a stem or a demo by id. */
export const IdSchema = v.object({ id: NanoIdSchema });

/** The default mix a member saves: a fader per stem, 0..FADER_MAX like the player's, of one arrangement (Main when `arrangementId` is null or absent). */
export const DefaultMixSchema = v.object({
	id: NanoIdSchema,
	gains: v.pipe(
		v.array(
			v.object({
				id: NanoIdSchema,
				gain: v.pipe(v.number(), v.minValue(0), v.maxValue(FADER_MAX)),
				/** -1 (left) to 1 (right); center when absent. */
				pan: v.optional(v.pipe(v.number(), v.minValue(-1), v.maxValue(1)), 0),
				/** Saved off (left out of the rendered mix); unchanged when absent. */
				muted: v.optional(v.boolean()),
			}),
		),
		v.minLength(1),
		v.maxLength(64),
	),
	arrangementId: ArrangementRefSchema,
});

/** Several stems at once (the "Replace Stems" batch removes the ones without a new file). */
export const StemIdsSchema = v.object({
	ids: v.pipe(v.array(NanoIdSchema), v.minLength(1), v.maxLength(64)),
});

/** Argument of the renameStem command. */
export const StemRenameSchema = v.object({ id: NanoIdSchema, label: NameSchema });

/** The stem's short details a row's menu edits in place, one field a save. */
export const STEM_DETAIL_FIELDS = ["instrument", "player"] as const;
export type StemDetailField = (typeof STEM_DETAIL_FIELDS)[number];
export const STEM_DETAIL_MAX = 80;
export const STEM_NOTES_MAX = 4000;

/** Argument of the setStemDetail command: an instrument or a player, empty to clear it. */
export const StemDetailSetSchema = v.object({
	id: NanoIdSchema,
	field: v.picklist(STEM_DETAIL_FIELDS),
	value: v.pipe(
		v.string(),
		v.trim(),
		v.maxLength(STEM_DETAIL_MAX, `At most ${STEM_DETAIL_MAX} characters.`),
	),
});

/** Argument of the setStemNotes command: the stem's notes, empty to clear them. */
export const StemNotesSetSchema = v.object({
	id: NanoIdSchema,
	notes: v.pipe(
		v.string(),
		v.trim(),
		v.maxLength(STEM_NOTES_MAX, `At most ${STEM_NOTES_MAX} characters.`),
	),
});

/**
 * A stem's tint (constants/stemTints.ts): a preset's id, any color as a
 * `#rrggbb` (kept in lower case, as Dawn's track colors are), or null for none.
 */
export const StemTintSetSchema = v.object({
	id: NanoIdSchema,
	tint: v.nullable(
		v.union([v.picklist(STEM_TINT_IDS), v.pipe(v.string(), v.regex(HEX_COLOR), v.toLowerCase())]),
	),
});
