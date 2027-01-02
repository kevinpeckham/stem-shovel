import {
	IdeaInstrumentsDataSchema,
	type IdeaInstruments,
	type IdeaKind,
} from "#lib/val/IdeaSchema.js";
import type { ReportKind, ReportVote } from "#lib/val/BugReportSchema.js";
import { chartHash, type ConfidenceRecord, type TimingMap } from "@barmark/sync";
import { SCREENSHOT_BOT_EMAIL } from "#lib/constants/screenshotBot.js";
import { activityGroup } from "#lib/utils/activityGroup.js";
import { latestDate } from "#lib/utils/latestDate.js";
import { savedWork } from "#lib/server/savedWork.js";
import { byStatus } from "#lib/utils/byStatus.js";
import { actingActors } from "#lib/utils/actingActors.js";
import type { Membership } from "#lib/utils/actingMemberships.js";
import { reorderById } from "#lib/utils/reorderById.js";
import { sortOrderMoves } from "#lib/utils/sortOrderMoves.js";
import { sessionDisplayName } from "#lib/utils/sessionName.js";
import { accountShareLinkOf, type AccountShareLink } from "#lib/utils/accountShareLinkOf.js";
import { songChangesToStudio } from "#lib/utils/studioChanges.js";
import type { CreditRole } from "#lib/val/CreditRoleSchema.js";
import type { ChartColumns } from "#lib/val/ChartColumnsSchema.js";
import { flagProfanity } from "#lib/utils/profanity.js";
import { TRIAGE_REPORTS_SQL } from "#lib/constants/triageReportsSql.js";
import { triageScanOf } from "#lib/utils/triageScanOf.js";
import type { ArtistKind } from "#lib/val/ArtistKindSchema.js";
import type { ImageKind } from "#lib/val/ImageSchema.js";
import type { ProjectType } from "#lib/val/ProjectTypeSchema.js";
import { FOUNDER_SEATS } from "#lib/constants/plans.js";
import type { SongStage } from "#lib/val/SongStageSchema.js";
import { MAX_MIXES_PER_SONG } from "#lib/constants/mixFormats.js";
import { STUDIO_FADER_MAX, MAX_STUDIO_TRACKS } from "#lib/constants/studio.js";
import { WAV_CONTENT_TYPES } from "#lib/constants/wavContentTypes.js";
import type { StemManifest } from "#lib/audio/types.js";
import { DrumProjectSchema, type DrumProject } from "#lib/val/DrumPatternSchema.js";
import type { ProgressionData } from "#lib/val/ProgressionSchema.js";
import type { ChordStyleData } from "#lib/val/ChordStyleSchema.js";
import {
	NamedPianoPresetSchema,
	PIANO_PRESET_SLOTS,
	type NamedPianoPreset,
	type PianoPresetData,
	type PresetInstrument,
} from "#lib/val/PianoPresetSchema.js";
import {
	AMP_PRESET_SLOTS,
	NamedAmpPresetSchema,
	type AmpPresetData,
	type NamedAmpPreset,
} from "#lib/val/AmpPresetSchema.js";
import type { AmpInstrument } from "#lib/val/AmpSchema.js";
import {
	chatAttachmentPathname,
	copyBlob,
	deleteBlobs,
	demoPathname,
	eventFilePathname,
	sessionPathname,
	songMixPathname,
	filePathname,
	projectFilePathname,
	notationPathname,
	drumSamplePathname,
	midiPathname,
	presentUrl,
	recordingAccess,
	recordingPathname,
	recordingStemPathname,
	stemPathname,
	studioSourcePathname,
} from "#lib/server/blob.js";
import {
	deleteAccountRows,
	deleteArtistRows,
	deleteBugReportRows,
	deleteIdeaRows,
	deleteCommentRows,
	deleteEventRows,
	deleteSessionReviewRows,
	deleteSetListRows,
	deleteSongRows,
	deleteUserDocRows,
	deleteUserRows,
} from "#lib/server/cascade.js";
import { accessOfSongId } from "#lib/server/relocate.js";
import { db, schema } from "#lib/server/db/index.js";
import { songGrid as songBarGrid } from "#lib/utils/barGridOfTiming.js";
import { hashMarkdown, renderMarkdown } from "#lib/server/markdown.js";
import { labelFromFilename } from "#lib/utils/labelFromFilename.js";
import {
	FILE_CONTENT_TYPE_OF,
	MAX_FILES_PER_PROJECT,
	MAX_FILES_PER_SONG,
	fileKindOf,
	type FileKind,
} from "#lib/constants/fileFormats.js";
import { CHAT_ATTACHMENT_STALE_MS } from "#lib/constants/chatAttachments.js";
import { userChatAttachments } from "#lib/server/userChatAttachments.js";
import { demoContentType } from "#lib/utils/demoContentType.js";
import { arrangementHash } from "#lib/utils/arrangementHash.js";
import { staleAutosaves } from "#lib/utils/staleAutosaves.js";
import { MAX_STUDIO_SOURCES, STUDIO_AUTOSAVES_KEPT } from "#lib/constants/studio.js";
import type {
	StudioArrangement,
	StudioRevisionView,
	StudioSongView,
	StudioCommentView,
	StudioSourceReserve,
	StudioSourceView,
} from "#lib/val/StudioSchema.js";
import {
	MAX_NOTATION_PER_SONG,
	NOTATION_CONTENT_TYPE_OF,
	type NotationFormat,
} from "#lib/constants/notationFormats.js";
import { DEMO_NOTES_MAX, MAX_DEMOS_PER_SONG } from "#lib/constants/demoFormats.js";
import { MAX_SESSIONS_PER_ACCOUNT, type SessionKind } from "#lib/constants/sessionRecordings.js";
import { MAX_SET_LIST_ITEMS, MAX_SET_LISTS_PER_ACCOUNT } from "#lib/val/SetListSchema.js";
import {
	MAX_EVENT_SETS,
	MAX_EVENTS_PER_ACCOUNT,
	type EventFields,
	type EventKind,
	type EventStatus,
} from "#lib/val/EventSchema.js";
import type { SessionDevice } from "#lib/val/SessionRecordingSchema.js";
import { PlaybackEqSchema, type PlaybackEqSettings } from "#lib/val/PlaybackEqSchema.js";
import { normalizePlaybackEq } from "#lib/utils/normalizePlaybackEq.js";
import { dayFitsSession, shiftDay } from "#lib/utils/isoDay.js";
import { MAX_STEMS_PER_SONG } from "#lib/constants/stemFormats.js";
import {
	ARRANGEMENT_NAME_MAX,
	ARRANGEMENT_NOTE_MAX,
	MAX_ARRANGEMENTS,
} from "#lib/constants/arrangements.js";
import type { ArrangementSource } from "#lib/val/ArrangementSchema.js";
import { slugify } from "#lib/utils/slugify.js";
import {
	isOverridableKit,
	MAX_DRUM_KITS_PER_ACCOUNT,
	OVERRIDABLE_KITS,
	type DrumKitManifest,
} from "#lib/constants/drumKits.js";
import { DRUM_KITS } from "#lib/constants/drumMachine.js";
import type { DrumVoiceId } from "#lib/constants/drumMachine.js";
import type { PermalinkKind } from "#lib/utils/permalink.js";
import {
	aliasedAccountSlugs,
	aliasTarget,
	claimSlug,
	recordSlugChange,
} from "#lib/server/slugAlias.js";
import { SlugSchema } from "#lib/val/SlugSchema.js";
import type { PlaybackStatus } from "#lib/val/PlaybackStatusSchema.js";
import { NOTES_STALE_MS } from "#lib/constants/notesStale.js";
import { CHORDS_STALE_MS } from "#lib/constants/chordsStale.js";
import { chordReadState } from "#lib/utils/chordReadState.js";
import type { BeatThisBeats } from "#lib/utils/beatThisBeats.js";
import type { ChordminiRuns } from "#lib/utils/chordminiRuns.js";
import type { ChordsKey, KeySetByApp } from "#lib/utils/songKeyReads.js";
import {
	MY_NOTES_KIND,
	type SongDocKind,
	type SongDocSaveKind,
} from "#lib/val/SongDocKindSchema.js";
import type { ChartSource } from "#lib/val/ChartSourceSchema.js";
import type { SongChange } from "#lib/val/SongChangeSchema.js";
import type { StemDetailField } from "#lib/val/SongSchema.js";
import {
	ACTIVITY_DOC_EDIT_GAP_MS,
	ACTIVITY_DOC_EDIT_OVERSCAN,
} from "#lib/constants/dashboardLinks.js";
import { collapseDocEdits } from "#lib/utils/collapseDocEdits.js";
import { effectiveSongSettings, type SongTimeSettings } from "#lib/utils/effectiveSongSettings.js";
import type { SongSection } from "#lib/val/SongSectionSchema.js";
import type { MemberRole } from "#lib/val/MemberRoleSchema.js";
import type { ProjectRole } from "#lib/val/ProjectRoleSchema.js";
import { INVITATION_TTL_MS, type InviteRole } from "#lib/val/InvitationSchema.js";
import { INVITE_CODE_ALPHABET, INVITE_CODE_LENGTH } from "#lib/val/InviteCodeSchema.js";
import type { BugStatus } from "#lib/val/BugReportSchema.js";
import type { TriageCloseStatus } from "#lib/val/TriageCloseSchema.js";
import { TRIAGE_AUDIT_PREFIX } from "#lib/constants/triageAudit.js";
import type { AccountStatus } from "#lib/val/AccountStatusSchema.js";
import {
	canViewProject,
	isAccountAdmin,
	type ShareGrant,
	type Viewer,
} from "#lib/server/viewAccess.js";
import type { Note } from "#lib/audio/chords.js";
import type { DashboardPinKind } from "#lib/val/DashboardPinSchema.js";
import type {
	ActivityEvent,
	ActivityKind,
	ActivitySongFacts,
	Nudge,
	PendingState,
	PendingWork,
} from "#lib/constants/dashboardActivity.js";
import {
	type SQL,
	like,
	and,
	asc,
	count,
	desc,
	eq,
	exists,
	gt,
	inArray,
	isNotNull,
	isNull,
	or,
	lt,
	ne,
	not,
	notExists,
	sql,
} from "drizzle-orm";
import type { SupportStatus } from "#lib/val/SupportRequestSchema.js";
import type { ReportPriority } from "#lib/val/BugReportSchema.js";
import { RELEASES_DOC_SLUG } from "#lib/constants/releasesDoc.js";
import type { UserDocKind } from "#lib/val/UserDocKindSchema.js";
import type { SignUpMode } from "#lib/val/SignUpModeSchema.js";
import type { StemStreaming } from "#lib/val/StemStreamingSchema.js";
import { accountLimits, storageFits } from "#lib/utils/accountLimits.js";
import type { BlobAccess } from "#lib/utils/blobAccess.js";
import { MAX_EVENT_PHOTOS, type EventFileKind } from "#lib/constants/eventFiles.js";
import { MAX_EVENT_PAYOUTS } from "#lib/constants/eventPayouts.js";
import type { EventPayoutFields } from "#lib/val/EventPayoutSchema.js";
import { MAX_ACCOUNT_VENUES, VENUE_SEARCH_LIMIT } from "#lib/constants/venues.js";
import type { VenueFields } from "#lib/val/VenueSchema.js";
import { MAX_PRACTICE_LOCATIONS_PER_ACCOUNT } from "#lib/constants/practiceLocations.js";
import type { PracticeLocationFields } from "#lib/val/PracticeLocationSchema.js";
import { MAX_CONTACTS_PER_ACCOUNT } from "#lib/constants/contacts.js";
import type { ContactFields } from "#lib/val/ContactSchema.js";
import type { MemberProfileFields } from "#lib/val/MemberProfileSchema.js";
import type { StemStatus } from "#lib/val/StemStatusSchema.js";
import { customAlphabet, nanoid } from "nanoid";
import * as v from "valibot";
import type { ChatReactionEmoji, ChatScopeKind } from "#lib/val/ChatSchema.js";
import { chatReactionSummary, type ChatReactionSummary } from "#lib/utils/chatReactionSummary.js";

/**
 * Every function takes the caller's accountId first and scopes by it, so a
 * row from another tenant is simply "not found". Callers get it from the
 * URL's [account] (checked against locals.memberships) or from the entity's
 * own account via src/lib/server/access.ts.
 */

const {
	account,
	accountMember,
	session,
	project,
	projectMember,
	song,
	stem,
	songDocVersion,
	songUserNote,
	demo,
	sessionRecording,
	recordingSession,
	sessionComment,
	sessionChatMessage,
	sessionChatRead,
	invitation,
	inviteCode,
	chatAttachment,
	chatMessage,
	chatReaction,
	chatRead,
	comment,
	commentVersion,
	songMix,
	bugReport,
	bugReportVote,
	artist,
	artistMember,
	songCredit,
	supportRequest,
	userDoc,
	userDocVersion,
	shareLink,
	aiRequest,
	auditLog,
	recording,
	recordingStem,
	drumKit,
	drumSample,
	idea,
	beat,
	pianoPreset,
	ampPreset,
	progression,
	chordStyle,
	songFile,
	songNotation,
	studioSource,
	studioRevision,
	studioComment,
	user,
	dashboardPin,
	setList,
	setListItem,
	event,
	eventFile,
	eventPayout,
	eventSet,
	venue,
	accountVenue,
	practiceLocation,
	contact,
	songArrangement,
} = schema;

/**
 * The condition for "the song's stems": its main arrangement, the rows with no
 * `arrangementId` (docs/arrangements.md). Every read of a song's stems that a
 * user sees or a job derives from takes it; housekeeping over every row (storage,
 * moving blobs, deletes) is marked `// every arrangement:` instead, and a read by
 * stem id needs neither.
 */
export const mainStems = isNull(stem.arrangementId);

/** One arrangement's stems: Main's (`mainStems`) when null, else the alternate's rows. */
export function stemsOf(arrangementId: string | null): SQL {
	return arrangementId === null ? mainStems : eq(stem.arrangementId, arrangementId);
}

/**
 * The stem files the rows matching `where` name, each once with its size,
 * however many rows share it (an arrangement's copy shares its file,
 * docs/arrangements.md): storage counts a file once.
 */
function distinctStemFiles(where: SQL | undefined) {
	// every arrangement: a file is counted once across every arrangement's rows.
	return db
		.select({
			accountId: stem.accountId,
			pathname: stem.pathname,
			bytes: sql<number | null>`max(${stem.sizeBytes})`,
		})
		.from(stem)
		.where(where)
		.groupBy(stem.accountId, stem.pathname);
}

/** Bytes of a list of files from `distinctStemFiles`. */
const bytesOfFiles = (files: { bytes: number | null }[]) =>
	files.reduce((n, f) => n + Number(f.bytes ?? 0), 0);

/**
 * The urls among `urls` that no stem row names any more, as its file, its
 * rendition, that rendition's detail peaks or its MIDI file: an arrangement's copy shares its files
 * (docs/arrangements.md), so a blob goes only with the last row naming it.
 * Ask after the row change.
 */
export async function unsharedStemBlobs(urls: (string | null | undefined)[]): Promise<string[]> {
	const wanted = [...new Set(urls.filter((u): u is string => !!u))];
	if (wanted.length === 0) return [];
	// every arrangement: any row of any arrangement may still name the file.
	const named = await db
		.select({
			url: stem.url,
			playbackUrl: stem.playbackUrl,
			waveUrl: stem.waveUrl,
			midiUrl: stem.midiUrl,
		})
		.from(stem)
		.where(
			or(
				inArray(stem.url, wanted),
				inArray(stem.playbackUrl, wanted),
				inArray(stem.waveUrl, wanted),
				inArray(stem.midiUrl, wanted),
			),
		);
	const still = new Set(named.flatMap((r) => [r.url, r.playbackUrl, r.waveUrl, r.midiUrl]));
	return wanted.filter((u) => !still.has(u));
}

/** A stem row's files in Blob: the source, the rendition, the rendition's detail peaks and the MIDI file. Select these wherever a stem's files are deleted. */
const STEM_FILES = {
	url: stem.url,
	playbackUrl: stem.playbackUrl,
	waveUrl: stem.waveUrl,
	midiUrl: stem.midiUrl,
};
/** The urls of a row read with `STEM_FILES`, empty strings where it has none (`deleteBlobs` skips them). */
const stemFileUrls = (r: {
	url: string;
	playbackUrl: string | null;
	waveUrl: string | null;
	midiUrl: string | null;
}) => [r.url, r.playbackUrl ?? "", r.waveUrl ?? "", r.midiUrl ?? ""];

/** Deletes the files among `urls` that no stem row names any more (`unsharedStemBlobs`). */
async function deleteUnsharedStemBlobs(urls: (string | null | undefined)[]) {
	const gone = await unsharedStemBlobs(urls);
	if (gone.length > 0) await deleteBlobs(gone);
}

// ---- account (org) --------------------------------------------------------

export type UpdateAccountResult =
	| { ok: true; account: typeof account.$inferSelect }
	| { ok: false; error: string; field: "name" | "slug" };

/** Renames the account and/or changes its slug (unique across all accounts). */
export async function updateAccount(
	accountId: string,
	input: { name: string; slug: string },
): Promise<UpdateAccountResult> {
	const name = input.name.trim();
	if (!name) return { ok: false, field: "name", error: "Give the account a name." };
	const parsed = v.safeParse(SlugSchema, input.slug);
	if (!parsed.success) return { ok: false, field: "slug", error: parsed.issues[0].message };
	const slug = parsed.output;
	const clash = await db.query.account.findFirst({
		where: eq(account.slug, slug),
		columns: { id: true },
	});
	if (clash && clash.id !== accountId) {
		return { ok: false, field: "slug", error: `Another account already uses "${slug}".` };
	}
	// An address another account had stays reserved for it (links to it may still be followed).
	const reservedBy = await aliasTarget("account", "", slug);
	if (reservedBy && reservedBy !== accountId) {
		return {
			ok: false,
			field: "slug",
			error: `"${slug}" belonged to another account and is reserved.`,
		};
	}
	const before = await db.query.account.findFirst({
		where: eq(account.id, accountId),
		columns: { slug: true },
	});
	const [row] = await db
		.update(account)
		.set({ name, slug })
		.where(eq(account.id, accountId))
		.returning();
	if (!row) return { ok: false, field: "name", error: "Account not found." };
	// The old address redirects here from now on (src/lib/server/slugAlias.ts).
	if (before) await recordSlugChange("account", "", accountId, before.slug, slug);
	return { ok: true, account: row };
}

// ---- limits -----------------------------------------------------------------

/** The account's limits (plan, founder, admin override): src/lib/utils/accountLimits.ts. */
export async function accountLimitsOf(accountId: string) {
	const row = await db.query.account.findFirst({
		where: eq(account.id, accountId),
		columns: { plan: true, isFounder: true, storageLimitBytes: true },
	});
	return row ? accountLimits(row) : null;
}

/**
 * Bytes of user files the account holds: stems, demos and takes, counting
 * reservations still uploading (so two uploads cannot both slip under the
 * line) and not failed ones. Renditions and mixes are derived, not counted.
 */
export async function accountStorageBytes(accountId: string) {
	// every arrangement: storage counts each file once, however many arrangements share it.
	const stemFiles = await distinctStemFiles(
		and(eq(stem.accountId, accountId), ne(stem.status, "failed")),
	);
	const [demos] = await db
		.select({ bytes: sql<number | null>`sum(${demo.sizeBytes})` })
		.from(demo)
		.where(and(eq(demo.accountId, accountId), ne(demo.status, "failed")));
	const [songMixes] = await db
		.select({ bytes: sql<number | null>`sum(${songMix.sizeBytes})` })
		.from(songMix)
		.where(and(eq(songMix.accountId, accountId), ne(songMix.status, "failed")));
	const [takes] = await db
		.select({ bytes: sql<number | null>`sum(${recording.sizeBytes})` })
		.from(recording)
		.where(and(eq(recording.accountId, accountId), ne(recording.status, "failed")));
	// A take's sources (docs/demo-recording.md, "Takes with sources") are files of the account too.
	const [takeStems] = await db
		.select({ bytes: sql<number | null>`sum(${recordingStem.sizeBytes})` })
		.from(recordingStem)
		.where(and(eq(recordingStem.accountId, accountId), ne(recordingStem.status, "failed")));
	// A Studio song's sources (docs/multitrack-recorder.md) count like takes.
	const [studioSources] = await db
		.select({ bytes: sql<number | null>`sum(${studioSource.sizeBytes})` })
		.from(studioSource)
		.where(and(eq(studioSource.accountId, accountId), ne(studioSource.status, "failed")));
	// A custom kit's samples (docs/drum-machine.md, "Custom kits") are files of the account too.
	const [samples] = await db
		.select({ bytes: sql<number | null>`sum(${drumSample.sizeBytes})` })
		.from(drumSample)
		.where(and(eq(drumSample.accountId, accountId), ne(drumSample.status, "failed")));
	// Files attached to songs (docs/uploads-and-blob.md, "Attachments") count too; their thumbnails are derived.
	const [files] = await db
		.select({ bytes: sql<number | null>`sum(${songFile.sizeBytes})` })
		.from(songFile)
		.where(and(eq(songFile.accountId, accountId), ne(songFile.status, "failed")));
	// So do notation files (docs/uploads-and-blob.md, "Notation files").
	const [notation] = await db
		.select({ bytes: sql<number | null>`sum(${songNotation.sizeBytes})` })
		.from(songNotation)
		.where(and(eq(songNotation.accountId, accountId), ne(songNotation.status, "failed")));
	// So are a show's poster and photos (docs/band-plan.md, "Posters, pictures and video"); their thumbnails are derived.
	const [eventFiles] = await db
		.select({ bytes: sql<number | null>`sum(${eventFile.sizeBytes})` })
		.from(eventFile)
		.where(and(eq(eventFile.accountId, accountId), ne(eventFile.status, "failed")));
	// And the files on chat messages (docs/chat.md, "Attachments"), pending ones included.
	const [chatFiles] = await db
		.select({ bytes: sql<number | null>`sum(${chatAttachment.sizeBytes})` })
		.from(chatAttachment)
		.where(and(eq(chatAttachment.accountId, accountId), ne(chatAttachment.status, "failed")));
	// Session recordings (docs/uploads-and-blob.md, "Sessions") are the account's too.
	const [sessions] = await db
		.select({ bytes: sql<number | null>`sum(${sessionRecording.sizeBytes})` })
		.from(sessionRecording)
		.where(and(eq(sessionRecording.accountId, accountId), ne(sessionRecording.status, "failed")));
	return (
		bytesOfFiles(stemFiles) +
		(demos.bytes ?? 0) +
		(sessions.bytes ?? 0) +
		(songMixes.bytes ?? 0) +
		(takes.bytes ?? 0) +
		(takeStems.bytes ?? 0) +
		(studioSources.bytes ?? 0) +
		(samples.bytes ?? 0) +
		(files.bytes ?? 0) +
		(eventFiles.bytes ?? 0) +
		(chatFiles.bytes ?? 0) +
		(notation.bytes ?? 0)
	);
}

/** Before reserving an upload: does the file fit? The refusal carries what the page should say. */
export async function storageRoom(accountId: string, incomingBytes: number) {
	const limits = await accountLimitsOf(accountId);
	// No such account: nothing may be filed under it (the callers checked membership, so this is a backstop).
	if (!limits) return { ok: false as const, used: 0, limit: 0 };
	if (limits.storageBytes === null) return { ok: true as const };
	const used = await accountStorageBytes(accountId);
	if (storageFits(used, incomingBytes, limits.storageBytes)) return { ok: true as const };
	return { ok: false as const, used, limit: limits.storageBytes };
}

/** Seats: the account's members (owners, admins, members) against the plan's cap (null = unlimited); project viewers take none. */
export async function memberHeadroom(accountId: string) {
	const limits = await accountLimitsOf(accountId);
	const [row] = await db
		.select({ n: sql<number>`count(*)` })
		.from(accountMember)
		.where(eq(accountMember.accountId, accountId)); // viewers live on projects (0059), so every row is a seat
	const members = Number(row?.n ?? 0);
	const limit = limits?.members ?? null;
	return { members, limit, full: limit !== null && members >= limit };
}

/** A system admin raises (or clears) one account's storage limit; null = the plan's. */
export async function setAccountStorageLimit(accountId: string, bytes: number | null) {
	const [row] = await db
		.update(account)
		.set({ storageLimitBytes: bytes })
		.where(eq(account.id, accountId))
		.returning({ id: account.id });
	return !!row;
}

/** What the account holds: counts and Blob bytes, for the settings page. */
export async function accountUsage(accountId: string) {
	const [projects] = await db
		.select({ n: sql<number>`count(*)` })
		.from(project)
		.where(eq(project.accountId, accountId));
	const [songs] = await db
		.select({ n: sql<number>`count(*)` })
		.from(song)
		.where(eq(song.accountId, accountId));
	// every arrangement: storage usage counts each file once, however many arrangements share it.
	const stemFiles = await distinctStemFiles(
		and(eq(stem.accountId, accountId), eq(stem.status, "ready")),
	);
	const [recordings] = await db
		.select({
			n: sql<number>`count(*)`,
			bytes: sql<number | null>`sum(${recording.sizeBytes})`,
		})
		.from(recording)
		.where(and(eq(recording.accountId, accountId), eq(recording.status, "ready")));
	const [takeStems] = await db
		.select({ bytes: sql<number | null>`sum(${recordingStem.sizeBytes})` })
		.from(recordingStem)
		.where(and(eq(recordingStem.accountId, accountId), eq(recordingStem.status, "ready")));
	const [studioSources] = await db
		.select({ bytes: sql<number | null>`sum(${studioSource.sizeBytes})` })
		.from(studioSource)
		.where(and(eq(studioSource.accountId, accountId), eq(studioSource.status, "ready")));
	const [demos] = await db
		.select({ n: sql<number>`count(*)`, bytes: sql<number | null>`sum(${demo.sizeBytes})` })
		.from(demo)
		.where(and(eq(demo.accountId, accountId), eq(demo.status, "ready")));
	const [songMixes] = await db
		.select({ n: sql<number>`count(*)`, bytes: sql<number | null>`sum(${songMix.sizeBytes})` })
		.from(songMix)
		.where(and(eq(songMix.accountId, accountId), eq(songMix.status, "ready")));
	const row = await db.query.account.findFirst({
		where: eq(account.id, accountId),
		with: { members: { with: { user: { columns: { name: true, email: true } } } } },
	});
	const limits = row ? accountLimits(row) : { storageBytes: null, members: null };
	return {
		projects: projects.n,
		songs: songs.n,
		/** Stem files: a file an arrangement's copy shares counts once. */
		stems: stemFiles.length,
		recordings: recordings.n,
		demos: demos.n,
		mixes: songMixes.n,
		/** Stems, demos, mixes (docs/mixes.md), takes and Studio sources that are ready; renditions and the stems' bounce are not counted. */
		bytes:
			bytesOfFiles(stemFiles) +
			((recordings.bytes ?? 0) + (takeStems.bytes ?? 0) + (studioSources.bytes ?? 0)) +
			(demos.bytes ?? 0) +
			(songMixes.bytes ?? 0),
		/** null = unlimited (a founder account). */
		storageLimitBytes: limits.storageBytes,
		memberLimit: limits.members,
		isFounder: row?.isFounder ?? false,
		members: (row?.members ?? []).map((m) => ({
			userId: m.userId,
			role: m.role,
			name: m.user.name,
			email: m.user.email,
		})),
		createdAt: row?.createdAt ?? null,
	};
}

// ---- projects -------------------------------------------------------------

export function listProjects(accountId: string) {
	return db.query.project.findMany({
		where: and(eq(project.accountId, accountId), eq(project.status, "active")),
		orderBy: [asc(project.sortOrder), asc(project.name)],
	});
}

export async function createProject(accountId: string, userId: string, name: string) {
	const base = slugify(name) || "project";
	const taken = new Set(
		(
			await db.select({ slug: project.slug }).from(project).where(eq(project.accountId, accountId))
		).map((r) => r.slug),
	);
	const [row] = await db
		.insert(project)
		.values({ accountId, name: name.trim(), slug: uniqueSlug(base, taken), createdBy: userId })
		.returning();
	await claimSlug("project", accountId, row.slug); // a live slug outranks an old address
	return row;
}

export type UpdateProjectResult =
	| { ok: true; project: typeof project.$inferSelect }
	| { ok: false; error: string; field: "name" | "slug" };

/**
 * Renames a project and/or changes its slug (its URL). The slug must match
 * SLUG_PATTERN and be unique within the account; songs keep working because
 * they reference the project id, not the slug.
 */
export async function updateProject(
	accountId: string,
	projectId: string,
	input: { name: string; slug: string; type: ProjectType },
): Promise<UpdateProjectResult> {
	const name = input.name.trim();
	if (!name) return { ok: false, field: "name", error: "Give the project a name." };
	const parsed = v.safeParse(SlugSchema, input.slug);
	if (!parsed.success) return { ok: false, field: "slug", error: parsed.issues[0].message };
	const slug = parsed.output;
	const clash = await db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.slug, slug)),
		columns: { id: true },
	});
	if (clash && clash.id !== projectId) {
		return { ok: false, field: "slug", error: `Another project already uses /projects/${slug}.` };
	}
	const before = await db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.id, projectId)),
		columns: { slug: true },
	});
	const [row] = await db
		.update(project)
		.set({ name, slug, type: input.type })
		.where(and(eq(project.accountId, accountId), eq(project.id, projectId)))
		.returning();
	if (!row) return { ok: false, field: "name", error: "Project not found." };
	// The old address redirects here from now on (src/lib/server/slugAlias.ts).
	if (before) await recordSlugChange("project", accountId, projectId, before.slug, slug);
	return { ok: true, project: row };
}

/** Account + project slugs of a project by id, scoped to the account. */
export async function projectSlugs(accountId: string, projectId: string) {
	const row = await db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.id, projectId)),
		columns: { slug: true, name: true },
		with: { account: { columns: { slug: true } } },
	});
	return row ? { account: row.account.slug, project: row.slug, projectName: row.name } : null;
}

/** The project a viewer invitation is for (revoking it from the project's settings). */
export async function invitationProject(id: string) {
	const row = await db.query.invitation.findFirst({
		where: eq(invitation.id, id),
		columns: { projectId: true },
	});
	return row?.projectId ? { projectId: row.projectId } : null;
}

/** The project a song is in, scoped to the account (an attachment reserved by song takes its project from here). */
export async function projectOfSong(accountId: string, songId: string) {
	const row = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { projectId: true },
	});
	return row ? { projectId: row.projectId } : null;
}

/** Account + project + song slugs of a song by id, scoped to the account. */
export async function songSlugs(accountId: string, songId: string) {
	const row = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { slug: true },
		with: { project: { columns: { slug: true } }, account: { columns: { slug: true } } },
	});
	return row ? { account: row.account.slug, project: row.project.slug, song: row.slug } : null;
}

export function getProject(accountId: string, slug: string) {
	return db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.slug, slug)),
		with: {
			songs: {
				where: eq(song.status, "active"),
				orderBy: [asc(song.sortOrder), asc(song.title)],
				with: {
					stems: {
						where: mainStems,
						// Every field mixKeyOf reads (src/lib/server/mix.ts), so the backstop's key matches the render's.
						columns: {
							id: true,
							status: true,
							url: true,
							playbackStatus: true,
							playbackUrl: true,
							gain: true,
							pan: true,
							muted: true,
						},
					},
					demos: {
						columns: {
							id: true,
							status: true,
							label: true,
							url: true,
							playbackStatus: true,
							playbackUrl: true,
						},
						orderBy: [asc(demo.createdAt)],
					},
					// The newest ready mix (docs/mixes.md) is what the tile and the playlist play; the count goes on the tile.
					mixes: {
						columns: {
							id: true,
							version: true,
							label: true,
							status: true,
							url: true,
							playbackStatus: true,
							playbackUrl: true,
						},
						orderBy: [desc(songMix.version)],
					},
					// The project page's tiles count a song's charts: its scores and the files marked as notation.
					files: { columns: { id: true, status: true, isNotation: true, kind: true } },
					notation: { columns: { id: true, status: true } },
					credits: {
						columns: { role: true },
						with: { artist: { columns: { id: true, name: true } } },
					},
				},
			},
		},
	});
}

// ---- songs ----------------------------------------------------------------

export async function createSong(
	accountId: string,
	userId: string,
	projectId: string,
	title: string,
) {
	const base = slugify(title) || "song";
	const taken = new Set(
		(await db.select({ slug: song.slug }).from(song).where(eq(song.projectId, projectId))).map(
			(r) => r.slug,
		),
	);
	// A new song goes last: the project's order is the members' (reorderSongs), and it holds.
	const [last] = await db
		.select({ last: sql<number | null>`max(${song.sortOrder})` })
		.from(song)
		.where(eq(song.projectId, projectId));
	const [row] = await db
		.insert(song)
		.values({
			accountId,
			projectId,
			title: title.trim(),
			slug: uniqueSlug(base, taken),
			createdBy: userId,
			sortOrder: (last?.last ?? -1) + 1,
		})
		.returning();
	await claimSlug("song", projectId, row.slug); // a live slug outranks an old address
	// The account's default artist performs every new song until someone says otherwise.
	const acct = await db.query.account.findFirst({
		where: eq(account.id, accountId),
		columns: { defaultArtistId: true },
	});
	if (acct?.defaultArtistId) {
		const who = await db.query.artist.findFirst({
			where: and(eq(artist.id, acct.defaultArtistId), eq(artist.accountId, accountId)),
			columns: { id: true },
		});
		if (who) {
			await db
				.insert(songCredit)
				.values({ songId: row.id, artistId: who.id, role: "performer", sortOrder: 1 })
				.onConflictDoNothing();
		}
	}
	return row;
}

export type UpdateSongResult =
	| { ok: true; song: typeof song.$inferSelect }
	| { ok: false; error: string; field: "title" | "slug" | "description" };

/** Title, URL slug (unique within the project) and description. */
export async function updateSong(
	accountId: string,
	songId: string,
	input: {
		title: string;
		slug: string;
		description: string;
		writtenOn: string;
		startAt: string;
		endAt: string;
		frameRate: string;
		version: string;
	},
): Promise<UpdateSongResult> {
	const title = input.title.trim();
	if (!title) return { ok: false, field: "title", error: "Give the song a title." };
	const parsed = v.safeParse(SlugSchema, input.slug);
	if (!parsed.success) return { ok: false, field: "slug", error: parsed.issues[0].message };
	const slug = parsed.output;
	const existing = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true, projectId: true, slug: true },
	});
	if (!existing) return { ok: false, field: "title", error: "Song not found." };
	const clash = await db.query.song.findFirst({
		where: and(eq(song.projectId, existing.projectId), eq(song.slug, slug)),
		columns: { id: true },
	});
	if (clash && clash.id !== songId) {
		return {
			ok: false,
			field: "slug",
			error: `Another song in this project already uses "${slug}".`,
		};
	}
	const [row] = await db
		.update(song)
		.set({
			title,
			slug,
			description: input.description.trim(),
			writtenOn: input.writtenOn || null,
			startAt: input.startAt ? Number(input.startAt) : null,
			endAt: input.endAt ? Number(input.endAt) : null,
			frameRate: Number(input.frameRate),
			version: input.version,
		})
		.where(eq(song.id, songId))
		.returning();
	// The old address redirects here from now on (src/lib/server/slugAlias.ts).
	await recordSlugChange("song", existing.projectId, songId, existing.slug, slug);
	return { ok: true, song: row };
}

/**
 * The song page's song: its files, documents and credits, the stems of one
 * arrangement (Main when `arrangementId` is null), and the song's alternates.
 * An `arrangementId` that is not the song's serves Main; `arrangementId` on
 * the answer is the one served, so the page can redirect.
 */
export async function getSong(
	accountId: string,
	projectSlug: string,
	songSlug: string,
	arrangementId: string | null = null,
) {
	const proj = await db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.slug, projectSlug)),
		columns: { id: true, name: true, slug: true, isPrivate: true, isRestricted: true, noAi: true },
	});
	if (!proj) return null;
	const row = await db.query.song.findFirst({
		where: and(eq(song.projectId, proj.id), eq(song.slug, songSlug)),
		with: {
			stems: { where: stemsOf(arrangementId), orderBy: [asc(stem.sortOrder), asc(stem.createdAt)] },
			demos: { orderBy: [asc(demo.createdAt)] },
			mixes: {
				orderBy: [asc(songMix.version)],
				with: { uploader: { columns: { name: true } } },
			},
			files: { orderBy: [asc(songFile.createdAt)] },
			notation: { orderBy: [asc(songNotation.createdAt)] },
			credits: {
				orderBy: [asc(songCredit.sortOrder), asc(songCredit.createdAt)],
				with: { artist: { columns: { id: true, name: true } } },
			},
		},
	});
	if (!row) return null;
	const arrangements = await listArrangements(accountId, row.id);
	const served = arrangements.some((a) => a.id === arrangementId) ? arrangementId : null;
	const stems =
		served === arrangementId
			? row.stems
			: await db.query.stem.findMany({
					where: and(eq(stem.accountId, accountId), eq(stem.songId, row.id), mainStems),
					orderBy: [asc(stem.sortOrder), asc(stem.createdAt)],
				});
	const arrangement = served === null ? null : await arrangementOfSong(accountId, row.id, served);
	return {
		...row,
		...servedSettings(row, arrangement),
		stems,
		arrangements,
		arrangementId: served,
		project: proj,
	};
}

/**
 * The tempo, key, time signature, start and end the song page serves for
 * the arrangement shown (docs/arrangements.md, "Settings of its own"): the
 * song's for Main and for an alternate that inherits them, the alternate's
 * own otherwise. An alternate with its own settings counts bars on them,
 * not on the chart's timing map (made for Main's recording). `songSpan` is
 * the song's own start and end, which the song's settings form carries
 * unchanged from an alternate.
 */
function servedSettings(
	row: SongTimeSettings & { useChartTiming: boolean },
	arrangement: Parameters<typeof effectiveSongSettings>[1],
) {
	const { own, ...settings } = effectiveSongSettings(row, arrangement);
	return {
		...settings,
		/** True only for an alternate with settings of its own. */
		settingsOwn: own,
		useChartTiming: own ? false : row.useChartTiming,
		songSpan: { startAt: row.startAt, endAt: row.endAt },
	};
}

// ---- artists and credits (src/lib/remote/songs.remote.ts) ----------------

/** The account's artist directory, by name. */
export function listArtists(accountId: string) {
	return db.query.artist.findMany({
		where: eq(artist.accountId, accountId),
		orderBy: [asc(artist.sortName), asc(artist.name)],
		columns: { id: true, name: true, website: true, kind: true },
	});
}

/**
 * Sets or clears the picture of an account, an artist or a project (scoped to
 * the account); returns the previous URL (to delete its file), null when
 * there was none, or undefined when the row is not the account's.
 */
export async function setImage(
	kind: ImageKind,
	accountId: string,
	id: string,
	imageUrl: string | null,
): Promise<string | null | undefined> {
	if (kind === "account") {
		if (id !== accountId) return undefined;
		const before = await db.query.account.findFirst({
			where: eq(account.id, accountId),
			columns: { imageUrl: true },
		});
		if (!before) return undefined;
		await db.update(account).set({ imageUrl }).where(eq(account.id, accountId));
		return before.imageUrl;
	}
	if (kind === "artist") {
		const before = await db.query.artist.findFirst({
			where: and(eq(artist.accountId, accountId), eq(artist.id, id)),
			columns: { imageUrl: true },
		});
		if (!before) return undefined;
		await db
			.update(artist)
			.set({ imageUrl })
			.where(and(eq(artist.accountId, accountId), eq(artist.id, id)));
		return before.imageUrl;
	}
	const before = await db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.id, id)),
		columns: { imageUrl: true },
	});
	if (!before) return undefined;
	await db
		.update(project)
		.set({ imageUrl })
		.where(and(eq(project.accountId, accountId), eq(project.id, id)));
	return before.imageUrl;
}

/** Whether a project is private (its picture then lives in the private store); null when not the account's. */
export async function projectIsPrivate(accountId: string, projectId: string) {
	const row = await db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.id, projectId)),
		columns: { isPrivate: true },
	});
	return row ? row.isPrivate : null;
}

/** The directory page: every artist with how many songs credit it and how many people it lists. */
export async function listArtistsWithCounts(accountId: string) {
	const rows = await db.query.artist.findMany({
		where: eq(artist.accountId, accountId),
		orderBy: [asc(artist.sortName), asc(artist.name)],
		with: {
			credits: { columns: { songId: true } },
			members: { columns: { id: true } },
		},
	});
	return rows.map(({ credits, members, ...a }) => ({
		...a,
		songCount: new Set(credits.map((c) => c.songId)).size,
		memberCount: members.length,
	}));
}

/** One artist with its people and the songs that credit it (each with its project, for links). */
export function getArtist(accountId: string, artistId: string) {
	return db.query.artist.findFirst({
		where: and(eq(artist.accountId, accountId), eq(artist.id, artistId)),
		with: {
			members: { orderBy: [asc(artistMember.sortOrder), asc(artistMember.createdAt)] },
			credits: {
				with: {
					song: {
						columns: { id: true, title: true, slug: true, status: true },
						with: { project: { columns: { name: true, slug: true } } },
					},
				},
			},
		},
	});
}

/** The artist's own details; false when another artist of the account has the name. */
export async function updateArtist(
	accountId: string,
	artistId: string,
	input: {
		name: string;
		kind: ArtistKind;
		email: string;
		sortName: string;
		website: string;
		note: string;
	},
) {
	const clash = await db.query.artist.findFirst({
		where: and(eq(artist.accountId, accountId), sql`lower(${artist.name}) = lower(${input.name})`),
		columns: { id: true },
	});
	if (clash && clash.id !== artistId) return false;
	const [row] = await db
		.update(artist)
		.set({ ...input, email: input.email.toLowerCase() })
		.where(and(eq(artist.accountId, accountId), eq(artist.id, artistId)))
		.returning({ id: artist.id });
	return !!row;
}

/** Removes the artist, its people and every credit naming it (explicitly: the database does not enforce the cascades); the default artist is cleared if it was this one. */
export async function deleteArtist(accountId: string, artistId: string) {
	const owner = await db.query.artist.findFirst({
		where: and(eq(artist.accountId, accountId), eq(artist.id, artistId)),
		columns: { id: true, imageUrl: true },
	});
	if (!owner) return false;
	await deleteArtistRows([artistId]);
	if (owner.imageUrl) await deleteBlobs([owner.imageUrl]);
	await db
		.update(account)
		.set({ defaultArtistId: null })
		.where(and(eq(account.id, accountId), eq(account.defaultArtistId, artistId)));
	return true;
}

export async function addArtistMember(
	accountId: string,
	artistId: string,
	input: { name: string; role: string; email: string },
) {
	const owner = await db.query.artist.findFirst({
		where: and(eq(artist.accountId, accountId), eq(artist.id, artistId)),
		columns: { id: true },
	});
	if (!owner) return null;
	const [{ last }] = await db
		.select({ last: sql<number | null>`max(${artistMember.sortOrder})` })
		.from(artistMember)
		.where(eq(artistMember.artistId, artistId));
	const [row] = await db
		.insert(artistMember)
		.values({ artistId, ...input, email: input.email.toLowerCase(), sortOrder: (last ?? 0) + 1 })
		.returning();
	return row;
}

export async function removeArtistMember(accountId: string, memberId: string) {
	const row = await db.query.artistMember.findFirst({
		where: eq(artistMember.id, memberId),
		with: { artist: { columns: { accountId: true } } },
	});
	if (!row || row.artist.accountId !== accountId) return false;
	await db.delete(artistMember).where(eq(artistMember.id, memberId));
	return true;
}

/** An artist with its account, for a solo artist's invitation. */
export function artistById(artistId: string) {
	return db.query.artist.findFirst({
		where: eq(artist.id, artistId),
		columns: { id: true, accountId: true, name: true, kind: true, email: true },
	});
}

/** An artist's member with the artist's account, for an invitation. */
export function artistMemberById(memberId: string) {
	return db.query.artistMember.findFirst({
		where: eq(artistMember.id, memberId),
		with: { artist: { columns: { accountId: true, name: true } } },
	});
}

/** The emails of the account's members, lowercased: the artist page marks people who are already in. */
export async function memberEmails(accountId: string) {
	const rows = await db.query.accountMember.findMany({
		where: eq(accountMember.accountId, accountId),
		with: { user: { columns: { email: true } } },
	});
	return new Set(rows.map((r) => r.user.email.toLowerCase()));
}

/** The artist new songs are credited to, or null. */
export async function accountDefaultArtist(accountId: string) {
	const row = await db.query.account.findFirst({
		where: eq(account.id, accountId),
		columns: { defaultArtistId: true },
	});
	return row?.defaultArtistId ?? null;
}

/** Sets or clears the account's default artist; false when the artist is not the account's. */
export async function setAccountDefaultArtist(accountId: string, artistId: string | null) {
	if (artistId) {
		const who = await db.query.artist.findFirst({
			where: and(eq(artist.id, artistId), eq(artist.accountId, accountId)),
			columns: { id: true },
		});
		if (!who) return false;
	}
	await db.update(account).set({ defaultArtistId: artistId }).where(eq(account.id, accountId));
	return true;
}

/** The account's artist by name (case-insensitive), or a new one. */
async function findOrCreateArtist(accountId: string, name: string) {
	const existing = await db.query.artist.findFirst({
		where: and(eq(artist.accountId, accountId), sql`lower(${artist.name}) = lower(${name})`),
		columns: { id: true, name: true },
	});
	if (existing) return existing;
	const [row] = await db
		.insert(artist)
		.values({ accountId, name })
		.returning({ id: artist.id, name: artist.name });
	return row;
}

/** Credits an artist (found or created by name) on the song in a role; a repeat is a no-op. Null when the song is not the account's. */
export async function addSongCredit(
	accountId: string,
	songId: string,
	role: CreditRole,
	name: string,
) {
	const owner = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true },
	});
	if (!owner) return null;
	const who = await findOrCreateArtist(accountId, name);
	const [{ last }] = await db
		.select({ last: sql<number | null>`max(${songCredit.sortOrder})` })
		.from(songCredit)
		.where(and(eq(songCredit.songId, songId), eq(songCredit.role, role)));
	await db
		.insert(songCredit)
		.values({ songId, artistId: who.id, role, sortOrder: (last ?? 0) + 1 })
		.onConflictDoNothing();
	return who;
}

/** Removes one credit; the artist stays in the directory. */
export async function removeSongCredit(accountId: string, creditId: string) {
	const row = await db.query.songCredit.findFirst({
		where: eq(songCredit.id, creditId),
		with: { song: { columns: { accountId: true } } },
	});
	if (!row || row.song.accountId !== accountId) return false;
	await db.delete(songCredit).where(eq(songCredit.id, creditId));
	return true;
}

/** The address of a ready rendition's detail peaks as the browser may fetch it; none for a stem that plays its source. */
async function presentedWaveUrl(st: {
	playbackStatus: PlaybackStatus | null;
	waveUrl: string | null;
}) {
	if (st.playbackStatus !== "ready") return undefined;
	return (await presentUrl(st.waveUrl)) ?? undefined;
}

/** The shape the StemPlayer wants: ready stems only. */
export async function manifestFor(s: {
	title: string;
	stems: (typeof stem.$inferSelect)[];
}): Promise<StemManifest> {
	const ready = s.stems.filter((st) => st.status === "ready" && st.url);
	return {
		title: s.title,
		stems: await Promise.all(
			ready.map(async (st) => ({
				id: st.id,
				label: st.label,
				// The player streams the rendition once it exists; the source until then.
				// A private song's file gets a presigned URL the browser may fetch.
				url:
					(await presentUrl(
						st.playbackStatus === "ready" && st.playbackUrl ? st.playbackUrl : st.url,
					)) ?? "",
				duration: st.durationSeconds ?? undefined,
				channels: st.channels ?? undefined,
				sampleRate: st.sampleRate ?? undefined,
				peaks: st.peaks ?? undefined,
				// The rendition's detail peaks, for a zoomed row of a streamed stem (docs/stem-engine.md "Zoom").
				waveUrl: await presentedWaveUrl(st),
				gain: st.gain,
				pan: st.pan,
				tint: st.tint ?? undefined,
				muted: st.muted,
			})),
		),
	};
}

/**
 * A song as a page may send it: every file URL replaced by one the browser
 * can fetch (its own for the public store, presigned for the private one).
 */
export async function presentSongFiles<
	S extends {
		mixUrl: string | null;
		stems: { url: string; playbackUrl: string | null; midiUrl: string | null }[];
		demos: { url: string; playbackUrl: string | null }[];
		mixes: { url: string; playbackUrl: string | null }[];
		files: { url: string; thumbnailUrl: string | null }[];
		notation: { url: string; thumbnailUrl: string | null }[];
	},
>(s: S): Promise<S> {
	return {
		...s,
		notation: await Promise.all(
			s.notation.map(async (n) => ({
				...n,
				url: (await presentUrl(n.url)) ?? n.url,
				thumbnailUrl: await presentUrl(n.thumbnailUrl),
			})),
		),
		files: await Promise.all(
			s.files.map(async (f) => ({
				...f,
				url: (await presentUrl(f.url)) ?? f.url,
				thumbnailUrl: await presentUrl(f.thumbnailUrl),
			})),
		),
		mixUrl: await presentUrl(s.mixUrl),
		stems: await Promise.all(
			s.stems.map(async (st) => ({
				...st,
				url: (await presentUrl(st.url)) ?? st.url,
				playbackUrl: await presentUrl(st.playbackUrl),
				midiUrl: await presentUrl(st.midiUrl),
			})),
		),
		demos: await Promise.all(
			s.demos.map(async (d) => ({
				...d,
				url: (await presentUrl(d.url)) ?? d.url,
				playbackUrl: await presentUrl(d.playbackUrl),
			})),
		),
		mixes: await Promise.all(
			s.mixes.map(async (m) => ({
				...m,
				url: (await presentUrl(m.url)) ?? m.url,
				playbackUrl: await presentUrl(m.playbackUrl),
			})),
		),
	};
}

export async function deleteSong(accountId: string, songId: string) {
	// every arrangement: every row's files go with the song.
	const rows = await db
		.select(STEM_FILES)
		.from(stem)
		.where(and(eq(stem.accountId, accountId), eq(stem.songId, songId)));
	const s = await db.query.song.findFirst({
		where: eq(song.id, songId),
		columns: { mixUrl: true },
	});
	const demos = await db
		.select({ url: demo.url, playbackUrl: demo.playbackUrl })
		.from(demo)
		.where(and(eq(demo.accountId, accountId), eq(demo.songId, songId)));
	const mixes = await db
		.select({ url: songMix.url, playbackUrl: songMix.playbackUrl })
		.from(songMix)
		.where(and(eq(songMix.accountId, accountId), eq(songMix.songId, songId)));
	const files = await db
		.select({ url: songFile.url, thumbnailUrl: songFile.thumbnailUrl })
		.from(songFile)
		.where(and(eq(songFile.accountId, accountId), eq(songFile.songId, songId)));
	const notation = await db
		.select({
			url: songNotation.url,
			thumbnailUrl: songNotation.thumbnailUrl,
			pdfUrl: songNotation.pdfUrl,
		})
		.from(songNotation)
		.where(and(eq(songNotation.accountId, accountId), eq(songNotation.songId, songId)));
	const chatFiles = await chatAttachmentBlobs(
		and(eq(chatAttachment.accountId, accountId), eq(chatAttachment.songId, songId)),
	);
	await deleteBlobs([
		...chatFiles,
		...rows.flatMap(stemFileUrls),
		...demos.flatMap((d) => [d.url, d.playbackUrl ?? ""]),
		...mixes.flatMap((m) => [m.url, m.playbackUrl ?? ""]),
		...files.flatMap((f) => [f.url, f.thumbnailUrl ?? ""]),
		...notation.flatMap((n) => [n.url, n.thumbnailUrl ?? "", n.pdfUrl ?? ""]),
		s?.mixUrl ?? "",
	]);
	const owned = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true },
	});
	if (owned) await deleteSongRows([songId]);
}

// ---- stems ----------------------------------------------------------------

export interface NewStemFile {
	filename: string;
	contentType: string;
	sizeBytes: number;
}

/**
 * Step 1 of an upload: reserve a row in `uploading` state and hand back the
 * pathname the browser must upload to. The URL is unknown until the blob
 * exists, so it is "" for now. Returns null for an unknown song (or an
 * arrangement that is not the song's) and "full" when the arrangement
 * already has MAX_STEMS_PER_SONG stems (counting in-flight ones). The stem
 * joins `arrangementId`'s stems, Main's when null.
 */
export async function createStem(
	accountId: string,
	userId: string,
	songId: string,
	file: NewStemFile,
	arrangementId: string | null = null,
) {
	const owner = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true },
		with: { stems: { where: stemsOf(arrangementId), columns: { sortOrder: true, status: true } } },
	});
	if (!owner || !(await isArrangementOfSong(accountId, songId, arrangementId))) return null;
	// The ceiling counts what is on the song or on its way, not uploads that failed (Kevin: active stems only).
	if (owner.stems.filter((s) => s.status !== "failed").length >= MAX_STEMS_PER_SONG) return "full";
	const sortOrder = owner.stems.reduce((m, s) => Math.max(m, s.sortOrder + 1), 0);
	const id = nanoid(); // needed before insert to build the pathname
	const [row] = await db
		.insert(stem)
		.values({
			id,
			accountId,
			songId,
			arrangementId,
			label: labelFromFilename(file.filename),
			sortOrder,
			status: "uploading",
			url: "",
			pathname: stemPathname(accountId, songId, id, file.filename),
			filename: file.filename,
			contentType: file.contentType,
			sizeBytes: file.sizeBytes,
			uploadedBy: userId,
		})
		.returning();
	return row;
}

/**
 * "Upload new version": keep the row (id, label, order) but point it at a
 * fresh pathname and put it back into `uploading`. The old blob is deleted
 * now, unless another arrangement's copy still names it; if the upload then
 * fails the stem shows as not ready and can be replaced again or removed.
 */
export async function reserveStemReplacement(accountId: string, stemId: string, file: NewStemFile) {
	const existing = await db.query.stem.findFirst({
		where: and(eq(stem.accountId, accountId), eq(stem.id, stemId)),
	});
	if (!existing) return null;
	const version = (existing.pathname.match(/-v(\d+)\.[a-z0-9]+$/)?.[1] ?? 0) as number;
	const pathname = stemPathname(
		accountId,
		existing.songId,
		stemId,
		file.filename,
		Number(version) + 1,
	);
	const [row] = await db
		.update(stem)
		.set({
			status: "uploading",
			url: "",
			pathname,
			filename: file.filename,
			contentType: file.contentType,
			sizeBytes: file.sizeBytes,
			durationSeconds: null,
			channels: null,
			peaks: null,
			...NO_PLAYBACK,
		})
		.where(eq(stem.id, stemId))
		.returning();
	await deleteUnsharedStemBlobs([existing.url, existing.playbackUrl, existing.waveUrl]);
	await refreshSongDuration(existing.songId);
	return row;
}

/** Step 2 (server side of handleUpload): the pathname must belong to a reserved row. */
export function findUploadingStem(accountId: string, pathname: string) {
	return db.query.stem.findFirst({
		where: and(
			eq(stem.accountId, accountId),
			eq(stem.pathname, pathname),
			eq(stem.status, "uploading"),
		),
	});
}

export interface StemDecodeResult {
	url: string;
	durationSeconds: number;
	channels: number;
	peaks: number[];
	/** The file's own rate from its header; null when the browser could not read one. */
	sampleRate?: number | null;
}

/** Step 3: the browser decoded the file; store what it learned and refresh the song length. */
export async function markStemReady(accountId: string, stemId: string, r: StemDecodeResult) {
	const [row] = await db
		.update(stem)
		.set({
			status: "ready",
			url: r.url,
			durationSeconds: r.durationSeconds,
			channels: r.channels,
			peaks: r.peaks,
			sampleRate: r.sampleRate ?? null,
		})
		.where(and(eq(stem.accountId, accountId), eq(stem.id, stemId)))
		.returning({ songId: stem.songId });
	if (row) await stemsChanged(row.songId);
	return row ?? null;
}

/** A stem was added, replaced or removed: refresh the song's length and stamp `stemsUpdatedAt`. */
async function stemsChanged(songId: string) {
	await refreshSongDuration(songId);
	await db.update(song).set({ stemsUpdatedAt: new Date() }).where(eq(song.id, songId));
}

/**
 * The song's default mix: one fader per stem, saved by a member for every
 * listener. The cached original mixdown follows it (its key includes the
 * gains), so the project playlist and the MP3 change too. One arrangement's
 * stems (Main's when `arrangementId` is null); a `muted` left out stays.
 */
export async function setDefaultMix(
	accountId: string,
	songId: string,
	gains: { id: string; gain: number; pan?: number; muted?: boolean }[],
	arrangementId: string | null = null,
) {
	if (!(await isArrangementOfSong(accountId, songId, arrangementId))) return false;
	const owned = await db.query.stem.findMany({
		where: and(eq(stem.accountId, accountId), eq(stem.songId, songId), stemsOf(arrangementId)),
		columns: { id: true },
	});
	const ids = new Set(owned.map((s) => s.id));
	const wanted = gains.filter((g) => ids.has(g.id));
	if (wanted.length === 0) return false;
	for (const g of wanted) {
		await db
			.update(stem)
			.set({ gain: g.gain, pan: g.pan ?? 0, ...(g.muted === undefined ? {} : { muted: g.muted }) })
			.where(eq(stem.id, g.id));
	}
	await stemsChanged(songId);
	return true;
}

/** Sets the song's user-managed version ("1.2.3"). */
export async function setSongVersion(accountId: string, songId: string, version: string) {
	const [row] = await db
		.update(song)
		.set({ version })
		.where(and(eq(song.accountId, accountId), eq(song.id, songId)))
		.returning({ version: song.version });
	return row ?? null;
}

/** Production backstop from Vercel's completion webhook: at least record the URL. */
export async function recordStemUrl(pathname: string, url: string) {
	await db
		.update(stem)
		.set({ url, status: "ready" })
		.where(and(eq(stem.pathname, pathname), eq(stem.status, "uploading")));
}

export async function renameStem(accountId: string, stemId: string, label: string) {
	const [row] = await db
		.update(stem)
		.set({ label: label.trim() })
		.where(and(eq(stem.accountId, accountId), eq(stem.id, stemId)))
		.returning({ id: stem.id, label: stem.label });
	return row ?? null;
}

/** A stem's instrument or player (docs/stem-engine.md, "A stem's details"); false when the stem is not this account's. */
export async function setStemDetail(
	accountId: string,
	stemId: string,
	field: StemDetailField,
	value: string,
): Promise<boolean> {
	const rows = await db
		.update(stem)
		.set({ [field]: value })
		.where(and(eq(stem.accountId, accountId), eq(stem.id, stemId)))
		.returning({ id: stem.id });
	return rows.length > 0;
}

/** A stem's notes for the band; false when the stem is not this account's. */
export async function setStemNotes(
	accountId: string,
	stemId: string,
	notes: string,
): Promise<boolean> {
	const rows = await db
		.update(stem)
		.set({ notes })
		.where(and(eq(stem.accountId, accountId), eq(stem.id, stemId)))
		.returning({ id: stem.id });
	return rows.length > 0;
}

/** A stem's tint in the player (constants/stemTints.ts), or null for none. */
export async function setStemTint(accountId: string, stemId: string, tint: string | null) {
	const [row] = await db
		.update(stem)
		.set({ tint })
		.where(and(eq(stem.accountId, accountId), eq(stem.id, stemId)))
		.returning({ id: stem.id, tint: stem.tint });
	return row ?? null;
}

/** The project's songs in the given order, top first; ids from elsewhere are ignored, songs left out keep their place after the named ones. */
export async function reorderSongs(accountId: string, projectId: string, ids: string[]) {
	const rows = await db.query.song.findMany({
		where: and(eq(song.accountId, accountId), eq(song.projectId, projectId)),
		columns: { id: true, sortOrder: true },
		orderBy: [asc(song.sortOrder), asc(song.title)],
	});
	const ordered = reorderById(rows, ids);
	await Promise.all(
		ordered
			.map((row, i) => ({ row, i }))
			.filter(({ row, i }) => row.sortOrder !== i)
			.map(({ row, i }) =>
				db
					.update(song)
					.set({ sortOrder: i })
					.where(and(eq(song.accountId, accountId), eq(song.id, row.id))),
			),
	);
	return ordered.map((row) => row.id);
}

/**
 * One arrangement's stems (Main's when `arrangementId` is null) in the given
 * order, top first; ids from elsewhere are ignored, stems left out keep their
 * place after the named ones. Null when the arrangement is not the song's.
 */
export async function reorderStems(
	accountId: string,
	songId: string,
	ids: string[],
	arrangementId: string | null = null,
) {
	if (!(await isArrangementOfSong(accountId, songId, arrangementId))) return null;
	const rows = await db.query.stem.findMany({
		where: and(eq(stem.accountId, accountId), eq(stem.songId, songId), stemsOf(arrangementId)),
		columns: { id: true, sortOrder: true },
		orderBy: [asc(stem.sortOrder), asc(stem.createdAt)],
	});
	const ordered = reorderById(rows, ids);
	await Promise.all(
		ordered
			.map((row, i) => ({ row, i }))
			.filter(({ row, i }) => row.sortOrder !== i)
			.map(({ row, i }) =>
				db
					.update(stem)
					.set({ sortOrder: i })
					.where(and(eq(stem.accountId, accountId), eq(stem.id, row.id))),
			),
	);
	return ordered.map((row) => row.id);
}

export async function deleteStem(accountId: string, stemId: string) {
	const [row] = await db
		.delete(stem)
		.where(and(eq(stem.accountId, accountId), eq(stem.id, stemId)))
		.returning({ ...STEM_FILES, songId: stem.songId });
	if (!row) return null;
	// Another arrangement's copy of the stem keeps its files.
	await deleteUnsharedStemBlobs(stemFileUrls(row));
	await stemsChanged(row.songId);
	return { songId: row.songId };
}

// ---- arrangements (docs/arrangements.md) ------------------------------------

/** A refusal an arrangement form shows on one of its fields. */
export type ArrangementFailure = { ok: false; field: "name" | "note" | "from"; error: string };

const refuse = (field: ArrangementFailure["field"], error: string): ArrangementFailure => ({
	ok: false,
	field,
	error,
});

/** One of the song's alternates, or null when the id is not one of its. */
export async function arrangementOfSong(accountId: string, songId: string, arrangementId: string) {
	const row = await db.query.songArrangement.findFirst({
		where: and(
			eq(songArrangement.accountId, accountId),
			eq(songArrangement.songId, songId),
			eq(songArrangement.id, arrangementId),
		),
	});
	return row ?? null;
}

/** Whether `arrangementId` is one of the song's alternates; null, Main, always is. */
async function isArrangementOfSong(
	accountId: string,
	songId: string,
	arrangementId: string | null,
) {
	if (arrangementId === null) return true;
	return (await arrangementOfSong(accountId, songId, arrangementId)) !== null;
}

/** The song's alternates in the switcher's order, each with who made it and how many ready stems it holds. */
export async function listArrangements(accountId: string, songId: string) {
	const rows = await db.query.songArrangement.findMany({
		where: and(eq(songArrangement.accountId, accountId), eq(songArrangement.songId, songId)),
		orderBy: [asc(songArrangement.sortOrder), asc(songArrangement.createdAt)],
		columns: { id: true, name: true, note: true, sortOrder: true, createdAt: true, changes: true },
		with: { creator: { columns: { id: true, name: true } } },
	});
	if (rows.length === 0) return [];
	// every arrangement: each alternate's ready stems, counted per arrangement.
	const counts = await db
		.select({ arrangementId: stem.arrangementId, n: sql<number>`count(*)` })
		.from(stem)
		.where(
			and(
				eq(stem.accountId, accountId),
				eq(stem.songId, songId),
				eq(stem.status, "ready"),
				isNotNull(stem.arrangementId),
			),
		)
		.groupBy(stem.arrangementId);
	const countOf = new Map(counts.map((c) => [c.arrangementId, Number(c.n)]));
	return rows.map(({ creator, changes, ...a }) => ({
		...a,
		creator: creator ?? null,
		stemCount: countOf.get(a.id) ?? 0,
		/** Its own tempo, key, time signature, start and end, not the song's (docs/arrangements.md, "Settings of its own"). */
		settingsOwn: (changes ?? null) !== null,
	}));
}

/** A name or a note too long, or a blank name; null when both are fine (an absent one is). */
function arrangementFieldRefusal(name?: string, note?: string): ArrangementFailure | null {
	if (name !== undefined && !name) return refuse("name", "Give the arrangement a name.");
	if (name !== undefined && name.length > ARRANGEMENT_NAME_MAX)
		return refuse("name", `Keep the name under ${ARRANGEMENT_NAME_MAX} characters.`);
	if (note !== undefined && note.length > ARRANGEMENT_NOTE_MAX)
		return refuse("note", `Keep the note under ${ARRANGEMENT_NOTE_MAX} characters.`);
	return null;
}

/** "Main", or the name of another of the song's alternates (ignoring case); null when `name` is free. */
async function arrangementNameRefusal(
	accountId: string,
	songId: string,
	name: string,
	except: string | null,
): Promise<ArrangementFailure | null> {
	if (name.toLowerCase() === "main")
		return refuse("name", "Main is the song's own arrangement; choose another name.");
	const clash = await db.query.songArrangement.findFirst({
		where: and(
			eq(songArrangement.accountId, accountId),
			eq(songArrangement.songId, songId),
			sql`lower(${songArrangement.name}) = lower(${name})`,
		),
		columns: { id: true },
	});
	if (!clash || clash.id === except) return null;
	return refuse("name", `This song already has an arrangement called "${name}".`);
}

/** MAX_ARRANGEMENTS alternates already, or null when there is room for another. */
async function arrangementRoomRefusal(accountId: string, songId: string) {
	const [row] = await db
		.select({ n: sql<number>`count(*)` })
		.from(songArrangement)
		.where(and(eq(songArrangement.accountId, accountId), eq(songArrangement.songId, songId)));
	if (Number(row?.n ?? 0) < MAX_ARRANGEMENTS) return null;
	return refuse("name", `A song can have at most ${MAX_ARRANGEMENTS} arrangements besides Main.`);
}

/** The stems a new arrangement copies: Main's (null), an alternate's id, none ("empty"), or undefined for an id that is not the song's. */
async function arrangementSourceOf(accountId: string, songId: string, from: ArrangementSource) {
	if (from === "main") return null;
	if (from === "empty") return "empty" as const;
	return (await arrangementOfSong(accountId, songId, from)) ? from : undefined;
}

/**
 * A ready stem copied into another arrangement: a new row naming the same
 * file, its rendition when that is ready (else the copy renders its own) and
 * its MIDI file when one has landed, with the stem's place and mix.
 */
function stemCopy(s: typeof stem.$inferSelect, arrangementId: string) {
	const rendition =
		s.playbackStatus === "ready"
			? {
					playbackStatus: s.playbackStatus,
					playbackUrl: s.playbackUrl,
					playbackPathname: s.playbackPathname,
					playbackBytes: s.playbackBytes,
					waveUrl: s.waveUrl,
				}
			: NO_PLAYBACK;
	const midi = s.midiUrl
		? {
				midiUrl: s.midiUrl,
				midiPathname: s.midiPathname,
				midiFilename: s.midiFilename,
				midiSizeBytes: s.midiSizeBytes,
			}
		: { midiUrl: null, midiPathname: null, midiFilename: null, midiSizeBytes: null };
	return {
		accountId: s.accountId,
		songId: s.songId,
		arrangementId,
		label: s.label,
		sortOrder: s.sortOrder,
		gain: s.gain,
		pan: s.pan,
		muted: s.muted,
		tint: s.tint,
		status: "ready" as const,
		url: s.url,
		pathname: s.pathname,
		filename: s.filename,
		contentType: s.contentType,
		sizeBytes: s.sizeBytes,
		durationSeconds: s.durationSeconds,
		channels: s.channels,
		sampleRate: s.sampleRate,
		peaks: s.peaks,
		...rendition,
		...midi,
		uploadedBy: s.uploadedBy,
	};
}

/** Copies one arrangement's ready stems (Main's when `from` is null) into another. */
async function copyArrangementStems(
	accountId: string,
	songId: string,
	from: string | null,
	to: string,
) {
	const rows = await db.query.stem.findMany({
		where: and(
			eq(stem.accountId, accountId),
			eq(stem.songId, songId),
			stemsOf(from),
			eq(stem.status, "ready"),
		),
		orderBy: [asc(stem.sortOrder), asc(stem.createdAt)],
	});
	if (rows.length > 0) await db.insert(stem).values(rows.map((r) => stemCopy(r, to)));
}

/**
 * A new alternate of the song, last in its order (docs/arrangements.md): a
 * copy of Main's ready stems (`from` "main"), of another alternate's (its
 * id), or nothing ("empty"). A copy shares its source's files. Refused on a
 * field for a blank, long or taken name (Main's included), a long note, a
 * song already holding MAX_ARRANGEMENTS, or a source that is not the song's;
 * null for a song that is not the account's.
 */
export async function createArrangement(
	accountId: string,
	userId: string,
	songId: string,
	input: { name: string; note?: string; from: ArrangementSource },
): Promise<{ ok: true; id: string } | ArrangementFailure | null> {
	const owner = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true },
	});
	if (!owner) return null;
	const name = input.name.trim();
	const note = (input.note ?? "").trim();
	const refused =
		arrangementFieldRefusal(name, note) ??
		(await arrangementNameRefusal(accountId, songId, name, null)) ??
		(await arrangementRoomRefusal(accountId, songId));
	if (refused) return refused;
	const source = await arrangementSourceOf(accountId, songId, input.from);
	if (source === undefined) return refuse("from", "That arrangement is not this song's.");
	const [last] = await db
		.select({ last: sql<number | null>`max(${songArrangement.sortOrder})` })
		.from(songArrangement)
		.where(and(eq(songArrangement.accountId, accountId), eq(songArrangement.songId, songId)));
	const [row] = await db
		.insert(songArrangement)
		.values({ accountId, songId, name, note, sortOrder: (last?.last ?? -1) + 1, createdBy: userId })
		.returning({ id: songArrangement.id });
	if (source !== "empty") await copyArrangementStems(accountId, songId, source, row.id);
	return { ok: true, id: row.id };
}

/** Renames an alternate and/or rewrites its note (a field left out stays), by the rules `createArrangement` applies; null when it is not the account's. */
export async function updateArrangement(
	accountId: string,
	arrangementId: string,
	input: { name?: string; note?: string },
): Promise<{ ok: true; id: string; songId: string } | ArrangementFailure | null> {
	const existing = await db.query.songArrangement.findFirst({
		where: and(eq(songArrangement.accountId, accountId), eq(songArrangement.id, arrangementId)),
		columns: { id: true, songId: true },
	});
	if (!existing) return null;
	const name = input.name?.trim();
	const note = input.note?.trim();
	const refused =
		arrangementFieldRefusal(name, note) ??
		(name === undefined
			? null
			: await arrangementNameRefusal(accountId, existing.songId, name, arrangementId));
	if (refused) return refused;
	const patch = {
		...(name === undefined ? {} : { name }),
		...(note === undefined ? {} : { note }),
	};
	if (Object.keys(patch).length > 0)
		await db
			.update(songArrangement)
			.set(patch)
			.where(and(eq(songArrangement.accountId, accountId), eq(songArrangement.id, arrangementId)));
	return { ok: true, id: arrangementId, songId: existing.songId };
}

/**
 * Deletes an alternate with its stem rows; a file goes with them unless
 * another arrangement still names it. Null when it is not the account's.
 */
export async function deleteArrangement(accountId: string, arrangementId: string) {
	const row = await db.query.songArrangement.findFirst({
		where: and(eq(songArrangement.accountId, accountId), eq(songArrangement.id, arrangementId)),
		columns: { id: true, songId: true },
	});
	if (!row) return null;
	const gone = await db
		.delete(stem)
		.where(and(eq(stem.accountId, accountId), eq(stem.arrangementId, arrangementId)))
		.returning(STEM_FILES);
	await db
		.delete(songArrangement)
		.where(and(eq(songArrangement.accountId, accountId), eq(songArrangement.id, arrangementId)));
	await deleteUnsharedStemBlobs(gone.flatMap(stemFileUrls));
	return { songId: row.songId };
}

/** The song's alternates in the given order, first first; ids from elsewhere are ignored, ones left out keep their place after the named ones. */
export async function reorderArrangements(accountId: string, songId: string, ids: string[]) {
	const rows = await db.query.songArrangement.findMany({
		where: and(eq(songArrangement.accountId, accountId), eq(songArrangement.songId, songId)),
		columns: { id: true, sortOrder: true },
		orderBy: [asc(songArrangement.sortOrder), asc(songArrangement.createdAt)],
	});
	const ordered = reorderById(rows, ids);
	for (const [i, row] of ordered.entries()) {
		if (row.sortOrder === i) continue;
		await db
			.update(songArrangement)
			.set({ sortOrder: i })
			.where(and(eq(songArrangement.accountId, accountId), eq(songArrangement.id, row.id)));
	}
	return ordered.map((row) => row.id);
}

// ---- song sections ----------------------------------------------------------

export type SaveSectionsResult =
	| { ok: true; sections: SongSection[] }
	| { ok: false; error: string };

/** Replaces the song's sections: sorted by start, no two at the same time. */
export async function updateSongSections(
	accountId: string,
	songId: string,
	input: SongSection[],
): Promise<SaveSectionsResult> {
	const sections = input
		.map((s) => ({
			name: s.name.trim(),
			start: Math.round(s.start * 10_000) / 10_000, // a tenth of a millisecond: finer than a Logic subframe
		}))
		.sort((a, b) => a.start - b.start);
	for (let i = 1; i < sections.length; i++) {
		if (sections[i].start === sections[i - 1].start) {
			return { ok: false, error: `Two sections start at ${sections[i].start}s.` };
		}
	}
	const [row] = await db
		.update(song)
		.set({ sections })
		.where(and(eq(song.accountId, accountId), eq(song.id, songId)))
		.returning({ sections: song.sections });
	if (!row) return { ok: false, error: "Song not found." };
	return { ok: true, sections: row.sections };
}

export type SaveChangesResult = { ok: true; changes: SongChange[] } | { ok: false; error: string };

/**
 * The tempo, key and time signature changes, start and end an edit on
 * `arrangementId` starts from: the song's for Main (null), else the
 * alternate's in force (the song's while it inherits them); null when the
 * song or the arrangement is not this account's.
 */
async function songSettingsOf(
	accountId: string,
	songId: string,
	arrangementId: string | null,
): Promise<SongTimeSettings | null> {
	const [row, arrangement] = await Promise.all([
		db.query.song.findFirst({
			where: and(eq(song.accountId, accountId), eq(song.id, songId)),
			columns: { changes: true, startAt: true, endAt: true },
		}),
		arrangementId === null ? null : arrangementOfSong(accountId, songId, arrangementId),
	]);
	if (!row || (arrangementId !== null && !arrangement)) return null;
	const { changes, startAt, endAt } = effectiveSongSettings(row, arrangement);
	return { changes, startAt, endAt };
}

/**
 * Writes changes and/or a start and end: to the song for Main, or to one of
 * its alternates. An alternate that still inherits gets the song's three
 * copied first and the edit on top (copy on write); from then on it stands
 * on its own and the song's later edits do not reach it. The song row is
 * never touched for an alternate. Null when the song or the arrangement is
 * not this account's.
 */
async function writeSongSettings(
	accountId: string,
	songId: string,
	arrangementId: string | null,
	set: Partial<SongTimeSettings>,
): Promise<SongChange[] | null> {
	if (arrangementId === null) {
		const [row] = await db
			.update(song)
			.set(set)
			.where(and(eq(song.accountId, accountId), eq(song.id, songId)))
			.returning({ changes: song.changes });
		return row?.changes ?? null;
	}
	const current = await songSettingsOf(accountId, songId, arrangementId);
	if (!current) return null;
	const next = { ...current, ...set };
	await db
		.update(songArrangement)
		.set(next)
		.where(and(eq(songArrangement.accountId, accountId), eq(songArrangement.id, arrangementId)));
	return next.changes;
}

/**
 * Replaces the tempo / key / time signature changes: sorted by start, one per
 * kind per time; `also` sets the start of bar 1 in the same write. The
 * song's for Main (`arrangementId` null), else the alternate's own
 * (writeSongSettings).
 */
export async function updateSongChanges(
	accountId: string,
	songId: string,
	input: SongChange[],
	also: { startAt?: number } = {},
	arrangementId: string | null = null,
): Promise<SaveChangesResult> {
	const changes = input
		.map((c) => ({
			kind: c.kind,
			start: Math.round(c.start * 10_000) / 10_000,
			value: c.value.trim(),
		}))
		.sort((a, b) => a.start - b.start || a.kind.localeCompare(b.kind));
	for (let i = 1; i < changes.length; i++) {
		if (changes[i].start === changes[i - 1].start && changes[i].kind === changes[i - 1].kind) {
			return { ok: false, error: `Two ${changes[i].kind} changes start at ${changes[i].start}s.` };
		}
	}
	const saved = await writeSongSettings(accountId, songId, arrangementId, { changes, ...also });
	if (!saved) return { ok: false, error: "Song not found." };
	return { ok: true, changes: saved };
}

/**
 * `updateSongChanges`, but only on a song (or an alternate) that has no
 * tempo, key or time signature yet: what an upload's detection uses when it
 * arrives after the page has moved to another song, and so no longer holds
 * the rows of the song the stems went to. `filled` false, with the changes
 * it keeps, when it had some.
 */
export async function fillSongChanges(
	accountId: string,
	songId: string,
	input: SongChange[],
	arrangementId: string | null = null,
): Promise<{ ok: true; filled: boolean; changes: SongChange[] } | { ok: false; error: string }> {
	const current = await songSettingsOf(accountId, songId, arrangementId);
	if (!current) return { ok: false, error: "Song not found." };
	if (current.changes.length > 0) return { ok: true, filled: false, changes: current.changes };
	const result = await updateSongChanges(accountId, songId, input, {}, arrangementId);
	return result.ok ? { ...result, filled: true } : result;
}

/**
 * The chartless placement made the grid ("Use as start of bar 1"): the start
 * of bar 1 becomes `startAt` and the first tempo `bpm` (a tempo at the start
 * when there is none), in one write, on the song or on one of its alternates
 * (updateSongChanges). False when the song or the arrangement is not this
 * account's.
 */
export async function setSongStartAndTempo(
	accountId: string,
	songId: string,
	startAt: number,
	bpm: number,
	arrangementId: string | null = null,
): Promise<boolean> {
	const current = await songSettingsOf(accountId, songId, arrangementId);
	if (!current) return false;
	const changes = current.changes;
	const tempos = changes.filter((c) => c.kind === "tempo");
	const first = tempos.length ? Math.min(...tempos.map((c) => c.start)) : null;
	const value = String(bpm);
	const next =
		first === null
			? [...changes, { kind: "tempo" as const, start: 0, value }]
			: changes.map((c) => (c.kind === "tempo" && c.start === first ? { ...c, value } : c));
	return (await updateSongChanges(accountId, songId, next, { startAt }, arrangementId)).ok;
}

/**
 * An alternate's own start of bar 1 and end (the arrangement's "Start and
 * end" form; null for the start or the end of the audio), copying the song's
 * tempo, key and time signature onto it if it still inherited them. False
 * when the arrangement is not this account's.
 */
export async function updateArrangementSpan(
	accountId: string,
	arrangementId: string,
	span: { startAt: number | null; endAt: number | null },
): Promise<boolean> {
	const row = await db.query.songArrangement.findFirst({
		where: and(eq(songArrangement.accountId, accountId), eq(songArrangement.id, arrangementId)),
		columns: { songId: true },
	});
	if (!row) return false;
	return (await writeSongSettings(accountId, row.songId, arrangementId, span)) !== null;
}

/** "Use the song's settings": the alternate drops its own tempo, key, time signature, start and end. False when it is not this account's. */
export async function clearArrangementSettings(accountId: string, arrangementId: string) {
	const [row] = await db
		.update(songArrangement)
		.set({ changes: null, startAt: null, endAt: null })
		.where(and(eq(songArrangement.accountId, accountId), eq(songArrangement.id, arrangementId)))
		.returning({ id: songArrangement.id });
	return !!row;
}

// ---- comments ---------------------------------------------------------------

/** What parsePosition needs to read a typed position for this song. */
export async function songGrid(songId: string, arrangementId: string | null = null) {
	const s = await db.query.song.findFirst({
		where: eq(song.id, songId),
		columns: {
			changes: true,
			startAt: true,
			endAt: true,
			frameRate: true,
			chartTiming: true,
			useChartTiming: true,
			chartMarkdown: true,
		},
	});
	if (!s) return null;
	// On an alternate with settings of its own a position is read on its grid, the one its transport shows (docs/arrangements.md).
	const own = arrangementId
		? await db.query.songArrangement.findFirst({
				where: and(eq(songArrangement.songId, songId), eq(songArrangement.id, arrangementId)),
				columns: { changes: true, startAt: true, endAt: true },
			})
		: null;
	const served = servedSettings(s, own ?? null);
	return {
		fps: s.frameRate,
		// The transport's own grid, so "at 5 | 1" is the bar it shows: a play position (the chart's text only says whether it opens with a pickup).
		grid: songBarGrid(
			served.changes,
			served.startAt,
			s.chartTiming,
			served.useChartTiming,
			s.chartMarkdown,
		),
	};
}

export interface CommentInput {
	title: string;
	body: string;
	at: number | null;
	/** Feedback on a mix (docs/mixes.md); empty or absent for the song's own stream. */
	mixId?: string;
	/** A comment on a demo recording of the song; empty or absent otherwise. */
	demoId?: string;
}

/** A song's comments, oldest first, with who wrote them. */
/** The song's own comments (no mix), oldest first; a mix's are `listMixComments`. */
export async function listComments(songId: string) {
	const rows = await db.query.comment.findMany({
		where: and(eq(comment.songId, songId), isNull(comment.mixId), isNull(comment.demoId)),
		orderBy: [asc(comment.createdAt)],
		with: { author: { columns: { id: true, name: true } } },
	});
	return rows.map((c) => ({
		id: c.id,
		userId: c.userId,
		authorName: c.author.name,
		title: c.title,
		body: c.body,
		at: c.at,
		createdAt: c.createdAt,
		editedAt: c.editedAt,
	}));
}

/** Comments on the song's demo recordings (docs/uploads-and-blob.md, "Demos" review): every comment with a demo, oldest first, the demo id on each. */
export async function listDemoComments(songId: string) {
	const rows = await db.query.comment.findMany({
		where: and(eq(comment.songId, songId), isNotNull(comment.demoId)),
		orderBy: [asc(comment.createdAt)],
		with: { author: { columns: { id: true, name: true } } },
	});
	return rows.map((c) => ({
		id: c.id,
		demoId: c.demoId as string,
		userId: c.userId,
		authorName: c.author.name,
		title: c.title,
		body: c.body,
		at: c.at,
		createdAt: c.createdAt,
		editedAt: c.editedAt,
	}));
}

/** Feedback on the song's mixes (docs/mixes.md): every comment with a mix, oldest first, the mix id on each. */
export async function listMixComments(songId: string) {
	const rows = await db.query.comment.findMany({
		where: and(eq(comment.songId, songId), isNotNull(comment.mixId)),
		orderBy: [asc(comment.createdAt)],
		with: { author: { columns: { id: true, name: true } } },
	});
	return rows.map((c) => ({
		id: c.id,
		mixId: c.mixId as string,
		userId: c.userId,
		authorName: c.author.name,
		title: c.title,
		body: c.body,
		at: c.at,
		createdAt: c.createdAt,
		editedAt: c.editedAt,
	}));
}

export async function createComment(
	accountId: string,
	songId: string,
	userId: string,
	input: CommentInput,
) {
	const s = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true },
	});
	if (!s) return null;
	const [row] = await db
		.insert(comment)
		.values({
			accountId,
			songId,
			userId,
			mixId: input.mixId || null,
			demoId: input.demoId || null,
			title: input.title,
			body: input.body,
			at: input.at,
		})
		.returning({ id: comment.id });
	return row;
}

/** The comment's account and author, for permission checks. */
export async function commentOwnership(id: string) {
	return db.query.comment.findFirst({
		where: eq(comment.id, id),
		columns: { id: true, accountId: true, userId: true, songId: true, mixId: true, demoId: true },
	});
}

/**
 * A demo recording's own page: the song (its privacy, for the viewing rule)
 * and the demo with who uploaded it, scoped to the account and found by the
 * page's slugs. Null when there is no such song; `demo` is null when the
 * song has no such demo.
 */
export async function songDemo(
	accountId: string,
	projectSlug: string,
	songSlug: string,
	demoId: string,
) {
	const proj = await db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.slug, projectSlug)),
		columns: { id: true, name: true, slug: true, isPrivate: true, isRestricted: true },
	});
	if (!proj) return null;
	const row = await db.query.song.findFirst({
		where: and(eq(song.projectId, proj.id), eq(song.slug, songSlug)),
		columns: { id: true, projectId: true, title: true, slug: true, isPrivate: true },
	});
	if (!row) return null;
	const d = await db.query.demo.findFirst({
		where: and(eq(demo.accountId, accountId), eq(demo.songId, row.id), eq(demo.id, demoId)),
		with: { uploader: { columns: { name: true } } },
	});
	return { song: { ...row, project: proj }, demo: d ?? null };
}

/** A demo's song and label, for a comment on it (docs/uploads-and-blob.md, "Demos" review). */
export async function demoOwnership(id: string) {
	return db.query.demo.findFirst({
		where: eq(demo.id, id),
		columns: { id: true, accountId: true, songId: true, label: true },
	});
}

/** The ten most recent replaced texts of a comment are kept (comment_version). */
const COMMENT_VERSIONS_TO_KEEP = 10;

/**
 * Edits a comment (the caller has checked they may); stamps editedAt. The
 * text it replaces goes to comment_version first, with `editedBy` the
 * person replacing it, so the edit can be undone (history.remote.ts); an
 * edit that changes nothing writes no revision. The newest
 * COMMENT_VERSIONS_TO_KEEP revisions are kept.
 */
export async function updateComment(id: string, input: CommentInput, editedBy?: string) {
	const current = await db.query.comment.findFirst({
		where: eq(comment.id, id),
		columns: { id: true, title: true, body: true, at: true },
	});
	if (!current) return null;
	const changed =
		current.title !== input.title || current.body !== input.body || current.at !== input.at;
	if (changed) {
		await db.insert(commentVersion).values({
			commentId: id,
			title: current.title,
			body: current.body,
			at: current.at,
			editedBy: editedBy ?? null,
		});
	}
	const [row] = await db
		.update(comment)
		.set({ title: input.title, body: input.body, at: input.at, editedAt: new Date() })
		.where(eq(comment.id, id))
		.returning({ id: comment.id });
	if (changed) {
		const stale = await db
			.select({ id: commentVersion.id })
			.from(commentVersion)
			.where(eq(commentVersion.commentId, id))
			.orderBy(desc(commentVersion.createdAt), desc(commentVersion.id))
			.limit(1000)
			.offset(COMMENT_VERSIONS_TO_KEEP);
		if (stale.length > 0) {
			await db.delete(commentVersion).where(
				inArray(
					commentVersion.id,
					stale.map((r) => r.id),
				),
			);
		}
	}
	return row ?? null;
}

/** A comment's revisions, newest first, with who replaced each text (history.remote.ts). */
export async function listCommentVersions(commentId: string) {
	const rows = await db.query.commentVersion.findMany({
		where: eq(commentVersion.commentId, commentId),
		orderBy: [desc(commentVersion.createdAt), desc(commentVersion.id)],
		limit: COMMENT_VERSIONS_TO_KEEP,
		with: { editor: { columns: { name: true } } },
	});
	return rows.map((r) => ({
		id: r.id,
		title: r.title,
		body: r.body,
		at: r.at,
		createdAt: r.createdAt.getTime(),
		editedBy: r.editor ? { name: r.editor.name } : null,
	}));
}

/** One revision of a comment, by both ids so a revision of another comment is "not found". */
export async function commentVersionById(commentId: string, versionId: string) {
	const row = await db.query.commentVersion.findFirst({
		where: and(eq(commentVersion.commentId, commentId), eq(commentVersion.id, versionId)),
		columns: { id: true, title: true, body: true, at: true },
	});
	return row ?? null;
}

/** Removes a comment and its revisions (Turso runs no cascades). */
export async function deleteComment(id: string) {
	await db.delete(commentVersion).where(eq(commentVersion.commentId, id));
	const [row] = await db.delete(comment).where(eq(comment.id, id)).returning({ id: comment.id });
	return !!row;
}

// ---- the song chat (docs/chat.md) ----

/** A chat message as the page and the poll see it: times as milliseconds, the author's name beside their id, the people it mentions and its reactions (docs/chat.md). */
export interface ChatMessageRow {
	id: string;
	userId: string;
	authorName: string;
	body: string;
	createdAt: number;
	updatedAt: number;
	editedAt: number | null;
	/** The people the message mentions, by the names their `@Name` is written with ("Mentions"). */
	mentions: { id: string; name: string }[];
	/** Per emoji with a count, in the fixed set's order ("Reactions"). */
	reactions: ChatReactionSummary[];
	/** The files it carries, oldest first ("Attachments"); none is []. */
	attachments: ChatAttachmentRow[];
}

/** What a chat row is read with, whichever table holds it. */
const CHAT_WITH = {
	author: { columns: { id: true, name: true } },
	reactions: {
		columns: { emoji: true, userId: true },
		with: { user: { columns: { name: true } } },
	},
} as const;

interface ChatRaw {
	id: string;
	userId: string;
	author: { name: string };
	body: string;
	mentions: string[] | null;
	createdAt: Date;
	updatedAt: Date;
	editedAt: Date | null;
	reactions: { emoji: ChatReactionEmoji; userId: string; user: { name: string } | null }[];
}

/** Messages as the page sees them: the mentioned people's names read in one query; `mine` on a reaction needs `viewerId`. */
async function chatRows(rows: ChatRaw[], viewerId?: string | null): Promise<ChatMessageRow[]> {
	const ids = [...new Set(rows.flatMap((m) => m.mentions ?? []))];
	const people =
		ids.length > 0
			? await db.query.user.findMany({
					where: inArray(user.id, ids),
					columns: { id: true, name: true },
				})
			: [];
	const nameOf = new Map(people.map((p) => [p.id, p.name]));
	const files = await chatAttachmentsOf(rows.map((m) => m.id));
	return rows.map((m) => ({
		id: m.id,
		userId: m.userId,
		authorName: m.author.name,
		body: m.body,
		createdAt: m.createdAt.getTime(),
		updatedAt: m.updatedAt.getTime(),
		editedAt: m.editedAt?.getTime() ?? null,
		mentions: (m.mentions ?? []).flatMap((id) => {
			const name = nameOf.get(id);
			return name ? [{ id, name }] : [];
		}),
		reactions: chatReactionSummary(m.reactions, viewerId),
		attachments: files.get(m.id) ?? [],
	}));
}

/** One message as the page sees it, from whichever chat holds it; null when there is none. */
async function chatRowOf(
	scope: ChatScopeKind,
	id: string,
	viewerId?: string | null,
): Promise<ChatMessageRow | null> {
	const row =
		scope === "session"
			? await db.query.sessionChatMessage.findFirst({
					where: eq(sessionChatMessage.id, id),
					with: CHAT_WITH,
				})
			: await db.query.chatMessage.findFirst({ where: eq(chatMessage.id, id), with: CHAT_WITH });
	if (!row) return null;
	const [out] = await chatRows([row], viewerId);
	return out;
}

/** A song's messages oldest first; with `after` (ms), only those made or changed since, for the poll. `viewerId` lights the viewer's own reactions. */
export async function listChatMessages(
	songId: string,
	after = 0,
	viewerId?: string | null,
): Promise<ChatMessageRow[]> {
	const rows = await db.query.chatMessage.findMany({
		where:
			after > 0
				? and(eq(chatMessage.songId, songId), gt(chatMessage.updatedAt, new Date(after)))
				: eq(chatMessage.songId, songId),
		orderBy: [asc(chatMessage.createdAt), asc(chatMessage.id)],
		with: CHAT_WITH,
	});
	return chatRows(rows, viewerId);
}

/** Sends a message with the sender's pending files among `attachments` (docs/chat.md, "Attachments"); null when the song is not the account's. The row comes back whole so the page can show it at once. */
export async function createChatMessage(
	accountId: string,
	songId: string,
	userId: string,
	body: string,
	mentions: string[] = [],
	attachments: string[] = [],
): Promise<ChatMessageRow | "empty" | null> {
	const s = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true },
	});
	if (!s) return null;
	const [row] = await db
		.insert(chatMessage)
		.values({ accountId, songId, userId, body, mentions: mentions.length > 0 ? mentions : null })
		.returning({ id: chatMessage.id });
	const attached = await attachChatAttachments(accountId, { songId }, userId, row.id, attachments);
	// Files alone, and none of them the sender's pending ones: nothing to say, so no message.
	if (!body && attached === 0) {
		await db.delete(chatMessage).where(eq(chatMessage.id, row.id));
		return "empty";
	}
	return chatRowOf("song", row.id, userId);
}

export async function chatMessageOwnership(id: string) {
	return db.query.chatMessage.findFirst({
		where: eq(chatMessage.id, id),
		columns: { id: true, accountId: true, userId: true, songId: true, mentions: true },
	});
}

/** New text for a message, and who it now mentions: marked edited; the poll picks it up through updated_at. */
export async function updateChatMessage(
	id: string,
	body: string,
	mentions: string[] = [],
): Promise<ChatMessageRow | null> {
	const now = new Date();
	await db
		.update(chatMessage)
		.set({ body, mentions: mentions.length > 0 ? mentions : null, editedAt: now, updatedAt: now })
		.where(eq(chatMessage.id, id));
	const own = await db.query.chatMessage.findFirst({
		where: eq(chatMessage.id, id),
		columns: { userId: true },
	});
	return own ? chatRowOf("song", id, own.userId) : null;
}

/** A message, its reactions (docs/chat.md, "Reactions") and its files, rows and blobs ("Attachments"). */
export async function deleteChatMessage(id: string) {
	await deleteChatAttachmentsWhere(eq(chatAttachment.messageId, id));
	await db.delete(chatReaction).where(eq(chatReaction.messageId, id));
	const [row] = await db
		.delete(chatMessage)
		.where(eq(chatMessage.id, id))
		.returning({ id: chatMessage.id });
	return !!row;
}

/**
 * One person's tap on a reaction (docs/chat.md, "Reactions"): on when
 * they had not chosen that emoji for the message, off when they had. The
 * message's `updated_at` moves so the poll (`chatSince`) carries the
 * change to other open pages. The message comes back as the person sees
 * it; null when there is no such message in that chat.
 */
export async function toggleChatReaction(
	scope: ChatScopeKind,
	messageId: string,
	userId: string,
	emoji: ChatReactionEmoji,
): Promise<ChatMessageRow | null> {
	const holder = scope === "session" ? sessionChatMessage : chatMessage;
	const [message] = await db.select({ id: holder.id }).from(holder).where(eq(holder.id, messageId));
	if (!message) return null;
	const mine = and(
		eq(chatReaction.messageId, messageId),
		eq(chatReaction.userId, userId),
		eq(chatReaction.emoji, emoji),
	);
	const had = await db.query.chatReaction.findFirst({ where: mine, columns: { id: true } });
	if (had) await db.delete(chatReaction).where(eq(chatReaction.id, had.id));
	else
		await db.insert(chatReaction).values({ scope, messageId, userId, emoji }).onConflictDoNothing();
	await db.update(holder).set({ updatedAt: new Date() }).where(eq(holder.id, messageId));
	return chatRowOf(scope, messageId, userId);
}

/**
 * The people a chat's `@` picker offers and a mention may name (docs/chat.md,
 * "Mentions"): for a song, everyone who may open its project (the account's
 * members, respecting a restricted project, and the project's own people);
 * for a session, the account's members. By name; empty for a song or a
 * session that is not the account's.
 */
export async function chatAudience(
	accountId: string,
	scope: { songId?: string; sessionId?: string },
): Promise<{ id: string; name: string }[]> {
	let ids: string[];
	if (scope.sessionId) {
		const s = await db.query.recordingSession.findFirst({
			where: and(
				eq(recordingSession.accountId, accountId),
				eq(recordingSession.id, scope.sessionId),
			),
			columns: { id: true },
		});
		if (!s) return [];
		const members = await db.query.accountMember.findMany({
			where: eq(accountMember.accountId, accountId),
			columns: { userId: true },
		});
		ids = members.map((m) => m.userId);
	} else {
		const s = await db.query.song.findFirst({
			where: and(eq(song.accountId, accountId), eq(song.id, scope.songId ?? "")),
			columns: { projectId: true },
		});
		if (!s) return [];
		ids = await projectAudienceOf(accountId, s.projectId);
	}
	if (ids.length === 0) return [];
	const people = await db.query.user.findMany({
		where: inArray(user.id, ids),
		columns: { id: true, name: true },
	});
	return people.toSorted((a, b) => a.name.localeCompare(b.name));
}

/** Everyone who may open the project (docs/auth.md): the account's members (only owners and admins when it is restricted) and the project's own people. */
export async function projectAudienceOf(accountId: string, projectId: string): Promise<string[]> {
	const [p, members, people] = await Promise.all([
		db.query.project.findFirst({
			where: eq(project.id, projectId),
			columns: { isRestricted: true },
		}),
		db.query.accountMember.findMany({
			where: eq(accountMember.accountId, accountId),
			columns: { userId: true, role: true },
		}),
		db.query.projectMember.findMany({
			where: eq(projectMember.projectId, projectId),
			columns: { userId: true, role: true },
		}),
	]);
	const ids = new Set<string>();
	for (const m of members) {
		if (m.role === "owner" || m.role === "admin" || !p?.isRestricted) ids.add(m.userId);
	}
	for (const m of people) ids.add(m.userId);
	return [...ids];
}

/** When a person last marked a song's chat read (ms), or null if never. */
async function chatReadAt(songId: string, userId: string): Promise<number | null> {
	const row = await db.query.chatRead.findFirst({
		where: and(eq(chatRead.songId, songId), eq(chatRead.userId, userId)),
		columns: { readAt: true },
	});
	return row?.readAt.getTime() ?? null;
}

/** The chat as the song page loads it for one person: null for no one (a visitor), else the messages and their read mark. */
export async function songChat(songId: string, userId: string | null) {
	if (!userId) return null;
	const [messages, readAt] = await Promise.all([
		listChatMessages(songId, 0, userId),
		chatReadAt(songId, userId),
	]);
	return { messages, readAt };
}

/** A song's chat at a glance for the project page (docs/chat.md): how many messages, and how many by others the person has not seen. */
export async function chatSummaryOf(
	songIds: string[],
	userId: string,
): Promise<Map<string, { count: number; unread: number }>> {
	const out = new Map<string, { count: number; unread: number }>();
	if (songIds.length === 0) return out;
	const [messages, reads] = await Promise.all([
		db
			.select({
				songId: chatMessage.songId,
				userId: chatMessage.userId,
				createdAt: chatMessage.createdAt,
			})
			.from(chatMessage)
			.where(inArray(chatMessage.songId, songIds)),
		db
			.select({ songId: chatRead.songId, readAt: chatRead.readAt })
			.from(chatRead)
			.where(and(eq(chatRead.userId, userId), inArray(chatRead.songId, songIds))),
	]);
	const readAt = new Map(reads.map((r) => [r.songId, r.readAt.getTime()]));
	for (const m of messages) {
		const s = out.get(m.songId) ?? { count: 0, unread: 0 };
		s.count += 1;
		const mark = readAt.get(m.songId);
		if (m.userId !== userId && (mark === undefined || m.createdAt.getTime() > mark)) s.unread += 1;
		out.set(m.songId, s);
	}
	return out;
}

/** Marks a song's chat read now for a person; returns the mark (ms). */
export async function markChatRead(songId: string, userId: string): Promise<number> {
	const readAt = new Date();
	await db
		.insert(chatRead)
		.values({ songId, userId, readAt })
		.onConflictDoUpdate({ target: [chatRead.userId, chatRead.songId], set: { readAt } });
	return readAt.getTime();
}

// ---- project people ---------------------------------------------------------

/** The person's role on each project of the account they were added to (docs/auth.md). */
export async function projectRolesOf(
	accountId: string,
	userId: string,
): Promise<Record<string, ProjectRole>> {
	const rows = await db
		.select({ projectId: projectMember.projectId, role: projectMember.role })
		.from(projectMember)
		.innerJoin(project, eq(project.id, projectMember.projectId))
		.where(and(eq(project.accountId, accountId), eq(projectMember.userId, userId)));
	return Object.fromEntries(rows.map((r) => [r.projectId, r.role]));
}

export async function projectRoleOf(
	projectId: string,
	userId: string,
): Promise<ProjectRole | null> {
	const row = await db.query.projectMember.findFirst({
		where: and(eq(projectMember.projectId, projectId), eq(projectMember.userId, userId)),
		columns: { role: true },
	});
	return row?.role ?? null;
}

export async function projectRestricted(projectId: string): Promise<boolean> {
	const row = await db.query.project.findFirst({
		where: eq(project.id, projectId),
		columns: { isRestricted: true },
	});
	return row?.isRestricted ?? false;
}

/** Everyone added to the project, and the viewer invitations still open, for its settings. */
export async function listProjectPeople(accountId: string, projectId: string) {
	const owned = await db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.id, projectId)),
		columns: { id: true },
	});
	if (!owned) return { people: [], invitations: [] };
	const [people, invitations] = await Promise.all([
		db.query.projectMember.findMany({
			where: eq(projectMember.projectId, projectId),
			with: { user: { columns: { id: true, name: true, email: true } } },
			orderBy: [asc(projectMember.createdAt)],
		}),
		db.query.invitation.findMany({
			where: and(
				eq(invitation.projectId, projectId),
				isNull(invitation.acceptedAt),
				isNull(invitation.revokedAt),
			),
			orderBy: [desc(invitation.createdAt)],
			columns: { id: true, email: true, expiresAt: true, createdAt: true },
		}),
	]);
	return {
		people: people.map((m) => ({
			userId: m.userId,
			name: m.user.name,
			email: m.user.email,
			role: m.role,
			since: m.createdAt,
		})),
		invitations: invitations.filter((i) => i.expiresAt.getTime() > Date.now()),
	};
}

/** The account's members (for adding one to a restricted project). */
export function listAccountMembers(accountId: string) {
	return db.query.accountMember
		.findMany({
			where: eq(accountMember.accountId, accountId),
			with: { user: { columns: { id: true, name: true, email: true } } },
		})
		.then((rows) =>
			rows.map((m) => ({ userId: m.userId, name: m.user.name, email: m.user.email, role: m.role })),
		);
}

/** Adds a member of the account to the project (what a restricted project needs); owners and admins are on every project already. */
export async function addProjectMember(
	accountId: string,
	projectId: string,
	userId: string,
	addedBy: string,
) {
	const owned = await db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.id, projectId)),
		columns: { id: true },
	});
	if (!owned) return { ok: false as const, error: "Project not found." };
	const m = await db.query.accountMember.findFirst({
		where: and(eq(accountMember.accountId, accountId), eq(accountMember.userId, userId)),
	});
	if (!m) return { ok: false as const, error: "Not a member of this account." };
	if (m.role === "owner" || m.role === "admin")
		return { ok: false as const, error: "Owners and admins are on every project already." };
	const there = await db.query.projectMember.findFirst({
		where: and(eq(projectMember.projectId, projectId), eq(projectMember.userId, userId)),
	});
	if (there) {
		if (there.role === "member") return { ok: true as const, already: true };
		await db.update(projectMember).set({ role: "member" }).where(eq(projectMember.id, there.id));
		return { ok: true as const, already: false };
	}
	await db.insert(projectMember).values({ projectId, userId, role: "member", addedBy });
	return { ok: true as const, already: false };
}

export async function removeProjectPerson(accountId: string, projectId: string, userId: string) {
	const owned = await db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.id, projectId)),
		columns: { id: true },
	});
	if (!owned) return false;
	const [row] = await db
		.delete(projectMember)
		.where(and(eq(projectMember.projectId, projectId), eq(projectMember.userId, userId)))
		.returning({ id: projectMember.id });
	return !!row;
}

export async function setProjectRestricted(
	accountId: string,
	projectId: string,
	restricted: boolean,
) {
	const [row] = await db
		.update(project)
		.set({ isRestricted: restricted })
		.where(and(eq(project.accountId, accountId), eq(project.id, projectId)))
		.returning({ id: project.id });
	return !!row;
}

// ---- invitations ------------------------------------------------------------

/**
 * A fresh invitation for `email`: into the account with a role, or (with
 * `projectId`) to view one project from outside the account, which takes
 * no seat. The token is the link.
 */
type InvitationRow = typeof invitation.$inferSelect;
/** Into the account: the row, "member" for someone already in, "full" at the seat cap. */
export async function createInvitation(
	accountId: string,
	invitedBy: string,
	email: string,
	role: MemberRole,
): Promise<InvitationRow | "member" | "full">;
/** To view a project: the row as a viewer, "member" for someone already on it, null when the project is not the account's (a viewer takes no seat). */
export async function createInvitation(
	accountId: string,
	invitedBy: string,
	email: string,
	role: MemberRole | "viewer",
	projectId: string,
): Promise<InvitationRow | "member" | "full" | null>;
export async function createInvitation(
	accountId: string,
	invitedBy: string,
	email: string,
	role: MemberRole | "viewer",
	projectId: string | null = null,
): Promise<InvitationRow | "member" | "full" | null> {
	const address = email.trim().toLowerCase();
	if (projectId) {
		// The project must be this account's; a viewer takes no seat, so the seat cap is not consulted.
		const proj = await db.query.project.findFirst({
			where: and(eq(project.id, projectId), eq(project.accountId, accountId)),
			columns: { id: true },
		});
		if (!proj) return null;
		const people = await db.query.projectMember.findMany({
			where: eq(projectMember.projectId, projectId),
			with: { user: { columns: { email: true } } },
		});
		if (people.some((m) => m.user.email.toLowerCase() === address)) return "member" as const;
	} else {
		const members = await db.query.accountMember.findMany({
			where: eq(accountMember.accountId, accountId),
			with: { user: { columns: { email: true } } },
		});
		if (members.some((m) => m.user.email.toLowerCase() === address)) return "member" as const;
		if ((await memberHeadroom(accountId)).full) return "full" as const;
	}
	const [row] = await db
		.insert(invitation)
		.values({
			accountId,
			projectId,
			email: address,
			role: projectId ? "viewer" : role,
			token: nanoid(32),
			invitedBy,
			expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
		})
		.returning();
	return row;
}

/** Open invitations into the account, for its settings page (a project's viewer invitations list on the project). */
export function pendingInvitations(accountId: string) {
	return db.query.invitation.findMany({
		where: and(
			eq(invitation.accountId, accountId),
			isNull(invitation.projectId),
			isNull(invitation.acceptedAt),
			isNull(invitation.revokedAt),
		),
		orderBy: [desc(invitation.createdAt)],
		columns: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
	});
}

/**
 * The invitations waiting for a person, for their dashboard: sent to their
 * address, still open (not accepted, revoked or expired) and not to an
 * account they already belong to or a project they are already on. Newest
 * first, each with its account, its project (a viewer's) and who sent it.
 * Sign-in needs a verified address (docs/auth.md), so the address is theirs.
 */
export async function invitationsForUser(person: { id: string; email: string }) {
	const rows = await db.query.invitation.findMany({
		where: and(
			eq(invitation.email, person.email.toLowerCase()),
			isNull(invitation.acceptedAt),
			isNull(invitation.revokedAt),
		),
		orderBy: [desc(invitation.createdAt)],
		columns: {
			id: true,
			token: true,
			role: true,
			expiresAt: true,
			accountId: true,
			projectId: true,
		},
		with: {
			account: { columns: { name: true, slug: true } },
			project: { columns: { name: true } },
			inviter: { columns: { name: true } },
		},
	});
	const now = Date.now();
	const open = rows.filter((r) => r.expiresAt.getTime() > now);
	if (open.length === 0) return [];
	const [accounts, projects] = await Promise.all([
		db.query.accountMember.findMany({
			where: eq(accountMember.userId, person.id),
			columns: { accountId: true },
		}),
		db.query.projectMember.findMany({
			where: eq(projectMember.userId, person.id),
			columns: { projectId: true },
		}),
	]);
	const inAccount = new Set(accounts.map((m) => m.accountId));
	const onProject = new Set(projects.map((m) => m.projectId));
	return open
		.filter((r) => (r.projectId ? !onProject.has(r.projectId) : !inAccount.has(r.accountId)))
		.map(({ accountId: _accountId, projectId: _projectId, ...row }) => row);
}

export async function revokeInvitation(accountId: string, id: string) {
	const [row] = await db
		.update(invitation)
		.set({ revokedAt: new Date() })
		.where(
			and(
				eq(invitation.accountId, accountId),
				eq(invitation.id, id),
				isNull(invitation.acceptedAt),
			),
		)
		.returning({ id: invitation.id });
	return !!row;
}

/** The invitation behind a link, with its account, or why it cannot be used. */
export async function invitationByToken(token: string) {
	const row = await db.query.invitation.findFirst({
		where: eq(invitation.token, token),
		with: {
			account: { columns: { id: true, name: true, slug: true } },
			project: { columns: { id: true, name: true, slug: true } },
		},
	});
	if (!row) return { status: "missing" as const };
	if (row.acceptedAt) return { status: "accepted" as const, invitation: row };
	if (row.revokedAt) return { status: "revoked" as const, invitation: row };
	if (row.expiresAt.getTime() < Date.now()) return { status: "expired" as const, invitation: row };
	return { status: "open" as const, invitation: row };
}

/** Joins the account: the invitee's address must match the invitation's. */
export async function acceptInvitation(token: string, user: { id: string; email: string }) {
	const found = await invitationByToken(token);
	if (found.status !== "open") return found.status;
	const inv = found.invitation;
	if (inv.email !== user.email.toLowerCase()) return "mismatch" as const;
	if (inv.projectId) {
		// A project viewer: added to the project, not the account; no seat.
		const there = await db.query.projectMember.findFirst({
			where: and(eq(projectMember.projectId, inv.projectId), eq(projectMember.userId, user.id)),
		});
		if (!there) {
			await db.insert(projectMember).values({
				projectId: inv.projectId,
				userId: user.id,
				role: "viewer",
				addedBy: inv.invitedBy,
			});
		}
		await db.update(invitation).set({ acceptedAt: new Date() }).where(eq(invitation.id, inv.id));
		return {
			status: "joined" as const,
			account: inv.account,
			project: inv.project,
			invitedBy: inv.invitedBy,
		};
	}
	const existing = await db.query.accountMember.findFirst({
		where: and(eq(accountMember.accountId, inv.accountId), eq(accountMember.userId, user.id)),
	});
	if (!existing) {
		if ((await memberHeadroom(inv.accountId)).full) return "full" as const;
		await db
			.insert(accountMember)
			.values({ accountId: inv.accountId, userId: user.id, role: inv.role as MemberRole });
	}
	await db.update(invitation).set({ acceptedAt: new Date() }).where(eq(invitation.id, inv.id));
	return {
		status: "joined" as const,
		account: inv.account,
		project: null,
		invitedBy: inv.invitedBy,
	};
}

// ---- invite codes -----------------------------------------------------------

const newCode = customAlphabet(INVITE_CODE_ALPHABET, INVITE_CODE_LENGTH);

/** `accountId` null = a system code that only opens sign-up (no account to join). */
export async function createInviteCode(
	accountId: string | null,
	createdBy: string,
	opts: { role: InviteRole; note: string; maxUses: number | null; expiresDays: number },
) {
	const [row] = await db
		.insert(inviteCode)
		.values({
			accountId,
			code: newCode(),
			role: opts.role,
			note: opts.note,
			createdBy,
			maxUses: opts.maxUses,
			expiresAt: opts.expiresDays > 0 ? new Date(Date.now() + opts.expiresDays * 86_400_000) : null,
		})
		.returning();
	return row;
}

/** Every code the account has issued, newest first, with whether it still works. */
export async function listInviteCodes(accountId: string | null) {
	const rows = await db.query.inviteCode.findMany({
		where: accountId === null ? isNull(inviteCode.accountId) : eq(inviteCode.accountId, accountId),
		orderBy: [desc(inviteCode.createdAt)],
		with: { creator: { columns: { name: true } } },
	});
	return rows.map((r) => ({ ...r, state: inviteCodeState(r) }));
}

type InviteCodeRow = typeof inviteCode.$inferSelect;

function inviteCodeState(r: InviteCodeRow) {
	if (r.revokedAt) return "revoked" as const;
	if (r.expiresAt && r.expiresAt.getTime() < Date.now()) return "expired" as const;
	if (r.maxUses !== null && r.uses >= r.maxUses) return "used up" as const;
	return "open" as const;
}

export async function revokeInviteCode(accountId: string | null, id: string) {
	const [row] = await db
		.update(inviteCode)
		.set({ revokedAt: new Date() })
		.where(
			and(
				accountId === null ? isNull(inviteCode.accountId) : eq(inviteCode.accountId, accountId),
				eq(inviteCode.id, id),
			),
		)
		.returning({ id: inviteCode.id });
	return !!row;
}

/** The code someone typed (already normalized), with its account, or why it cannot be used. */
export async function inviteCodeByCode(code: string) {
	const row = await db.query.inviteCode.findFirst({
		where: eq(inviteCode.code, code),
		with: { account: { columns: { id: true, name: true, slug: true } } },
	});
	if (!row) return { status: "missing" as const };
	return { status: inviteCodeState(row), code: row };
}

/** Joins the code's account and counts the use. */
export async function redeemInviteCode(code: string, userId: string) {
	const found = await inviteCodeByCode(code);
	if (found.status !== "open") return found.status;
	const row = found.code;
	// A system code (no account) only opens sign-up; the personal workspace is made by auth.ts.
	if (row.accountId) {
		const existing = await db.query.accountMember.findFirst({
			where: and(eq(accountMember.accountId, row.accountId), eq(accountMember.userId, userId)),
		});
		if (!existing) {
			if ((await memberHeadroom(row.accountId)).full) return "full" as const;
			await db.insert(accountMember).values({ accountId: row.accountId, userId, role: row.role });
		}
	}
	await db
		.update(inviteCode)
		.set({ uses: sql`${inviteCode.uses} + 1` })
		.where(eq(inviteCode.id, row.id));
	return { status: "joined" as const, account: row.account };
}

// ---- system admin -----------------------------------------------------------

/** A user who was back this long after signing up has come back, even if they never made anything (a bandmate who listens). */
const CAME_BACK_MS = 24 * 60 * 60 * 1000;

/** Every account with its size, and every user, for /admin, each with its activity group (docs/auth.md, "Analytics"). */
export async function systemOverview(now = new Date()) {
	const work = await savedWork();
	const accounts = await db.query.account.findMany({
		orderBy: [asc(account.name)],
		with: { members: { with: { user: { columns: { name: true, email: true } } } } },
	});
	const counts = await db
		.select({ accountId: song.accountId, songs: sql<number>`count(*)` })
		.from(song)
		.groupBy(song.accountId);
	// every arrangement: the admin's storage totals count each file once, however many arrangements share it.
	const stemFiles = await distinctStemFiles(eq(stem.status, "ready"));
	const songsOf = new Map(counts.map((c) => [c.accountId, c.songs]));
	const bytesOf = new Map<string, number>();
	for (const f of stemFiles)
		bytesOf.set(f.accountId, (bytesOf.get(f.accountId) ?? 0) + Number(f.bytes ?? 0));
	const users = await db.query.user.findMany({
		orderBy: [asc(schema.user.name)],
		columns: {
			id: true,
			name: true,
			email: true,
			emailVerified: true,
			isActive: true,
			isSystemAdmin: true,
			isSuperAdmin: true,
			twoFactorEnabled: true,
			createdAt: true,
			dashboardSeenAt: true,
			lastActiveAt: true,
		},
	});
	// The newest session per user is their last sign-in (sessions are created at sign-in).
	const signIns = await db
		.select({
			userId: schema.session.userId,
			last: sql<number>`max(${schema.session.createdAt})`,
			refreshed: sql<number>`max(${schema.session.updatedAt})`,
		})
		.from(schema.session)
		.groupBy(schema.session.userId);
	const lastSignInOf = new Map(signIns.map((s) => [s.userId, new Date(Number(s.last))]));
	const refreshedOf = new Map(signIns.map((s) => [s.userId, new Date(Number(s.refreshed))]));
	// The stamp is new (migration 0130), so every older trace of a person counts as well.
	const lastActiveOf = new Map(
		users.map((u) => [
			u.id,
			latestDate(
				u.lastActiveAt,
				u.dashboardSeenAt,
				lastSignInOf.get(u.id),
				refreshedOf.get(u.id),
				work.byUser.get(u.id),
			),
		]),
	);
	const accountActivity = (a: (typeof accounts)[number]) => {
		const activated = work.byAccount.has(a.id);
		const lastActiveAt = latestDate(
			work.byAccount.get(a.id),
			...a.members
				.filter((m) => m.user.email !== SCREENSHOT_BOT_EMAIL)
				.map((m) => lastActiveOf.get(m.userId)),
		);
		return {
			activated,
			lastActiveAt,
			activity: activityGroup({ activated, createdAt: a.createdAt, lastActiveAt }, now),
		};
	};
	const userActivity = (u: (typeof users)[number]) => {
		const lastActiveAt = lastActiveOf.get(u.id) ?? null;
		const activated =
			work.byUser.has(u.id) ||
			(lastActiveAt !== null && lastActiveAt.getTime() - u.createdAt.getTime() >= CAME_BACK_MS);
		return {
			activated,
			lastActiveAt,
			// The bot is no one's user: in no group, so in no count.
			activity:
				u.email === SCREENSHOT_BOT_EMAIL
					? null
					: activityGroup({ activated, createdAt: u.createdAt, lastActiveAt }, now),
		};
	};
	const rolesOf = new Map<
		string,
		{ account: string; slug: string; role: string; isFounder: boolean }[]
	>();
	for (const a of accounts) {
		for (const m of a.members) {
			const list = rolesOf.get(m.userId) ?? [];
			list.push({ account: a.name, slug: a.slug, role: m.role, isFounder: a.isFounder });
			rolesOf.set(m.userId, list);
		}
	}
	return {
		accounts: accounts.map((a) => ({
			id: a.id,
			name: a.name,
			slug: a.slug,
			status: a.status,
			createdAt: a.createdAt,
			plan: a.plan,
			lifetimeFree: a.lifetimeFree,
			isFounder: a.isFounder,
			storageLimitBytes: a.storageLimitBytes,
			songs: songsOf.get(a.id) ?? 0,
			bytes: bytesOf.get(a.id) ?? 0,
			members: a.members.map((m) => ({ role: m.role, name: m.user.name, email: m.user.email })),
			...accountActivity(a),
		})),
		users: users.map((u) => ({
			...u,
			...userActivity(u),
			memberships: rolesOf.get(u.id) ?? [],
			lastSignInAt: lastSignInOf.get(u.id) ?? null,
		})),
	};
}

/**
 * Everything the operator wants to know about one user, for
 * /admin/users/[id]: identity and flags, how they sign in (providers, a
 * password, two-factor), their sessions (last sign-in, last seen, how many
 * still open, the newest one's client), their memberships, what they have
 * made across every account (ideas and takes, songs, projects, stems, doc
 * versions, AI requests, bug reports, invitations, share links, invite
 * codes), and their recent audit lines. Null when there is no such user.
 */
export async function userDetail(userId: string) {
	const u = await db.query.user.findFirst({ where: eq(schema.user.id, userId) });
	if (!u) return null;
	const now = Date.now();
	const [
		memberships,
		sessions,
		providers,
		twoFactorRow,
		ideas,
		takes,
		songs,
		projects,
		stems,
		docVersions,
		aiRequests,
		bugReports,
		invitations,
		shareLinks,
		inviteCodes,
		audit,
	] = await Promise.all([
		db.query.accountMember.findMany({
			where: eq(schema.accountMember.userId, userId),
			with: {
				account: { columns: { id: true, name: true, slug: true, status: true, isFounder: true } },
			},
		}),
		db.query.session.findMany({
			where: eq(schema.session.userId, userId),
			orderBy: [desc(schema.session.createdAt)],
			columns: {
				createdAt: true,
				updatedAt: true,
				expiresAt: true,
				ipAddress: true,
				userAgent: true,
			},
		}),
		db.query.authAccount.findMany({
			where: eq(schema.authAccount.userId, userId),
			columns: { providerId: true, password: true, createdAt: true },
		}),
		db.query.twoFactor.findFirst({
			where: eq(schema.twoFactor.userId, userId),
			columns: { userId: true },
		}),
		db
			.select({ n: sql<number>`count(*)` })
			.from(schema.idea)
			.where(eq(schema.idea.createdBy, userId)),
		db
			.select({
				n: sql<number>`count(*)`,
				bytes: sql<number | null>`sum(${schema.recording.sizeBytes})`,
				seconds: sql<number | null>`sum(${schema.recording.durationSeconds})`,
				last: sql<number | null>`max(${schema.recording.createdAt})`,
			})
			.from(schema.recording)
			.where(eq(schema.recording.recordedBy, userId)),
		db
			.select({ n: sql<number>`count(*)` })
			.from(schema.song)
			.where(eq(schema.song.createdBy, userId)),
		db
			.select({ n: sql<number>`count(*)` })
			.from(schema.project)
			.where(eq(schema.project.createdBy, userId)),
		db
			.select({
				n: sql<number>`count(*)`,
				bytes: sql<number | null>`sum(${schema.stem.sizeBytes})`,
				last: sql<number | null>`max(${schema.stem.createdAt})`,
			})
			.from(schema.stem)
			.where(eq(schema.stem.uploadedBy, userId)),
		db
			.select({
				n: sql<number>`count(*)`,
				last: sql<number | null>`max(${schema.songDocVersion.createdAt})`,
			})
			.from(schema.songDocVersion)
			.where(eq(schema.songDocVersion.createdBy, userId)),
		db
			.select({ n: sql<number>`count(*)` })
			.from(schema.aiRequest)
			.where(eq(schema.aiRequest.userId, userId)),
		db
			.select({ n: sql<number>`count(*)` })
			.from(schema.bugReport)
			.where(eq(schema.bugReport.userId, userId)),
		db
			.select({ n: sql<number>`count(*)` })
			.from(schema.invitation)
			.where(eq(schema.invitation.invitedBy, userId)),
		db
			.select({ n: sql<number>`count(*)` })
			.from(schema.shareLink)
			.where(eq(schema.shareLink.createdBy, userId)),
		db
			.select({ n: sql<number>`count(*)` })
			.from(schema.inviteCode)
			.where(eq(schema.inviteCode.createdBy, userId)),
		db.query.auditLog.findMany({
			where: eq(schema.auditLog.userId, userId),
			orderBy: [desc(schema.auditLog.createdAt)],
			limit: 25,
			with: { account: { columns: { name: true, slug: true } } },
		}),
	]);
	const n = (rows: { n: number }[]) => Number(rows[0]?.n ?? 0);
	const at = (v: number | null | undefined) => (v ? new Date(Number(v)) : null);
	const newest = sessions[0] ?? null;
	return {
		id: u.id,
		name: u.name,
		email: u.email,
		emailVerified: u.emailVerified,
		isActive: u.isActive,
		isSystemAdmin: u.isSystemAdmin,
		isSuperAdmin: u.isSuperAdmin,
		createdAt: u.createdAt,
		updatedAt: u.updatedAt,
		signIn: {
			providers: providers.map((p) => p.providerId),
			hasPassword: providers.some((p) => !!p.password),
			twoFactorEnabled: u.twoFactorEnabled,
			twoFactorEnrolled: !!twoFactorRow,
			lastSignInAt: newest?.createdAt ?? null,
			lastSeenAt: latestDate(u.lastActiveAt, ...sessions.map((s) => s.updatedAt)),
			openSessions: sessions.filter((s) => s.expiresAt.getTime() > now).length,
			totalSessions: sessions.length,
			lastClient: newest ? { ip: newest.ipAddress, userAgent: newest.userAgent } : null,
		},
		memberships: memberships.map((m) => ({
			role: m.role,
			account: m.account.name,
			slug: m.account.slug,
			status: m.account.status,
			isFounder: m.account.isFounder,
			since: m.createdAt,
		})),
		activity: {
			ideas: n(ideas),
			takes: n(takes),
			takeBytes: Number(takes[0]?.bytes ?? 0),
			takeSeconds: Number(takes[0]?.seconds ?? 0),
			lastTakeAt: at(takes[0]?.last),
			songs: n(songs),
			projects: n(projects),
			stems: n(stems),
			stemBytes: Number(stems[0]?.bytes ?? 0),
			lastStemAt: at(stems[0]?.last),
			docVersions: n(docVersions),
			lastDocAt: at(docVersions[0]?.last),
			aiRequests: n(aiRequests),
			bugReports: n(bugReports),
			invitations: n(invitations),
			shareLinks: n(shareLinks),
			inviteCodes: n(inviteCodes),
		},
		audit: audit.map((a) => ({
			id: a.id,
			action: a.action,
			account: a.account ? { name: a.account.name, slug: a.account.slug } : null,
			at: a.createdAt,
		})),
	};
}

// ---- bug reports ------------------------------------------------------------

export async function createBugReport(
	userId: string,
	input: {
		kind: ReportKind;
		title: string;
		body: string;
		pageUrl: string;
		userAgent: string;
		contactEmail: string;
	},
) {
	const flags = flagProfanity(`${input.title}\n${input.body}`);
	const [row] = await db
		.insert(bugReport)
		.values({ userId, ...input, contactEmail: input.contactEmail || null, flags: flags.join(",") })
		.returning();
	return row;
}

/** Shows a feature request on the public page (or hides it again). */
export async function setBugReportApproval(id: string, approved: boolean) {
	const [row] = await db
		.update(bugReport)
		.set({ approvedAt: approved ? new Date() : null })
		.where(eq(bugReport.id, id))
		.returning({ id: bugReport.id });
	return !!row;
}

/** Newest first, open ones before closed, with who reported each and the vote score. */
export async function listBugReports() {
	const rows = await db.query.bugReport.findMany({
		orderBy: [asc(bugReport.status), desc(bugReport.createdAt)],
		with: {
			reporter: { columns: { name: true, email: true } },
			votes: { columns: { value: true } },
		},
	});
	return rows
		.map(({ votes, ...r }) => ({ ...r, score: votes.reduce((n, v) => n + v.value, 0) }))
		.sort(byStatus);
}

/**
 * The report triage's scan (GET /api/triage/reports; docs/security.md "Report
 * triage"): the open bug reports and the open approved feature requests,
 * newest first, never who filed them. The query is shared with
 * `bun run reports:scan --db`.
 */
export async function listTriageReports() {
	const rows = await db.all<Record<string, unknown>>(sql.raw(TRIAGE_REPORTS_SQL));
	return triageScanOf(rows, Date.now());
}

/** Records, changes or withdraws (`none`) a user's thumbs on a request; null when the request is unknown. */
export async function voteOnBugReport(reportId: string, userId: string, vote: ReportVote) {
	const exists = await db.query.bugReport.findFirst({
		where: eq(bugReport.id, reportId),
		columns: { id: true },
	});
	if (!exists) return null;
	if (vote === "none") {
		await db
			.delete(bugReportVote)
			.where(and(eq(bugReportVote.reportId, reportId), eq(bugReportVote.userId, userId)));
	} else {
		const value = vote === "up" ? 1 : -1;
		await db
			.insert(bugReportVote)
			.values({ reportId, userId, value })
			.onConflictDoUpdate({
				target: [bugReportVote.reportId, bugReportVote.userId],
				set: { value, updatedAt: new Date() },
			});
	}
	const votes = await db.query.bugReportVote.findMany({
		where: eq(bugReportVote.reportId, reportId),
		columns: { value: true },
	});
	return tally(votes, vote);
}

function tally(votes: { value: number }[], mine: ReportVote) {
	const up = votes.filter((v) => v.value > 0).length;
	const down = votes.length - up;
	return { up, down, score: up - down, mine };
}

// ---- support requests (/support; src/lib/remote/support.remote.ts) ---------

/** A user by email with the active accounts they belong to, for the /support line-up. Null when unknown. */
export async function userAccountsByEmail(email: string) {
	const u = await db.query.user.findFirst({
		where: eq(schema.user.email, email),
		columns: { id: true, name: true, email: true, isActive: true },
		with: {
			memberships: {
				with: { account: { columns: { id: true, name: true, status: true } } },
			},
		},
	});
	if (!u) return null;
	return {
		id: u.id,
		name: u.name,
		email: u.email,
		isActive: u.isActive,
		accounts: u.memberships
			.filter((m) => m.account.status === "active")
			.map((m) => ({ id: m.account.id, name: m.account.name })),
	};
}

export async function createSupportRequest(input: {
	email: string;
	userId: string | null;
	accountId: string | null;
	message: string;
	verifiedBy: "signed-in" | "challenge";
	ipAddress: string;
	userAgent: string;
}) {
	const [row] = await db.insert(supportRequest).values(input).returning();
	return row;
}

export async function listSupportRequests() {
	const rows = await db.query.supportRequest.findMany({
		orderBy: [asc(supportRequest.status), desc(supportRequest.createdAt)],
		with: {
			sender: { columns: { name: true } },
			account: { columns: { name: true, slug: true } },
		},
	});
	return rows.sort(byStatus);
}

export async function setSupportRequestStatus(id: string, status: SupportStatus) {
	const [row] = await db
		.update(supportRequest)
		.set({ status, closedAt: status === "closed" ? new Date() : null })
		.where(eq(supportRequest.id, id))
		.returning({ id: supportRequest.id });
	return !!row;
}

export async function deleteSupportRequest(id: string) {
	const [row] = await db
		.delete(supportRequest)
		.where(eq(supportRequest.id, id))
		.returning({ id: supportRequest.id });
	return !!row;
}

/** Sets the status; returns the row's kind, title and contact email (for the "it shipped" email) or null when unknown. */
export async function setBugReportStatus(id: string, status: BugStatus) {
	const [row] = await db
		.update(bugReport)
		.set({ status, closedAt: status === "open" ? null : new Date() })
		.where(eq(bugReport.id, id))
		.returning({
			id: bugReport.id,
			kind: bugReport.kind,
			title: bugReport.title,
			contactEmail: bugReport.contactEmail,
		});
	return row ?? null;
}

/**
 * The report triage's one write (`POST /api/triage/reports`, docs/security.md
 * "Closing a report"): an open bug report set to `complete` or `closed`.
 * Only a row that is a bug and still open changes, so the token cannot
 * reopen a report, close one twice or touch a feature request; false then.
 * No signed-in admin did this, so each close leaves an audit line (/admin's
 * audit log), where a wrong one is seen and the report reopened.
 */
export async function closeBugReportByTriage(id: string, status: TriageCloseStatus) {
	const [row] = await db
		.update(bugReport)
		.set({ status, closedAt: new Date() })
		.where(and(eq(bugReport.id, id), eq(bugReport.kind, "bug"), eq(bugReport.status, "open")))
		.returning({ id: bugReport.id });
	if (!row) return false;
	await db.insert(auditLog).values({
		userId: null,
		accountId: null,
		action: `${TRIAGE_AUDIT_PREFIX} bug report ${id} ${status}`,
	});
	return true;
}

export async function setBugReportPriority(id: string, priority: ReportPriority | null) {
	const [row] = await db
		.update(bugReport)
		.set({ priority })
		.where(eq(bugReport.id, id))
		.returning({ id: bugReport.id });
	return !!row;
}

/** Saves the admin's response; returns the requester's address and the request's title for the email, or null. */
export async function respondToBugReport(id: string, response: string) {
	const [row] = await db
		.update(bugReport)
		.set({ response, respondedAt: response ? new Date() : null })
		.where(eq(bugReport.id, id))
		.returning({
			id: bugReport.id,
			title: bugReport.title,
			kind: bugReport.kind,
			userId: bugReport.userId,
			contactEmail: bugReport.contactEmail,
		});
	if (!row) return null;
	const reporter = row.userId
		? await db.query.user.findFirst({
				where: eq(schema.user.id, row.userId),
				columns: { email: true, name: true },
			})
		: null;
	return { title: row.title, kind: row.kind, contactEmail: row.contactEmail, reporter };
}

export async function deleteBugReport(id: string) {
	const row = await db.query.bugReport.findFirst({
		where: eq(bugReport.id, id),
		columns: { id: true },
	});
	if (!row) return false;
	await deleteBugReportRows([id]);
	return true;
}

/**
 * Feature requests as the public page shows them: approved ones, plus the
 * viewer's own while they wait (and all of them for an admin); no reporter,
 * each with its vote tally and the viewer's own thumbs; open ones by score
 * (then newest), then complete, then closed.
 */
export async function listFeatureRequestsPublic(userId: string | null, everything = false) {
	const rows = await db.query.bugReport.findMany({
		where: eq(bugReport.kind, "feature"),
		orderBy: [asc(bugReport.status), desc(bugReport.createdAt)],
		columns: {
			id: true,
			title: true,
			body: true,
			status: true,
			priority: true,
			response: true,
			respondedAt: true,
			createdAt: true,
			approvedAt: true,
			userId: true,
		},
		with: { votes: { columns: { value: true, userId: true } } },
	});
	return rows
		.filter((r) => everything || r.approvedAt || (userId && r.userId === userId))
		.map(({ votes, userId: reporterId, approvedAt, ...r }) => {
			const own = votes.find((v) => v.userId === userId);
			const mine: ReportVote = own ? (own.value > 0 ? "up" : "down") : "none";
			return {
				...r,
				approved: !!approvedAt,
				mine: !!userId && reporterId === userId,
				votes: tally(votes, mine),
			};
		})
		.sort(
			(a, b) =>
				byStatus(a, b) ||
				b.votes.score - a.votes.score ||
				b.createdAt.getTime() - a.createdAt.getTime(),
		);
}

/** Who hears about new bug reports. */
export async function systemAdminEmails() {
	const rows = await db.query.user.findMany({
		where: and(eq(schema.user.isSystemAdmin, true), eq(schema.user.isActive, true)),
		columns: { email: true },
	});
	return rows.map((r) => r.email);
}

// ---- passkeys ---------------------------------------------------------------

/** The user's registered passkeys for the Security page; the plugin itself adds and removes them. */
export function listPasskeys(userId: string) {
	return db.query.passkey.findMany({
		where: eq(schema.passkey.userId, userId),
		orderBy: [desc(schema.passkey.createdAt)],
		columns: { id: true, name: true, deviceType: true, backedUp: true, createdAt: true },
	});
}

// ---- user docs --------------------------------------------------------------

/** The documentation pages in reading order, without the markdown or the release notes (they have their own page, /releases). */
export function listUserDocs() {
	return db.query.userDoc.findMany({
		where: and(eq(userDoc.kind, "doc"), ne(userDoc.slug, RELEASES_DOC_SLUG)),
		orderBy: [asc(userDoc.sortOrder), asc(userDoc.title)],
		columns: { id: true, slug: true, title: true, sortOrder: true, version: true, updatedAt: true },
	});
}

/** The blog posts, newest first; drafts (unpublished) only when asked, for a system admin. */
export function listBlogPosts(includeDrafts = false) {
	return db.query.userDoc.findMany({
		where: includeDrafts
			? eq(userDoc.kind, "post")
			: and(eq(userDoc.kind, "post"), isNotNull(userDoc.publishedAt)),
		orderBy: [desc(userDoc.publishedAt), desc(userDoc.createdAt)],
		columns: {
			id: true,
			slug: true,
			title: true,
			markdown: true,
			publishedAt: true,
			version: true,
			updatedAt: true,
		},
		with: { editor: { columns: { name: true } } },
	});
}

export function getUserDoc(slug: string) {
	return db.query.userDoc.findFirst({
		where: eq(userDoc.slug, slug),
		with: { editor: { columns: { name: true } } },
	});
}

export async function createUserDoc(userId: string, title: string, kind: UserDocKind = "doc") {
	const taken = new Set((await db.select({ slug: userDoc.slug }).from(userDoc)).map((r) => r.slug));
	const [row] = await db
		.insert(userDoc)
		.values({ title, kind, slug: uniqueSlug(slugify(title) || kind, taken), updatedBy: userId })
		.returning();
	return row;
}

/** Title, address and order; for a post also whether it is published (the date is set once, on first publishing). */
export async function updateUserDocMeta(
	id: string,
	meta: { title: string; slug: string; sortOrder: number; published?: boolean },
) {
	const existing = await db.query.userDoc.findFirst({ where: eq(userDoc.id, id) });
	if (!existing) return { ok: false as const, error: "Page not found." };
	const clash = await db.query.userDoc.findFirst({ where: eq(userDoc.slug, meta.slug) });
	if (clash && clash.id !== id)
		return { ok: false as const, error: "Another page has that address." };
	const { published, ...rest } = meta;
	const publishedAt =
		existing.kind === "post"
			? published
				? (existing.publishedAt ?? new Date())
				: null
			: undefined;
	const [row] = await db
		.update(userDoc)
		.set({ ...rest, ...(publishedAt === undefined ? {} : { publishedAt }) })
		.where(eq(userDoc.id, id))
		.returning();
	return row ? { ok: true as const, doc: row } : { ok: false as const, error: "Page not found." };
}

/** Removes a page or post and its versions; returns what it was (the caller picks where to go). */
export async function deleteUserDoc(id: string) {
	const row = await db.query.userDoc.findFirst({
		where: eq(userDoc.id, id),
		columns: { id: true, kind: true },
	});
	if (!row) return null;
	await deleteUserDocRows([id]);
	return row;
}

/** Same rules as saveSongDoc: wipe guard, hash-gated versions, the newest DOC_VERSIONS_TO_KEEP kept. */
export async function saveUserDoc(
	id: string,
	userId: string,
	markdown: string,
	opts: { confirmEmpty?: boolean } = {},
): Promise<SaveDocResult> {
	const existing = await db.query.userDoc.findFirst({ where: eq(userDoc.id, id) });
	if (!existing) return { ok: false, error: "Page not found." };
	const next = markdown.replace(/\r\n/g, "\n");
	if (
		next.trim() === "" &&
		existing.markdown.trim().length > DOC_WIPE_GUARD_CHARS &&
		!opts.confirmEmpty
	) {
		return {
			ok: false,
			needsConfirm: true,
			error: "This would empty the page while it has content. Save again to confirm.",
		};
	}
	const contentHash = await hashMarkdown(next);
	if (contentHash === existing.contentHash) {
		return { ok: true, version: existing.version, changed: false };
	}
	const versionNumber = existing.version + 1;
	await db.insert(userDocVersion).values({
		docId: id,
		versionNumber,
		markdown: next,
		contentHash,
		createdBy: userId,
	});
	await db
		.update(userDoc)
		.set({ markdown: next, contentHash, version: versionNumber, updatedBy: userId })
		.where(eq(userDoc.id, id));
	const stale = await db
		.select({ id: userDocVersion.id })
		.from(userDocVersion)
		.where(eq(userDocVersion.docId, id))
		.orderBy(desc(userDocVersion.versionNumber))
		.limit(1000)
		.offset(DOC_VERSIONS_TO_KEEP);
	if (stale.length > 0) {
		await db.delete(userDocVersion).where(
			inArray(
				userDocVersion.id,
				stale.map((r) => r.id),
			),
		);
	}
	return { ok: true, version: versionNumber, changed: true };
}

/** Suspending signs the user out everywhere; reactivating just lifts the flag. */
export async function setUserActive(id: string, active: boolean) {
	const [row] = await db
		.update(schema.user)
		.set({ isActive: active })
		.where(eq(schema.user.id, id))
		.returning({ id: schema.user.id });
	if (row && !active) await db.delete(schema.session).where(eq(schema.session.userId, id));
	return !!row;
}

/**
 * Removes the user (sessions, sign-in methods, memberships and comments go
 * with them). An account they were the last member of is deleted too when
 * it holds no projects; one with content is kept, member-less, so nothing
 * with stems disappears by accident.
 */
export async function deleteUser(id: string) {
	const memberships = await db.query.accountMember.findMany({
		where: eq(accountMember.userId, id),
		columns: { accountId: true },
	});
	const exists = await db.query.user.findFirst({
		where: eq(schema.user.id, id),
		columns: { id: true },
	});
	if (!exists) return null;
	// The files on their chat messages and their unsent ones (docs/chat.md, "Attachments") go with the rows.
	const chatFiles = await chatAttachmentBlobs(await userChatAttachments(id));
	await deleteUserRows(id);
	if (chatFiles.length > 0) await deleteBlobs(chatFiles);
	let accountsRemoved = 0;
	for (const { accountId } of memberships) {
		const left = await db.query.accountMember.findFirst({
			where: eq(accountMember.accountId, accountId),
		});
		if (left) continue;
		const content = await db.query.project.findFirst({ where: eq(project.accountId, accountId) });
		if (content) continue;
		await deleteAccountRows(accountId);
		accountsRemoved += 1;
	}
	return { accountsRemoved };
}

// ---- privacy and share links ------------------------------------------------

export async function setProjectPrivacy(accountId: string, id: string, isPrivate: boolean) {
	const [row] = await db
		.update(project)
		.set({ isPrivate })
		.where(and(eq(project.accountId, accountId), eq(project.id, id)))
		.returning({ id: project.id });
	return !!row;
}

export async function setSongPrivacy(accountId: string, id: string, isPrivate: boolean) {
	const [row] = await db
		.update(song)
		.set({ isPrivate })
		.where(and(eq(song.accountId, accountId), eq(song.id, id)))
		.returning({ id: song.id });
	return !!row;
}

export async function createShareLink(
	accountId: string,
	createdBy: string,
	target: {
		songId?: string;
		projectId?: string;
		mixId?: string;
		demoId?: string;
		recordingId?: string;
		sessionId?: string;
		setListId?: string;
	},
	opts: { note: string; maxUses: number | null; expiresDays: number },
) {
	const [row] = await db
		.insert(shareLink)
		.values({
			accountId,
			songId: target.songId ?? null,
			projectId: target.projectId ?? null,
			mixId: target.mixId ?? null,
			demoId: target.demoId ?? null,
			recordingId: target.recordingId ?? null,
			sessionId: target.sessionId ?? null,
			setListId: target.setListId ?? null,
			code: newCode(),
			note: opts.note,
			createdBy,
			maxUses: opts.maxUses,
			expiresAt: opts.expiresDays > 0 ? new Date(Date.now() + opts.expiresDays * 86_400_000) : null,
		})
		.returning();
	return row;
}

type ShareLinkRow = typeof shareLink.$inferSelect;

function shareLinkState(r: ShareLinkRow) {
	if (r.revokedAt) return "revoked" as const;
	if (r.expiresAt && r.expiresAt.getTime() < Date.now()) return "expired" as const;
	if (r.maxUses !== null && r.uses >= r.maxUses) return "used up" as const;
	return "open" as const;
}

type ShareLinkTarget =
	| { songId: string }
	| { projectId: string }
	| { recordingId: string }
	| { sessionId: string }
	| { setListId: string };

function shareLinkWhere(target: ShareLinkTarget) {
	if ("songId" in target) return eq(shareLink.songId, target.songId);
	if ("recordingId" in target) return eq(shareLink.recordingId, target.recordingId);
	if ("sessionId" in target) return eq(shareLink.sessionId, target.sessionId);
	if ("setListId" in target) return eq(shareLink.setListId, target.setListId);
	return eq(shareLink.projectId, target.projectId);
}

/** The links made for one song, one project, one session, one session recording or one set list, newest first, with whether each still works. */
export async function listShareLinks(target: ShareLinkTarget) {
	const rows = await db.query.shareLink.findMany({
		where: shareLinkWhere(target),
		orderBy: [desc(shareLink.createdAt)],
		with: { creator: { columns: { name: true } } },
	});
	return rows.map((r) => ({ ...r, state: shareLinkState(r) }));
}

/** Every link made for the account's session recordings (the Sessions page keys them by recording), newest first. */
export async function listRecordingShareLinks(accountId: string) {
	const rows = await db.query.shareLink.findMany({
		where: and(eq(shareLink.accountId, accountId), isNotNull(shareLink.recordingId)),
		orderBy: [desc(shareLink.createdAt)],
		with: { creator: { columns: { name: true } } },
	});
	return rows.map((r) => ({
		...r,
		recordingId: r.recordingId as string,
		state: shareLinkState(r),
	}));
}

/** Every link the account has handed out, newest first, with what each opens and whether it still works (the Viewing links page, /[account]/links). */
export async function listAccountShareLinks(
	accountId: string,
	accountSlug: string,
): Promise<AccountShareLink[]> {
	const rows = await db.query.shareLink.findMany({
		where: eq(shareLink.accountId, accountId),
		orderBy: [desc(shareLink.createdAt)],
		with: {
			creator: { columns: { name: true } },
			song: {
				columns: { title: true, slug: true },
				with: { project: { columns: { name: true, slug: true } } },
			},
			project: { columns: { name: true, slug: true } },
			recording: { columns: { id: true, title: true } },
			session: { columns: { id: true, name: true, place: true, kind: true, startsOn: true } },
			setList: { columns: { id: true, title: true } },
		},
	});
	return rows.map((r) => ({ ...accountShareLinkOf(r, accountSlug), state: shareLinkState(r) }));
}

/** Every link made for the account's sessions as a whole (the Sessions page keys them by session), newest first. */
export async function listSessionShareLinks(accountId: string) {
	const rows = await db.query.shareLink.findMany({
		where: and(eq(shareLink.accountId, accountId), isNotNull(shareLink.sessionId)),
		orderBy: [desc(shareLink.createdAt)],
		with: { creator: { columns: { name: true } } },
	});
	return rows.map((r) => ({
		...r,
		sessionId: r.sessionId as string,
		state: shareLinkState(r),
	}));
}

export async function revokeShareLink(accountId: string, id: string) {
	const [row] = await db
		.update(shareLink)
		.set({ revokedAt: new Date() })
		.where(and(eq(shareLink.accountId, accountId), eq(shareLink.id, id)))
		.returning({ id: shareLink.id });
	return !!row;
}

/** Which of the codes a visitor carries are open, and what each opens. */
export async function openShareLinks(codes: string[]): Promise<ShareGrant[]> {
	if (codes.length === 0) return [];
	const rows = await db.query.shareLink.findMany({ where: inArray(shareLink.code, codes) });
	return rows
		.filter((r) => shareLinkState(r) === "open")
		.map((r) => ({
			code: r.code,
			projectId: r.projectId,
			songId: r.songId,
			recordingId: r.recordingId,
			sessionId: r.sessionId,
			setListId: r.setListId,
		}));
}

/** The current page of a song, a project or an account by id (`/go/<kind>/<id>`, src/lib/utils/permalink.ts), or null. */
export async function permalinkTarget(kind: PermalinkKind, id: string): Promise<string | null> {
	if (kind === "song") {
		const s = await db.query.song.findFirst({
			where: eq(song.id, id),
			columns: { slug: true },
			with: {
				project: { columns: { slug: true }, with: { account: { columns: { slug: true } } } },
			},
		});
		return s ? `/${s.project.account.slug}/projects/${s.project.slug}/${s.slug}` : null;
	}
	if (kind === "project") {
		const p = await db.query.project.findFirst({
			where: eq(project.id, id),
			columns: { slug: true },
			with: { account: { columns: { slug: true } } },
		});
		return p ? `/${p.account.slug}/projects/${p.slug}` : null;
	}
	const a = await db.query.account.findFirst({
		where: eq(account.id, id),
		columns: { slug: true },
	});
	return a ? `/${a.slug}` : null;
}

/** A session recording's own page, or a whole session's (docs/uploads-and-blob.md, "Sessions"), under the account. */
async function sessionShareTarget(link: {
	recordingId: string | null;
	sessionId: string | null;
}): Promise<string | null> {
	if (link.recordingId) {
		const r = await db.query.sessionRecording.findFirst({
			where: eq(sessionRecording.id, link.recordingId),
			columns: { id: true },
			with: { account: { columns: { slug: true } } },
		});
		return r ? `/${r.account.slug}/sessions/r/${r.id}` : null;
	}
	if (!link.sessionId) return null;
	const s = await db.query.recordingSession.findFirst({
		where: eq(recordingSession.id, link.sessionId),
		columns: { id: true },
		with: { account: { columns: { slug: true } } },
	});
	return s ? `/${s.account.slug}/sessions/s/${s.id}` : null;
}

/** A song's link aimed at a mix (docs/mixes.md) or a demo recording opens that one's own page under the song's address. */
function aimedSongPath(path: string, link: { mixId: string | null; demoId: string | null }) {
	if (link.mixId) return `${path}/mixes/${link.mixId}`;
	if (link.demoId) return `${path}/demos/${link.demoId}`;
	return path;
}

/** The page a share link opens (`/s/<code>`): the song's or the project's current address, a mix's or a demo's page (docs/mixes.md), a session's or a session recording's, a set list's show view (docs/band-plan.md); null when no such code. */
export async function shareLinkTarget(code: string): Promise<string | null> {
	const link = await db.query.shareLink.findFirst({
		where: eq(shareLink.code, code),
		columns: {
			songId: true,
			projectId: true,
			mixId: true,
			demoId: true,
			recordingId: true,
			sessionId: true,
			setListId: true,
		},
	});
	if (!link) return null;
	if (link.recordingId || link.sessionId) return sessionShareTarget(link);
	if (link.setListId) {
		const l = await db.query.setList.findFirst({
			where: eq(setList.id, link.setListId),
			columns: { id: true },
			with: { account: { columns: { slug: true } } },
		});
		return l ? `/${l.account.slug}/set-lists/${l.id}/show` : null;
	}
	if (link.songId) {
		const s = await db.query.song.findFirst({
			where: eq(song.id, link.songId),
			columns: { slug: true },
			with: {
				project: { columns: { slug: true }, with: { account: { columns: { slug: true } } } },
			},
		});
		if (!s) return null;
		const path = `/${s.project.account.slug}/projects/${s.project.slug}/${s.slug}`;
		return aimedSongPath(path, link);
	}
	if (link.projectId) {
		const p = await db.query.project.findFirst({
			where: eq(project.id, link.projectId),
			columns: { slug: true },
			with: { account: { columns: { slug: true } } },
		});
		return p ? `/${p.account.slug}/projects/${p.slug}` : null;
	}
	return null;
}

/** A visitor arrived with the code: count the use. */
export async function useShareLink(code: string) {
	await db
		.update(shareLink)
		.set({ uses: sql`${shareLink.uses} + 1` })
		.where(eq(shareLink.code, code));
}

export async function setAccountStatus(id: string, status: AccountStatus) {
	const [row] = await db
		.update(account)
		.set({ status })
		.where(eq(account.id, id))
		.returning({ id: account.id });
	return !!row;
}

/** Removes the account and everything in it, files included (stems, renditions, MIDI, demos, mixes). */
export async function deleteAccount(id: string) {
	// every arrangement: every row's files go with the account.
	const stems = await db.select(STEM_FILES).from(stem).where(eq(stem.accountId, id));
	const demos = await db
		.select({ url: demo.url, playbackUrl: demo.playbackUrl })
		.from(demo)
		.where(eq(demo.accountId, id));
	const mixes = await db.select({ mixUrl: song.mixUrl }).from(song).where(eq(song.accountId, id));
	const pictures = [
		...(await db
			.select({ imageUrl: project.imageUrl })
			.from(project)
			.where(eq(project.accountId, id))),
		...(await db
			.select({ imageUrl: artist.imageUrl })
			.from(artist)
			.where(eq(artist.accountId, id))),
		...(await db.select({ imageUrl: account.imageUrl }).from(account).where(eq(account.id, id))),
	].map((r) => r.imageUrl ?? "");
	const recordings = await db
		.select({ url: recording.url, playbackUrl: recording.playbackUrl })
		.from(recording)
		.where(eq(recording.accountId, id));
	const samples = await db
		.select({ url: drumSample.url })
		.from(drumSample)
		.where(eq(drumSample.accountId, id));
	const sessions = await db
		.select({ url: sessionRecording.url, playbackUrl: sessionRecording.playbackUrl })
		.from(sessionRecording)
		.where(eq(sessionRecording.accountId, id));
	const eventFiles = await db
		.select({ url: eventFile.url, thumbnailUrl: eventFile.thumbnailUrl })
		.from(eventFile)
		.where(eq(eventFile.accountId, id));
	const chatFiles = await chatAttachmentBlobs(eq(chatAttachment.accountId, id));
	await deleteBlobs([
		...chatFiles,
		...stems.flatMap(stemFileUrls),
		...demos.flatMap((d) => [d.url, d.playbackUrl ?? ""]),
		...sessions.flatMap((r) => [r.url, r.playbackUrl ?? ""]),
		...recordings.flatMap((r) => [r.url, r.playbackUrl ?? ""]),
		...samples.map((smp) => smp.url),
		...eventFiles.flatMap((f) => [f.url, f.thumbnailUrl ?? ""]),
		...mixes.map((m) => m.mixUrl ?? ""),
		...pictures,
	]);
	const exists = await db.query.account.findFirst({
		where: eq(account.id, id),
		columns: { id: true },
	});
	if (!exists) return false;
	await deleteAccountRows(id);
	return true;
}

/** A new account with the user as its owner; the slug comes from the name and is made unique. */
export async function createOwnedAccount(userId: string, name: string) {
	const base = slugify(name) || "account";
	const taken = new Set((await db.select({ slug: account.slug }).from(account)).map((r) => r.slug));
	// Addresses accounts used to have stay reserved for them.
	const reserved = new Set(await aliasedAccountSlugs());
	let slug = base;
	for (let n = 2; taken.has(slug) || reserved.has(slug); n++) slug = `${base.slice(0, 60)}-${n}`;
	// The first FOUNDER_SEATS accounts ever created are founders (docs/billing.md).
	const isFounder = taken.size < FOUNDER_SEATS;
	const [row] = await db.insert(account).values({ name, slug, isFounder }).returning();
	await db.insert(accountMember).values({ accountId: row.id, userId, role: "owner" });
	return row;
}

/** Founder status for every account the user owns (the users page on /admin); returns how many changed. */
export async function setUserFounder(userId: string, isFounder: boolean) {
	const owned = await db
		.select({ accountId: accountMember.accountId })
		.from(accountMember)
		.where(and(eq(accountMember.userId, userId), eq(accountMember.role, "owner")));
	if (owned.length === 0) return 0;
	await db
		.update(account)
		.set({ isFounder })
		.where(
			inArray(
				account.id,
				owned.map((o) => o.accountId),
			),
		);
	return owned.length;
}

/** Founder status, granted or revoked by a super admin from /admin. */
export async function setAccountFounder(id: string, isFounder: boolean) {
	const [row] = await db
		.update(account)
		.set({ isFounder })
		.where(eq(account.id, id))
		.returning({ id: account.id });
	return !!row;
}

// ---- memberships ------------------------------------------------------------

/** Every account the user belongs to, with their role and the account's size, for /accounts. */
export async function accountsOf(userId: string) {
	const rows = await db.query.accountMember.findMany({
		where: eq(accountMember.userId, userId),
		with: {
			account: {
				columns: {
					id: true,
					name: true,
					slug: true,
					status: true,
					createdAt: true,
					plan: true,
					lifetimeFree: true,
					isFounder: true,
				},
			},
		},
	});
	const counts = await db
		.select({ accountId: project.accountId, n: sql<number>`count(*)` })
		.from(project)
		.where(eq(project.status, "active"))
		.groupBy(project.accountId);
	const projectsOf = new Map(counts.map((c) => [c.accountId, c.n]));
	const owners = await db
		.select({ accountId: accountMember.accountId, n: sql<number>`count(*)` })
		.from(accountMember)
		.where(eq(accountMember.role, "owner"))
		.groupBy(accountMember.accountId);
	const ownersOf = new Map(owners.map((o) => [o.accountId, o.n]));
	return rows
		.map((m) => ({
			accountId: m.accountId,
			name: m.account.name,
			slug: m.account.slug,
			status: m.account.status,
			plan: m.account.plan,
			lifetimeFree: m.account.lifetimeFree,
			isFounder: m.account.isFounder,
			role: m.role,
			projects: projectsOf.get(m.accountId) ?? 0,
			/** An owner may leave only when another owner remains. */
			canLeave: m.role !== "owner" || (ownersOf.get(m.accountId) ?? 0) > 1,
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
}

async function ownerCount(accountId: string) {
	const [row] = await db
		.select({ n: sql<number>`count(*)` })
		.from(accountMember)
		.where(and(eq(accountMember.accountId, accountId), eq(accountMember.role, "owner")));
	return row?.n ?? 0;
}

/** Ends a membership; the last owner cannot go. */
export async function removeMembership(accountId: string, userId: string) {
	const m = await db.query.accountMember.findFirst({
		where: and(eq(accountMember.accountId, accountId), eq(accountMember.userId, userId)),
	});
	if (!m) return { ok: false as const, error: "Not a member." };
	if (m.role === "owner" && (await ownerCount(accountId)) <= 1) {
		return {
			ok: false as const,
			error: "The last owner cannot leave. Make someone else an owner first.",
		};
	}
	await db.delete(accountMember).where(eq(accountMember.id, m.id));
	return { ok: true as const, role: m.role };
}

/** Changes a member's role; the last owner cannot be demoted. */
export async function setMemberRole(accountId: string, userId: string, role: MemberRole) {
	const m = await db.query.accountMember.findFirst({
		where: and(eq(accountMember.accountId, accountId), eq(accountMember.userId, userId)),
	});
	if (!m) return { ok: false as const, error: "Not a member." };
	if (m.role === "owner" && role !== "owner" && (await ownerCount(accountId)) <= 1) {
		return {
			ok: false as const,
			error: "The last owner cannot be demoted. Make someone else an owner first.",
		};
	}
	await db.update(accountMember).set({ role }).where(eq(accountMember.id, m.id));
	return { ok: true as const, previous: m.role };
}

/** The pathname a stem, its MIDI file or a demo was reserved at, so the URL the browser reports can be checked. */
export async function reservedPathname(
	accountId: string,
	kind:
		| "stem"
		| "midi"
		| "demo"
		| "mix"
		| "recording"
		| "recording-stem"
		| "file"
		| "notation"
		| "session",
	id: string,
): Promise<string | null> {
	if (kind === "session") {
		const r = await db.query.sessionRecording.findFirst({
			where: and(eq(sessionRecording.accountId, accountId), eq(sessionRecording.id, id)),
			columns: { pathname: true },
		});
		return r?.pathname ?? null;
	}
	if (kind === "mix") {
		const r = await db.query.songMix.findFirst({
			where: and(eq(songMix.accountId, accountId), eq(songMix.id, id)),
			columns: { pathname: true },
		});
		return r?.pathname ?? null;
	}
	if (kind === "notation") {
		const r = await db.query.songNotation.findFirst({
			where: and(eq(songNotation.accountId, accountId), eq(songNotation.id, id)),
			columns: { pathname: true },
		});
		return r?.pathname ?? null;
	}
	if (kind === "file") {
		const r = await db.query.songFile.findFirst({
			where: and(eq(songFile.accountId, accountId), eq(songFile.id, id)),
			columns: { pathname: true },
		});
		return r?.pathname ?? null;
	}
	if (kind === "recording-stem") {
		const r = await db.query.recordingStem.findFirst({
			where: and(eq(recordingStem.accountId, accountId), eq(recordingStem.id, id)),
			columns: { pathname: true },
		});
		return r?.pathname ?? null;
	}
	if (kind === "recording") {
		const r = await db.query.recording.findFirst({
			where: and(eq(recording.accountId, accountId), eq(recording.id, id)),
			columns: { pathname: true },
		});
		return r?.pathname ?? null;
	}
	if (kind === "demo") {
		const d = await db.query.demo.findFirst({
			where: and(eq(demo.accountId, accountId), eq(demo.id, id)),
			columns: { pathname: true },
		});
		return d?.pathname ?? null;
	}
	const st = await db.query.stem.findFirst({
		where: and(eq(stem.accountId, accountId), eq(stem.id, id)),
		columns: { pathname: true, midiPathname: true },
	});
	if (!st) return null;
	return kind === "midi" ? st.midiPathname : st.pathname;
}

// ---- audit log --------------------------------------------------------------

/** One audit line; `accountId` is null when the action is not in an account (a super admin viewing another user's dashboard). */
export async function logAudit(entry: {
	userId: string;
	accountId: string | null;
	action: string;
}) {
	await db.insert(auditLog).values(entry);
}

/** The latest acting-owner uses, newest first, for /admin. */
export function listAuditLog(limit = 50) {
	return db.query.auditLog.findMany({
		orderBy: [desc(auditLog.createdAt)],
		limit,
		with: { user: { columns: { name: true } }, account: { columns: { name: true, slug: true } } },
	});
}

/** A song by id within its account: title, changes, sections, start marker and chart. */
export function getSongById(accountId: string, songId: string) {
	return db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: {
			id: true,
			title: true,
			changes: true,
			sections: true,
			startAt: true,
			chartMarkdown: true,
			noAi: true,
		},
		with: { project: { columns: { noAi: true } } },
	});
}

/** Up to two other songs of the account with a chart and sections, as style examples for an AI draft. */
/**
 * The section names the account's other songs use, most common first
 * ("Verse", "Chorus", "Solo", "Tag"…), as the vocabulary the sections
 * detector is told to prefer (docs/audio-engine.md, "Detect sections").
 */
export async function sectionVocabulary(
	accountId: string,
	excludeSongId: string,
): Promise<string[]> {
	const rows = await db.query.song.findMany({
		where: eq(song.accountId, accountId),
		columns: { id: true, sections: true },
	});
	const counts = new Map<string, number>();
	for (const r of rows) {
		if (r.id === excludeSongId) continue;
		for (const s of r.sections) {
			const name = s.name.trim();
			if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
		}
	}
	return [...counts.entries()]
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.map(([n]) => n);
}

export async function chartExamples(accountId: string, excludeSongId: string) {
	const rows = await db.query.song.findMany({
		where: and(eq(song.accountId, accountId), eq(song.status, "active")),
		columns: { id: true, title: true, chartMarkdown: true, sections: true, changes: true },
	});
	return rows
		.filter(
			(r) => r.id !== excludeSongId && r.chartMarkdown.trim().length > 80 && r.sections.length > 0,
		)
		.slice(0, 2)
		.map((r) => ({
			title: r.title,
			sections: r.sections,
			changes: r.changes,
			chart: r.chartMarkdown.slice(0, 3000),
		}));
}

// ---- no AI, and transcribed notes ------------------------------------------

export async function setProjectNoAi(accountId: string, id: string, noAi: boolean) {
	const [row] = await db
		.update(project)
		.set({ noAi })
		.where(and(eq(project.accountId, accountId), eq(project.id, id)))
		.returning({ id: project.id });
	return !!row;
}

export async function setSongNoAi(accountId: string, id: string, noAi: boolean) {
	const [row] = await db
		.update(song)
		.set({ noAi })
		.where(and(eq(song.accountId, accountId), eq(song.id, id)))
		.returning({ id: song.id });
	return !!row;
}

/** The stage set in settings (docs/mixes.md, "Phase 2"), or null to read it from the song; finished follows it. */
export async function setSongStage(accountId: string, id: string, stage: SongStage | null) {
	const [row] = await db
		.update(song)
		.set({ stage, isFinished: stage === "finished" })
		.where(and(eq(song.accountId, accountId), eq(song.id, id)))
		.returning({ id: song.id });
	return !!row;
}

/** What the transcription job needs: flags, stems with their files, progress so far. */
export function songForNotes(songId: string) {
	return db.query.song.findFirst({
		where: eq(song.id, songId),
		columns: { id: true, noAi: true, notesKey: true, notesDoneSeconds: true, notesStartedAt: true },
		with: {
			project: { columns: { noAi: true } },
			stems: {
				where: mainStems,
				columns: {
					id: true,
					status: true,
					url: true,
					sizeBytes: true,
					playbackStatus: true,
					playbackUrl: true,
					gain: true,
					durationSeconds: true,
				},
			},
		},
	});
}

/**
 * Marks the job started (a stale claim is taken over) and records which stems
 * it is transcribing, so a later run with the same stems carries on where
 * this one stopped; `fresh` (the stems changed) wipes what was there.
 */
export async function claimSongNotes(songId: string, key: string, fresh: boolean) {
	const now = Date.now();
	const rows = await db
		.update(song)
		.set({
			notesStartedAt: new Date(now),
			notesKey: key,
			...(fresh ? { notesJson: [], notesDoneSeconds: 0 } : {}),
		})
		.where(
			and(
				eq(song.id, songId),
				sql`(${song.notesStartedAt} is null or ${song.notesStartedAt} < ${now - NOTES_STALE_MS})`,
			),
		)
		.returning({ id: song.id });
	return rows.length > 0;
}

/** Appends a segment's notes; a compare-and-set on the progress so two writers can never interleave. */
export async function appendSongNotes(songId: string, notes: Note[], doneSeconds: number) {
	for (let attempt = 0; attempt < 3; attempt++) {
		const row = await db.query.song.findFirst({
			where: eq(song.id, songId),
			columns: { notesJson: true, notesDoneSeconds: true },
		});
		if (!row) return;
		const rows = await db
			.update(song)
			.set({ notesJson: [...(row.notesJson ?? []), ...notes], notesDoneSeconds: doneSeconds })
			.where(and(eq(song.id, songId), eq(song.notesDoneSeconds, row.notesDoneSeconds)))
			.returning({ id: song.id });
		if (rows.length > 0) return;
	}
	throw new Error("could not append notes: another writer kept changing the song");
}

export async function finishSongNotes(songId: string) {
	await db.update(song).set({ notesStartedAt: null }).where(eq(song.id, songId));
}

export async function releaseSongNotes(songId: string) {
	await db.update(song).set({ notesStartedAt: null }).where(eq(song.id, songId));
}

// ---- the chord model (src/lib/server/chords.ts) -----------------------------

/** What a chords run needs: the mix to read and the run's state. */
export function songForChords(songId: string) {
	return db.query.song.findFirst({
		where: eq(song.id, songId),
		columns: {
			id: true,
			noAi: true,
			mixUrl: true,
			mixKey: true,
			chordsKey: true,
			beatsKey: true,
			chordsStartedAt: true,
		},
		with: { project: { columns: { noAi: true } } },
	});
}

/** Marks the run started (a stale claim is taken over); the key is written with the result. */
export async function claimSongChords(songId: string) {
	const now = Date.now();
	const rows = await db
		.update(song)
		.set({ chordsStartedAt: new Date(now) })
		.where(
			and(
				eq(song.id, songId),
				sql`(${song.chordsStartedAt} is null or ${song.chordsStartedAt} < ${now - CHORDS_STALE_MS})`,
			),
		)
		.returning({ id: song.id });
	return rows.length > 0;
}

/** The run's result for the mix `key`, and the claim cleared. */
export async function setSongChords(
	songId: string,
	key: string,
	runs: ChordminiRuns,
	beats: BeatThisBeats,
) {
	await db
		.update(song)
		.set({
			chordsJson: runs,
			chordsKey: key,
			beatsJson: beats,
			beatsKey: key,
			chordsStartedAt: null,
		})
		.where(eq(song.id, songId));
}

/** What the key step reads (src/lib/server/chordsKey.ts): the runs with their mix, the song's changes, and what the app itself set of them. */
export function songForChordsKey(songId: string) {
	return db.query.song.findFirst({
		where: eq(song.id, songId),
		columns: {
			id: true,
			accountId: true,
			noAi: true,
			changes: true,
			keySet: true,
			keyChords: true,
			chordsJson: true,
			chordsKey: true,
			mixKey: true,
		},
		with: { project: { columns: { noAi: true } } },
	});
}

/** Keeps the key as the chords give it (docs/audio-engine.md, "The key from the chords"). */
export async function setSongKeyChords(songId: string, read: ChordsKey) {
	await db.update(song).set({ keyChords: read }).where(eq(song.id, songId));
}

/**
 * The chords' key in place of the key the app set before: `to` and what
 * the app has now set, written only while the song's changes are still
 * `from`, the ones the replacement was decided against (a member's edit
 * made meanwhile wins). False when nothing was written.
 */
export async function replaceSongKey(
	songId: string,
	from: SongChange[],
	to: SongChange[],
	keySet: KeySetByApp,
): Promise<boolean> {
	const rows = await db
		.update(song)
		.set({ changes: to, keySet })
		.where(and(eq(song.id, songId), eq(song.changes, from)))
		.returning({ id: song.id });
	return rows.length > 0;
}

/** Records the key rows the app itself has just set on a song (an upload's detection), so a better read may replace them while nobody has typed a key. */
export async function setSongKeySet(accountId: string, songId: string, keySet: KeySetByApp) {
	await db
		.update(song)
		.set({ keySet })
		.where(and(eq(song.accountId, accountId), eq(song.id, songId)));
}

export async function releaseSongChords(songId: string) {
	await db.update(song).set({ chordsStartedAt: null }).where(eq(song.id, songId));
}

/** The songs whose chord-model read is missing or behind their mix, AI allowed, no run under way: ids oldest first, and how many there are. */
export async function songsWantingChordsAdmin(limit: number) {
	const stale = Date.now() - CHORDS_STALE_MS;
	const wanting = and(
		eq(song.status, "active"),
		eq(song.noAi, false),
		eq(project.noAi, false),
		isNotNull(song.mixUrl),
		or(
			isNull(song.chordsKey),
			ne(song.chordsKey, song.mixKey),
			isNull(song.beatsKey),
			ne(song.beatsKey, song.mixKey),
		),
		or(isNull(song.chordsStartedAt), lt(song.chordsStartedAt, new Date(stale))),
	);
	const [[{ count }], rows] = await Promise.all([
		db
			.select({ count: sql<number>`count(*)` })
			.from(song)
			.innerJoin(project, eq(project.id, song.projectId))
			.where(wanting),
		db
			.select({ id: song.id })
			.from(song)
			.innerJoin(project, eq(project.id, song.projectId))
			.where(wanting)
			.orderBy(asc(song.createdAt))
			.limit(limit),
	]);
	return { count: Number(count), ids: rows.map((r) => r.id) };
}

/**
 * Where each song of an admin chord batch stands (/admin/playback's progress):
 * waiting, reading (a fresh claim) or done (chords from the current mix), with
 * the slugs for a link to the song page. At most 100 ids, in one query.
 */
export async function chordReadStatesAdmin(ids: string[]) {
	const wanted = ids.slice(0, 100);
	if (wanted.length === 0) return [];
	const rows = await db
		.select({
			id: song.id,
			title: song.title,
			slug: song.slug,
			projectSlug: project.slug,
			accountSlug: account.slug,
			chordsKey: song.chordsKey,
			beatsKey: song.beatsKey,
			mixKey: song.mixKey,
			chordsStartedAt: song.chordsStartedAt,
		})
		.from(song)
		.innerJoin(project, eq(project.id, song.projectId))
		.innerJoin(account, eq(account.id, song.accountId))
		.where(inArray(song.id, wanted));
	const now = Date.now();
	return rows.map((r) => {
		const state = chordReadState(r, now, CHORDS_STALE_MS);
		return {
			id: r.id,
			title: r.title,
			slug: r.slug,
			projectSlug: r.projectSlug,
			accountSlug: r.accountSlug,
			state,
			startedAt: state === "reading" ? (r.chordsStartedAt?.getTime() ?? null) : null,
		};
	});
}

/**
 * The stored chords for a member's page: the runs when they were read from
 * the song's current mix, else null, with whether a run is under way (a claim
 * within CHORDS_STALE_MS) so the page can wait for it.
 */
export async function songChordsFor(accountId: string, songId: string) {
	const row = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: {
			chordsJson: true,
			chordsKey: true,
			chordsStartedAt: true,
			mixKey: true,
			mixUrl: true,
		},
	});
	if (!row) return null;
	const current = !!row.mixUrl && row.chordsKey !== null && row.chordsKey === row.mixKey;
	return {
		chords: current ? row.chordsJson : null,
		inFlight: !!row.chordsStartedAt && Date.now() - row.chordsStartedAt.getTime() < CHORDS_STALE_MS,
		hasMix: !!row.mixUrl,
	};
}

/**
 * What the chart builder reads beside the song (src/lib/server/chartBuild.ts):
 * the chord model's runs when they were read from the current mix (else
 * null), and the mix's key, which the timing map names the recording by.
 */
export async function songDetectionsFor(accountId: string, songId: string) {
	const row = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: {
			chordsJson: true,
			chordsKey: true,
			beatsJson: true,
			beatsKey: true,
			mixKey: true,
			mixUrl: true,
		},
	});
	if (!row) return null;
	const current = (key: string | null) => !!row.mixUrl && key !== null && key === row.mixKey;
	return {
		chordsJson: current(row.chordsKey) ? row.chordsJson : null,
		beatsJson: current(row.beatsKey) ? row.beatsJson : null,
		mixKey: row.mixKey,
	};
}

/**
 * Stores the chart's timing map and confidence (docs/audio-engine.md, "The
 * timing map"), or clears them with nulls; a cleared map turns the player's
 * following of it off too. The caller has checked the map against the
 * stored chart (`checkTimingMap`).
 */
export async function setChartTiming(
	accountId: string,
	songId: string,
	timing: TimingMap | null,
	confidence: ConfidenceRecord | null,
) {
	await db
		.update(song)
		.set({
			chartTiming: timing,
			chartConfidence: confidence,
			...(timing === null ? { useChartTiming: false } : {}),
		})
		.where(and(eq(song.accountId, accountId), eq(song.id, songId)));
}

/** Whether the player's bar grid follows the song's chart timing map (`song.useChartTiming`); false when the song is not this account's. */
export async function setUseChartTiming(accountId: string, songId: string, use: boolean) {
	const rows = await db
		.update(song)
		.set({ useChartTiming: use })
		.where(and(eq(song.accountId, accountId), eq(song.id, songId)))
		.returning({ id: song.id });
	return rows.length > 0;
}

/**
 * How the song's chart sizes its columns (`song.chartColumns`): `shared` is
 * stored as null, the default; false when the song is not this account's.
 */
export async function setSongChartColumns(
	accountId: string,
	songId: string,
	columns: ChartColumns,
) {
	const rows = await db
		.update(song)
		.set({ chartColumns: columns === "shared" ? null : columns })
		.where(and(eq(song.accountId, accountId), eq(song.id, songId)))
		.returning({ id: song.id });
	return rows.length > 0;
}

/** The stored notes for a member's page, with whether they are complete for the current stems. */
export async function songNotesFor(accountId: string, songId: string) {
	const row = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { notesJson: true, notesKey: true, notesDoneSeconds: true },
		with: {
			stems: {
				where: mainStems,
				columns: {
					id: true,
					status: true,
					url: true,
					playbackStatus: true,
					playbackUrl: true,
					gain: true,
					durationSeconds: true,
				},
			},
		},
	});
	if (!row) return null;
	const stems = row.stems.filter((s) => s.status === "ready" && s.url);
	const duration = Math.max(0, ...stems.map((s) => s.durationSeconds ?? 0));
	return {
		notes: row.notesJson ?? [],
		doneSeconds: row.notesDoneSeconds,
		duration,
		complete: row.notesKey !== null && row.notesDoneSeconds >= duration && duration > 0,
	};
}

// ---- AI requests ------------------------------------------------------------

export type AiRequestLog = Omit<typeof aiRequest.$inferInsert, "id" | "createdAt" | "updatedAt">;

export async function logAiRequest(entry: AiRequestLog) {
	await db.insert(aiRequest).values(entry);
}

/** The latest calls, newest first, with who and which song, for /admin. */
export function listAiRequests(limit = 50) {
	return db.query.aiRequest.findMany({
		orderBy: [desc(aiRequest.createdAt)],
		limit,
		with: {
			user: { columns: { name: true } },
			song: {
				columns: { title: true, slug: true },
				with: {
					project: { columns: { slug: true }, with: { account: { columns: { slug: true } } } },
				},
			},
		},
	});
}

// ---- stem MIDI files --------------------------------------------------------

/** Step 1 of a MIDI upload: reserve the pathname on the stem (the previous file, if any, stays until the new one lands). */
export async function reserveStemMidi(accountId: string, stemId: string, file: NewStemFile) {
	const existing = await db.query.stem.findFirst({
		where: and(eq(stem.accountId, accountId), eq(stem.id, stemId)),
		columns: { id: true, songId: true },
	});
	if (!existing) return null;
	const pathname = midiPathname(accountId, existing.songId, stemId, file.filename);
	await db
		.update(stem)
		.set({ midiPathname: pathname, midiFilename: file.filename, midiSizeBytes: file.sizeBytes })
		.where(eq(stem.id, stemId));
	return { stemId, pathname, contentType: file.contentType };
}

/** Step 2: the pathname must be a reserved MIDI upload. */
export function findStemByMidiPathname(accountId: string, pathname: string) {
	return db.query.stem.findFirst({
		where: and(eq(stem.accountId, accountId), eq(stem.midiPathname, pathname)),
		columns: { id: true, midiFilename: true },
	});
}

/** Step 3: the file landed; swap the URL in and drop the previous file. */
export async function markStemMidiReady(accountId: string, stemId: string, url: string) {
	const before = await db.query.stem.findFirst({
		where: and(eq(stem.accountId, accountId), eq(stem.id, stemId)),
		columns: { midiUrl: true },
	});
	if (!before) return null;
	await db.update(stem).set({ midiUrl: url }).where(eq(stem.id, stemId));
	if (before.midiUrl && before.midiUrl !== url) await deleteUnsharedStemBlobs([before.midiUrl]);
	return { stemId };
}

/** Production backstop from Vercel's completion webhook. */
export async function recordStemMidiUrl(pathname: string, url: string) {
	const row = await db.query.stem.findFirst({
		where: eq(stem.midiPathname, pathname),
		columns: { midiUrl: true, id: true },
	});
	if (!row || row.midiUrl === url) return;
	await db.update(stem).set({ midiUrl: url }).where(eq(stem.id, row.id));
	if (row.midiUrl) await deleteUnsharedStemBlobs([row.midiUrl]);
}

export async function removeStemMidi(accountId: string, stemId: string) {
	const before = await db.query.stem.findFirst({
		where: and(eq(stem.accountId, accountId), eq(stem.id, stemId)),
		columns: { midiUrl: true },
	});
	if (!before) return false;
	await db
		.update(stem)
		.set({ midiUrl: null, midiPathname: null, midiFilename: null, midiSizeBytes: null })
		.where(eq(stem.id, stemId));
	if (before.midiUrl) await deleteUnsharedStemBlobs([before.midiUrl]);
	return true;
}

// ---- demo recordings --------------------------------------------------------

/**
 * Step 1 of a demo upload: reserve the row (same lifecycle as a stem, without
 * decoding), with the notes typed at upload (trimmed; the route checks the
 * length). Returns null for an unknown song, "full" at MAX_DEMOS_PER_SONG.
 */
export async function createDemo(
	accountId: string,
	userId: string,
	songId: string,
	file: NewStemFile & { notes?: string },
) {
	const s = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true },
	});
	if (!s) return null;
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(demo)
		.where(eq(demo.songId, songId));
	if (n >= MAX_DEMOS_PER_SONG) return "full" as const;
	const id = nanoid();
	const [row] = await db
		.insert(demo)
		.values({
			id,
			accountId,
			songId,
			label: labelFromFilename(file.filename),
			notes: file.notes?.trim() ?? "",
			url: "",
			pathname: demoPathname(accountId, songId, id, file.filename),
			filename: file.filename,
			contentType: file.contentType,
			sizeBytes: file.sizeBytes,
			uploadedBy: userId,
		})
		.returning();
	return row;
}

/**
 * A demo's notes changed after upload (the Demos view's Edit notes…, the
 * demo's page): trimmed, an empty text clears them. False for a demo not
 * in the account; "too-long" over DEMO_NOTES_MAX, nothing written.
 */
export async function setDemoNotes(accountId: string, demoId: string, notes: string) {
	const text = notes.trim();
	if (text.length > DEMO_NOTES_MAX) return "too-long" as const;
	const [row] = await db
		.update(demo)
		.set({ notes: text })
		.where(and(eq(demo.accountId, accountId), eq(demo.id, demoId)))
		.returning({ id: demo.id });
	return !!row;
}

// ---- Sessions (docs/uploads-and-blob.md, "Sessions"): the account's practices and shows, and their recordings ----

/** Today as `YYYY-MM-DD`, UTC: the fallback when the browser sent no day. */
const todayIso = () => new Date().toISOString().slice(0, 10);

/** The sessions a recording of `day` may belong to: those starting that day or the day before (Kevin: a show past midnight). */
export async function sessionsNearDay(accountId: string, day: string) {
	return db.query.recordingSession.findMany({
		where: and(
			eq(recordingSession.accountId, accountId),
			inArray(recordingSession.startsOn, [day, shiftDay(day, -1)]),
		),
		orderBy: [desc(recordingSession.startsOn), desc(recordingSession.createdAt)],
	});
}

export async function createRecordingSession(
	accountId: string,
	userId: string,
	input: { kind: SessionKind; name: string; startsOn: string; place: string; notes?: string },
) {
	const [row] = await db
		.insert(recordingSession)
		.values({
			id: nanoid(),
			accountId,
			kind: input.kind,
			name: input.name,
			startsOn: input.startsOn,
			place: input.place,
			notes: input.notes ?? "",
			createdBy: userId,
		})
		.returning();
	return row!;
}

export async function updateRecordingSession(
	accountId: string,
	sessionId: string,
	fields: { kind: SessionKind; name: string; startsOn: string; place: string; notes: string },
) {
	const [row] = await db
		.update(recordingSession)
		.set(fields)
		.where(and(eq(recordingSession.accountId, accountId), eq(recordingSession.id, sessionId)))
		.returning();
	return row ?? null;
}

/** The session and every recording in it, files included. */
export async function deleteRecordingSession(accountId: string, sessionId: string) {
	const [row] = await db
		.delete(recordingSession)
		.where(and(eq(recordingSession.accountId, accountId), eq(recordingSession.id, sessionId)))
		.returning({ id: recordingSession.id });
	if (!row) return false;
	const gone = await db
		.delete(sessionRecording)
		.where(
			and(eq(sessionRecording.accountId, accountId), eq(sessionRecording.sessionId, sessionId)),
		)
		.returning({
			id: sessionRecording.id,
			url: sessionRecording.url,
			playbackUrl: sessionRecording.playbackUrl,
		});
	const chatFiles = await chatAttachmentBlobs(
		and(eq(chatAttachment.accountId, accountId), eq(chatAttachment.sessionId, sessionId)),
	);
	await deleteSessionReviewRows(
		[sessionId],
		gone.map((r) => r.id),
	);
	await deleteBlobs([...chatFiles, ...gone.flatMap((r) => [r.url, r.playbackUrl ?? ""])]);
	return true;
}

/**
 * Reserves a recording's row and pathname in a session: the one named, or
 * else the account's session of the recording's day (or the day before)
 * with the same kind, newest first, or else a new session of that day
 * named by its place (utils/sessionName.ts). Null when the named session
 * is not the account's; "full" past the account's cap.
 */
export async function createSessionRecording(
	accountId: string,
	userId: string,
	input: {
		sessionId: string | null;
		kind: SessionKind;
		recordedOn: string | null;
		place: string;
		/** Where it was captured ("Room mic"); the upload form's, for every file of the batch. */
		source?: string;
		/** The kind of device it was captured on; the upload form's, for every file of the batch. */
		device?: SessionDevice;
		/** A title given before the upload (the session recorder); the filename's stem otherwise. */
		title?: string;
		filename: string;
		contentType: string;
		sizeBytes: number;
	},
) {
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(sessionRecording)
		.where(eq(sessionRecording.accountId, accountId));
	if (n >= MAX_SESSIONS_PER_ACCOUNT) return "full" as const;
	const recordedOn = input.recordedOn ?? todayIso();
	let session: { id: string } | null = null;
	if (input.sessionId) {
		session =
			(await db.query.recordingSession.findFirst({
				where: and(
					eq(recordingSession.accountId, accountId),
					eq(recordingSession.id, input.sessionId),
				),
				columns: { id: true },
			})) ?? null;
		if (!session) return null;
	} else {
		const near = (await sessionsNearDay(accountId, recordedOn)).filter(
			(s) => s.kind === input.kind,
		);
		session =
			near.find((s) => s.startsOn === recordedOn) ??
			near[0] ??
			(await createRecordingSession(accountId, userId, {
				kind: input.kind,
				name: "",
				startsOn: recordedOn,
				place: input.place,
			}));
	}
	// A session the band has put in order takes the new one last; one never reordered (all 0) keeps the day order.
	const [{ last } = { last: null }] = await db
		.select({ last: sql<number | null>`max(${sessionRecording.sortOrder})` })
		.from(sessionRecording)
		.where(
			and(eq(sessionRecording.accountId, accountId), eq(sessionRecording.sessionId, session.id)),
		);
	const id = nanoid();
	const [row] = await db
		.insert(sessionRecording)
		.values({
			id,
			accountId,
			sessionId: session.id,
			sortOrder: last ? last + 1 : 0,
			title: input.title || labelFromFilename(input.filename),
			source: input.source ?? "",
			device: input.device ?? "",
			recordedOn,
			url: "",
			pathname: sessionPathname(accountId, id, input.filename),
			filename: input.filename,
			contentType: input.contentType,
			sizeBytes: input.sizeBytes,
			uploadedBy: userId,
		})
		.returning();
	return row!;
}

/** The reservation an upload token is for (api/upload): this account's, still uploading. */
export async function findUploadingSession(accountId: string, pathname: string) {
	return (
		(await db.query.sessionRecording.findFirst({
			where: and(
				eq(sessionRecording.accountId, accountId),
				eq(sessionRecording.pathname, pathname),
				eq(sessionRecording.status, "uploading"),
			),
			columns: { id: true, contentType: true, sizeBytes: true },
		})) ?? null
	);
}

export async function markSessionReady(accountId: string, recordingId: string, url: string) {
	const [row] = await db
		.update(sessionRecording)
		.set({ status: "ready", url })
		.where(and(eq(sessionRecording.accountId, accountId), eq(sessionRecording.id, recordingId)))
		.returning({ id: sessionRecording.id, sessionId: sessionRecording.sessionId });
	return row ?? null;
}

/** Production backstop from Vercel's completion webhook. */
export async function recordSessionUrl(pathname: string, url: string) {
	await db
		.update(sessionRecording)
		.set({ url, status: "ready" })
		.where(and(eq(sessionRecording.pathname, pathname), eq(sessionRecording.status, "uploading")));
}

/** An upload that did not turn out to be audio: the row and the file go. */
export async function failSessionRecording(accountId: string, recordingId: string, url: string) {
	const [row] = await db
		.delete(sessionRecording)
		.where(and(eq(sessionRecording.accountId, accountId), eq(sessionRecording.id, recordingId)))
		.returning({ id: sessionRecording.id });
	if (row) await deleteBlobs([url]);
}

/** A session's recordings in the band's order (reorderSessionRecordings), then the order they were made (day, then upload). */
const sessionRecordingOrder = () => [
	asc(sessionRecording.sortOrder),
	asc(sessionRecording.recordedOn),
	asc(sessionRecording.createdAt),
];

/**
 * The account's sessions, newest first, each with its ready recordings in
 * the band's order, else the order they were made (day, then upload), and who uploaded each.
 * Sessions with nothing ready yet are listed too (a name given before the
 * upload finished).
 */
export async function listRecordingSessions(accountId: string) {
	const [sessions, recordings] = await Promise.all([
		db.query.recordingSession.findMany({
			where: eq(recordingSession.accountId, accountId),
			orderBy: [desc(recordingSession.startsOn), desc(recordingSession.createdAt)],
		}),
		db.query.sessionRecording.findMany({
			where: and(eq(sessionRecording.accountId, accountId), eq(sessionRecording.status, "ready")),
			orderBy: sessionRecordingOrder(),
			with: {
				uploader: { columns: { id: true, name: true } },
				song: {
					columns: { id: true, title: true, slug: true },
					with: { project: { columns: { slug: true } } },
				},
			},
		}),
	]);
	return sessions.map((s) => ({
		...s,
		eq: parseSessionEq(s.eq),
		recordings: recordings.filter((r) => r.sessionId === s.id),
	}));
}

/**
 * A session's saved EQ (`recording_session.eq`) as settings, normalized to
 * the bands' ranges; null for none, or for JSON that no longer parses.
 */
export function parseSessionEq(json: string | null): PlaybackEqSettings | null {
	if (!json) return null;
	try {
		const r = v.safeParse(PlaybackEqSchema, JSON.parse(json));
		return r.success ? normalizePlaybackEq(r.output) : null;
	} catch {
		return null;
	}
}

/**
 * The playback EQ saved on the account's session for everyone in it, or
 * cleared with null; the stored value back, or null when the session is
 * not the account's.
 */
export async function updateRecordingSessionEq(
	accountId: string,
	sessionId: string,
	settings: PlaybackEqSettings | null,
): Promise<{ eq: PlaybackEqSettings | null } | null> {
	const [row] = await db
		.update(recordingSession)
		.set({ eq: settings ? JSON.stringify(settings) : null })
		.where(and(eq(recordingSession.accountId, accountId), eq(recordingSession.id, sessionId)))
		.returning({ eq: recordingSession.eq });
	return row ? { eq: parseSessionEq(row.eq) } : null;
}

/**
 * A recording's words, its session and the song it is of: null for a
 * recording, a session or a song not the account's, "day" when the
 * recording's day is not the session's or the day after (utils/isoDay.ts).
 */
export async function updateSessionRecording(
	accountId: string,
	recordingId: string,
	fields: {
		sessionId: string;
		title: string;
		recordedOn: string;
		notes: string;
		source?: string;
		device?: SessionDevice;
		/** The song it records; "" or absent for none. */
		songId?: string | null;
		/** Anyone with its page's address may listen and download. */
		isPublic?: boolean;
	},
) {
	const session = await db.query.recordingSession.findFirst({
		where: and(
			eq(recordingSession.accountId, accountId),
			eq(recordingSession.id, fields.sessionId),
		),
		columns: { startsOn: true },
	});
	if (!session) return null;
	if (!dayFitsSession(fields.recordedOn, session.startsOn)) return "day" as const;
	const songId = fields.songId || null;
	if (songId) {
		const s = await db.query.song.findFirst({
			where: and(eq(song.accountId, accountId), eq(song.id, songId)),
			columns: { id: true },
		});
		if (!s) return null;
	}
	const [row] = await db
		.update(sessionRecording)
		.set({ ...fields, songId })
		.where(and(eq(sessionRecording.accountId, accountId), eq(sessionRecording.id, recordingId)))
		.returning();
	return row ?? null;
}

export async function deleteSessionRecording(accountId: string, recordingId: string) {
	const [row] = await db
		.delete(sessionRecording)
		.where(and(eq(sessionRecording.accountId, accountId), eq(sessionRecording.id, recordingId)))
		.returning({ url: sessionRecording.url, playbackUrl: sessionRecording.playbackUrl });
	if (!row) return false;
	// Its comments and its share links (src/lib/server/cascade.ts).
	await deleteSessionReviewRows([], [recordingId]);
	await deleteBlobs([row.url, row.playbackUrl ?? ""]);
	return true;
}

/** The session's ready recordings in the given order, top first; false unless `ids` names every one of them exactly once. */
export async function reorderSessionRecordings(
	accountId: string,
	sessionId: string,
	ids: string[],
) {
	const rows = await db.query.sessionRecording.findMany({
		where: and(
			eq(sessionRecording.accountId, accountId),
			eq(sessionRecording.sessionId, sessionId),
			eq(sessionRecording.status, "ready"),
		),
		columns: { id: true, sortOrder: true },
		orderBy: sessionRecordingOrder(),
	});
	const moved = rows.length === 0 ? null : sortOrderMoves(rows, ids);
	if (!moved) return false;
	for (const m of moved)
		await db
			.update(sessionRecording)
			.set({ sortOrder: m.sortOrder })
			.where(and(eq(sessionRecording.accountId, accountId), eq(sessionRecording.id, m.id)));
	return true;
}

/** A session with the recordings whose MP3 is ready, for the download (api/recording-sessions/[id]/mp3.zip). */
export async function sessionMp3s(accountId: string, sessionId: string) {
	const session = await db.query.recordingSession.findFirst({
		where: and(eq(recordingSession.accountId, accountId), eq(recordingSession.id, sessionId)),
	});
	if (!session) return null;
	const recordings = await db.query.sessionRecording.findMany({
		where: and(
			eq(sessionRecording.accountId, accountId),
			eq(sessionRecording.sessionId, sessionId),
			eq(sessionRecording.status, "ready"),
			eq(sessionRecording.playbackStatus, "ready"),
		),
		orderBy: sessionRecordingOrder(),
		columns: {
			id: true,
			title: true,
			source: true,
			device: true,
			filename: true,
			playbackUrl: true,
		},
	});
	return { session, recordings: recordings.filter((r) => r.playbackUrl) };
}

/** What a recording's page and its session's page show of it. */
function recordingPageFields(r: typeof sessionRecording.$inferSelect) {
	return {
		id: r.id,
		title: r.title || r.filename,
		filename: r.filename,
		source: r.source,
		device: r.device,
		recordedOn: r.recordedOn,
		notes: r.notes,
		durationSeconds: r.durationSeconds,
		peaks: r.peaks,
		spectrum: r.spectrum,
		url: r.url,
		playbackUrl: r.playbackUrl,
		playbackStatus: r.playbackStatus,
		sizeBytes: r.sizeBytes,
		isPublic: r.isPublic,
	};
}

/**
 * One session recording for its own page (docs/uploads-and-blob.md,
 * "Sessions"): a member's, a visitor's through a share link, or anyone's
 * when it is public; null when
 * it is not the account's or not ready.
 */
export async function sessionRecordingPage(accountId: string, recordingId: string) {
	const r = await db.query.sessionRecording.findFirst({
		where: and(
			eq(sessionRecording.accountId, accountId),
			eq(sessionRecording.id, recordingId),
			eq(sessionRecording.status, "ready"),
		),
		with: {
			session: {
				columns: { id: true, name: true, place: true, kind: true, startsOn: true, eq: true },
			},
			uploader: { columns: { name: true } },
		},
	});
	if (!r) return null;
	return {
		...recordingPageFields(r),
		sessionId: r.sessionId || null,
		session: r.session
			? {
					id: r.session.id,
					name: sessionDisplayName(r.session),
					eq: parseSessionEq(r.session.eq),
				}
			: null,
		uploader: r.uploader?.name ?? null,
	};
}

/**
 * A whole session for its own page (docs/uploads-and-blob.md, "Sessions"):
 * a member's, or a visitor's through the session's share link. Its ready
 * recordings in the order they were made; null when it is not the
 * account's.
 */
export async function recordingSessionPage(accountId: string, sessionId: string) {
	const s = await db.query.recordingSession.findFirst({
		where: and(eq(recordingSession.accountId, accountId), eq(recordingSession.id, sessionId)),
		columns: {
			id: true,
			kind: true,
			name: true,
			startsOn: true,
			place: true,
			notes: true,
			eq: true,
		},
		// The show or practice it is the tape of (docs/band-plan.md), for the page's "Part of" line.
		with: {
			event: { columns: { id: true, kind: true, title: true, venue: true, startsOn: true } },
		},
	});
	if (!s) return null;
	const rows = await db.query.sessionRecording.findMany({
		where: and(
			eq(sessionRecording.accountId, accountId),
			eq(sessionRecording.sessionId, sessionId),
			eq(sessionRecording.status, "ready"),
		),
		orderBy: sessionRecordingOrder(),
		with: { uploader: { columns: { name: true } } },
	});
	return {
		session: { ...s, eq: parseSessionEq(s.eq), event: s.event ?? null },
		recordings: rows.map((r) => ({
			...recordingPageFields(r),
			uploader: r.uploader?.name ?? null,
		})),
	};
}

/**
 * One ready recording of the account, for the download with the EQ applied
 * (api/sessions/[id]/eq.mp3): what names the file and where it is read
 * from. Null when it is not the account's or not ready.
 */
export async function sessionRecordingFile(accountId: string, recordingId: string) {
	const r = await db.query.sessionRecording.findFirst({
		where: and(
			eq(sessionRecording.accountId, accountId),
			eq(sessionRecording.id, recordingId),
			eq(sessionRecording.status, "ready"),
		),
		columns: {
			title: true,
			filename: true,
			source: true,
			device: true,
			url: true,
			playbackUrl: true,
		},
	});
	return r ?? null;
}

/** The account's songs for the recording's song picker: title and address, by project. */
export async function listAccountSongs(accountId: string, accountSlug: string) {
	const rows = await db.query.song.findMany({
		where: eq(song.accountId, accountId),
		columns: { id: true, title: true, slug: true },
		with: { project: { columns: { name: true, slug: true } } },
		orderBy: [asc(song.title)],
	});
	return rows.map((r) => ({
		id: r.id,
		title: r.title,
		href: `/${accountSlug}/projects/${r.project.slug}/${r.slug}`,
		project: r.project.name,
	}));
}

/** The session recordings the band tied to a song (docs/uploads-and-blob.md, "Sessions"), newest first, with their sessions. */
export async function listSessionRecordingsOfSong(accountId: string, songId: string) {
	const rows = await db.query.sessionRecording.findMany({
		where: and(
			eq(sessionRecording.accountId, accountId),
			eq(sessionRecording.songId, songId),
			eq(sessionRecording.status, "ready"),
		),
		orderBy: [desc(sessionRecording.recordedOn), desc(sessionRecording.createdAt)],
		columns: {
			id: true,
			title: true,
			filename: true,
			source: true,
			recordedOn: true,
			sessionId: true,
			playbackUrl: true,
			url: true,
		},
		with: { session: { columns: { name: true, place: true, kind: true, startsOn: true } } },
	});
	return rows.map((r) => ({
		id: r.id,
		title: r.title || r.filename,
		source: r.source,
		recordedOn: r.recordedOn,
		sessionId: r.sessionId,
		session: r.session ? sessionDisplayName(r.session) : "",
		url: r.playbackUrl ?? r.url,
	}));
}

/** The MP3 rendition, as a demo's (src/lib/server/transcode.ts). */
export async function claimSessionPlayback(recordingId: string) {
	const now = new Date();
	const [row] = await db
		.update(sessionRecording)
		.set({ playbackStatus: "pending", playbackStartedAt: now })
		.where(
			and(
				eq(sessionRecording.id, recordingId),
				eq(sessionRecording.status, "ready"),
				sql`(${sessionRecording.playbackStatus} is null
					or (${sessionRecording.playbackStatus} = 'failed' and ${sessionRecording.playbackStartedAt} < ${now.getTime() - PLAYBACK_RETRY_MS})
					or (${sessionRecording.playbackStatus} = 'pending' and ${sessionRecording.playbackStartedAt} < ${now.getTime() - PLAYBACK_STALE_MS}))`,
			),
		)
		.returning({
			id: sessionRecording.id,
			url: sessionRecording.url,
			pathname: sessionRecording.pathname,
			playbackUrl: sessionRecording.playbackUrl,
			sizeBytes: sessionRecording.sizeBytes,
		});
	return row ?? null;
}
export async function finishSessionPlayback(
	recordingId: string,
	r: { url: string; pathname: string; bytes: number; peaks?: number[]; durationSeconds?: number },
) {
	await db
		.update(sessionRecording)
		.set({
			playbackStatus: "ready",
			playbackUrl: r.url,
			playbackPathname: r.pathname,
			playbackBytes: r.bytes,
			...(r.peaks ? { peaks: r.peaks, durationSeconds: r.durationSeconds ?? null } : {}),
		})
		.where(eq(sessionRecording.id, recordingId));
}
export async function failSessionPlayback(recordingId: string) {
	await db
		.update(sessionRecording)
		.set({ playbackStatus: "failed" })
		.where(eq(sessionRecording.id, recordingId));
}

/** Which recordings with an MP3 still want their waveform measured (as `demosWantingPeaks`). */
export function sessionsWantingPeaks(
	recordings: {
		id: string;
		playbackStatus: PlaybackStatus | null;
		peaks: number[] | null;
		peaksStartedAt: Date | null;
	}[],
	now = Date.now(),
) {
	return demosWantingPeaks(recordings, now);
}
/**
 * Ready session recordings owed an MP3: never rendered (or cleared by
 * `db:left-only`), failed over an hour ago, or stuck pending. The sessions
 * page schedules them, the backstop when the post after the upload was
 * lost.
 */
export function sessionsWantingPlayback(
	recordings: {
		id: string;
		status: string;
		url: string;
		playbackStatus: PlaybackStatus | null;
		playbackStartedAt: Date | null;
	}[],
	now = Date.now(),
) {
	return stemsWantingPlayback(recordings, now);
}

export async function claimSessionPeaks(recordingId: string) {
	const now = new Date();
	const [row] = await db
		.update(sessionRecording)
		.set({ peaksStartedAt: now })
		.where(
			and(
				eq(sessionRecording.id, recordingId),
				eq(sessionRecording.playbackStatus, "ready"),
				isNull(sessionRecording.peaks),
				sql`(${sessionRecording.peaksStartedAt} is null or ${sessionRecording.peaksStartedAt} < ${now.getTime() - PLAYBACK_STALE_MS})`,
			),
		)
		.returning({ id: sessionRecording.id, playbackUrl: sessionRecording.playbackUrl });
	return row?.playbackUrl ? { id: row.id, url: row.playbackUrl } : null;
}
export async function finishSessionPeaks(
	recordingId: string,
	r: { peaks: number[]; durationSeconds: number },
) {
	await db
		.update(sessionRecording)
		.set({ peaks: r.peaks, durationSeconds: r.durationSeconds })
		.where(eq(sessionRecording.id, recordingId));
}

/**
 * Which ready recordings with an MP3 still want their octave-band spectrum
 * measured for the player's Auto EQ (docs/uploads-and-blob.md, "Auto EQ"):
 * none yet and no measuring under way (or one that stalled, as the peaks).
 */
export function sessionsWantingSpectrum(
	recordings: {
		id: string;
		status: string;
		playbackStatus: PlaybackStatus | null;
		playbackUrl: string | null;
		spectrum: number[] | null;
		spectrumStartedAt: Date | null;
	}[],
	now = Date.now(),
) {
	return recordings
		.filter(
			(r) =>
				r.status === "ready" &&
				r.playbackStatus === "ready" &&
				!!r.playbackUrl &&
				r.spectrum === null,
		)
		.filter((r) => now - (r.spectrumStartedAt?.getTime() ?? 0) > PLAYBACK_STALE_MS)
		.map((r) => r.id);
}
/** The lock on measuring a recording's spectrum: the row with its MP3, once, unless an earlier claim stalled. */
export async function claimSessionSpectrum(recordingId: string) {
	const now = new Date();
	const [row] = await db
		.update(sessionRecording)
		.set({ spectrumStartedAt: now })
		.where(
			and(
				eq(sessionRecording.id, recordingId),
				eq(sessionRecording.status, "ready"),
				eq(sessionRecording.playbackStatus, "ready"),
				isNull(sessionRecording.spectrum),
				sql`(${sessionRecording.spectrumStartedAt} is null or ${sessionRecording.spectrumStartedAt} < ${now.getTime() - PLAYBACK_STALE_MS})`,
			),
		)
		.returning({ id: sessionRecording.id, playbackUrl: sessionRecording.playbackUrl });
	return row?.playbackUrl ? { id: row.id, url: row.playbackUrl } : null;
}
export async function finishSessionSpectrum(recordingId: string, spectrum: number[]) {
	await db.update(sessionRecording).set({ spectrum }).where(eq(sessionRecording.id, recordingId));
}

// ---- Sessions review (docs/uploads-and-blob.md, "Sessions"): comments on recordings, a chat per session ----

export interface SessionCommentRow {
	id: string;
	recordingId: string;
	userId: string;
	authorName: string;
	title: string;
	body: string;
	at: number | null;
	createdAt: Date;
	editedAt: Date | null;
}
const sessionCommentRow = (c: {
	id: string;
	recordingId: string;
	userId: string;
	author: { name: string };
	title: string;
	body: string;
	at: number | null;
	createdAt: Date;
	editedAt: Date | null;
}): SessionCommentRow => ({
	id: c.id,
	recordingId: c.recordingId,
	userId: c.userId,
	authorName: c.author.name,
	title: c.title,
	body: c.body,
	at: c.at,
	createdAt: c.createdAt,
	editedAt: c.editedAt,
});

/** Every comment on the account's recordings, oldest first (the page keys them by recording). */
export async function listSessionComments(accountId: string): Promise<SessionCommentRow[]> {
	const rows = await db.query.sessionComment.findMany({
		where: eq(sessionComment.accountId, accountId),
		orderBy: [asc(sessionComment.createdAt)],
		with: { author: { columns: { name: true } } },
	});
	return rows.map(sessionCommentRow);
}

/** Posts a comment on a recording; null when the recording is not the account's. */
export async function createSessionComment(
	accountId: string,
	recordingId: string,
	userId: string,
	input: { title: string; body: string; at: number | null },
) {
	const r = await db.query.sessionRecording.findFirst({
		where: and(eq(sessionRecording.accountId, accountId), eq(sessionRecording.id, recordingId)),
		columns: { id: true },
	});
	if (!r) return null;
	const [row] = await db
		.insert(sessionComment)
		.values({ accountId, recordingId, userId, title: input.title, body: input.body, at: input.at })
		.returning({ id: sessionComment.id });
	return row;
}

export async function sessionCommentOwnership(id: string) {
	return db.query.sessionComment.findFirst({
		where: eq(sessionComment.id, id),
		columns: { id: true, accountId: true, userId: true, recordingId: true },
	});
}

export async function updateSessionComment(
	id: string,
	input: { title: string; body: string; at: number | null },
) {
	await db
		.update(sessionComment)
		.set({ title: input.title, body: input.body, at: input.at, editedAt: new Date() })
		.where(eq(sessionComment.id, id));
}

export async function deleteSessionComment(id: string) {
	await db.delete(sessionComment).where(eq(sessionComment.id, id));
}

/** A session's chat (docs/chat.md, "Sessions"): the messages, oldest first, or those changed since `after` (ms); `viewerId` lights the viewer's own reactions. */
export async function listSessionChatMessages(
	sessionId: string,
	after = 0,
	viewerId?: string | null,
): Promise<ChatMessageRow[]> {
	const rows = await db.query.sessionChatMessage.findMany({
		where:
			after > 0
				? and(
						eq(sessionChatMessage.sessionId, sessionId),
						gt(sessionChatMessage.updatedAt, new Date(after)),
					)
				: eq(sessionChatMessage.sessionId, sessionId),
		orderBy: [asc(sessionChatMessage.createdAt), asc(sessionChatMessage.id)],
		with: CHAT_WITH,
	});
	return chatRows(rows, viewerId);
}

/** Sends a message to a session's chat with the sender's pending files among `attachments` (docs/chat.md, "Attachments"); null when the session is not the account's. */
export async function createSessionChatMessage(
	accountId: string,
	sessionId: string,
	userId: string,
	body: string,
	mentions: string[] = [],
	attachments: string[] = [],
): Promise<ChatMessageRow | "empty" | null> {
	const s = await db.query.recordingSession.findFirst({
		where: and(eq(recordingSession.accountId, accountId), eq(recordingSession.id, sessionId)),
		columns: { id: true },
	});
	if (!s) return null;
	const [row] = await db
		.insert(sessionChatMessage)
		.values({ accountId, sessionId, userId, body, mentions: mentions.length > 0 ? mentions : null })
		.returning({ id: sessionChatMessage.id });
	const attached = await attachChatAttachments(
		accountId,
		{ sessionId },
		userId,
		row.id,
		attachments,
	);
	// Files alone, and none of them the sender's pending ones: nothing to say, so no message.
	if (!body && attached === 0) {
		await db.delete(sessionChatMessage).where(eq(sessionChatMessage.id, row.id));
		return "empty";
	}
	return chatRowOf("session", row.id, userId);
}

export async function sessionChatMessageOwnership(id: string) {
	return db.query.sessionChatMessage.findFirst({
		where: eq(sessionChatMessage.id, id),
		columns: { id: true, accountId: true, userId: true, sessionId: true, mentions: true },
	});
}

export async function updateSessionChatMessage(
	id: string,
	body: string,
	mentions: string[] = [],
): Promise<ChatMessageRow | null> {
	const now = new Date();
	await db
		.update(sessionChatMessage)
		.set({ body, mentions: mentions.length > 0 ? mentions : null, editedAt: now, updatedAt: now })
		.where(eq(sessionChatMessage.id, id));
	const own = await db.query.sessionChatMessage.findFirst({
		where: eq(sessionChatMessage.id, id),
		columns: { userId: true },
	});
	return own ? chatRowOf("session", id, own.userId) : null;
}

/** A session's message, its reactions and its files, rows and blobs (docs/chat.md, "Attachments"). */
export async function deleteSessionChatMessage(id: string) {
	await deleteChatAttachmentsWhere(eq(chatAttachment.sessionMessageId, id));
	await db.delete(chatReaction).where(eq(chatReaction.messageId, id));
	await db.delete(sessionChatMessage).where(eq(sessionChatMessage.id, id));
}

/** Each session's chat at a glance for the Sessions page: how many messages, how many by others unseen, and where the person marked it read. */
export async function sessionChatSummaryOf(
	sessionIds: string[],
	userId: string,
): Promise<Map<string, { count: number; unread: number; readAt: number | null }>> {
	const out = new Map<string, { count: number; unread: number; readAt: number | null }>();
	if (sessionIds.length === 0) return out;
	const [messages, reads] = await Promise.all([
		db
			.select({
				sessionId: sessionChatMessage.sessionId,
				userId: sessionChatMessage.userId,
				createdAt: sessionChatMessage.createdAt,
			})
			.from(sessionChatMessage)
			.where(inArray(sessionChatMessage.sessionId, sessionIds)),
		db
			.select({ sessionId: sessionChatRead.sessionId, readAt: sessionChatRead.readAt })
			.from(sessionChatRead)
			.where(
				and(eq(sessionChatRead.userId, userId), inArray(sessionChatRead.sessionId, sessionIds)),
			),
	]);
	const readAt = new Map(reads.map((r) => [r.sessionId, r.readAt.getTime()]));
	for (const id of sessionIds) out.set(id, { count: 0, unread: 0, readAt: readAt.get(id) ?? null });
	for (const m of messages) {
		const s = out.get(m.sessionId)!;
		s.count += 1;
		const mark = readAt.get(m.sessionId);
		if (m.userId !== userId && (mark === undefined || m.createdAt.getTime() > mark)) s.unread += 1;
	}
	return out;
}

/** Per key, how many messages by others are newer than the person's read mark and when the newest of them was sent (the counting rule of chatSummaryOf). */
function unreadByKey(
	messages: { key: string; userId: string; createdAt: Date }[],
	reads: { key: string; readAt: Date }[],
	userId: string,
): Map<string, { unread: number; latest: Date }> {
	const readAt = new Map(reads.map((r) => [r.key, r.readAt.getTime()]));
	const out = new Map<string, { unread: number; latest: Date }>();
	for (const m of messages) {
		const mark = readAt.get(m.key);
		if (m.userId === userId || (mark !== undefined && m.createdAt.getTime() <= mark)) continue;
		const s = out.get(m.key);
		if (!s) out.set(m.key, { unread: 1, latest: m.createdAt });
		else {
			s.unread += 1;
			if (m.createdAt > s.latest) s.latest = m.createdAt;
		}
	}
	return out;
}

/** The account's active songs with chat messages the person has not seen, newest unread first, for the dashboard's Conversations block; the caller filters them with canViewSong. */
export async function unreadSongChats(
	accountId: string,
	accountSlug: string,
	userId: string,
): Promise<
	{
		songId: string;
		title: string;
		href: string;
		unread: number;
		latest: Date;
		id: string;
		projectId: string;
		isPrivate: boolean;
		project: { name: string; isPrivate: boolean; isRestricted: boolean };
	}[]
> {
	const messages = await db
		.select({
			key: chatMessage.songId,
			userId: chatMessage.userId,
			createdAt: chatMessage.createdAt,
		})
		.from(chatMessage)
		.where(eq(chatMessage.accountId, accountId));
	const songIds = [...new Set(messages.map((m) => m.key))];
	if (songIds.length === 0) return [];
	const reads = await db
		.select({ key: chatRead.songId, readAt: chatRead.readAt })
		.from(chatRead)
		.where(and(eq(chatRead.userId, userId), inArray(chatRead.songId, songIds)));
	const unread = unreadByKey(messages, reads, userId);
	if (unread.size === 0) return [];
	const songs = await db.query.song.findMany({
		where: and(
			eq(song.accountId, accountId),
			eq(song.status, "active"),
			inArray(song.id, [...unread.keys()]),
		),
		columns: { id: true, title: true, slug: true, projectId: true, isPrivate: true },
		with: {
			project: {
				columns: { name: true, slug: true, status: true, isPrivate: true, isRestricted: true },
			},
		},
	});
	return songs
		.filter((s) => s.project?.status === "active")
		.map((s) => ({
			songId: s.id,
			title: s.title,
			href: `/${accountSlug}/projects/${s.project.slug}/${s.slug}?open=chat`,
			...unread.get(s.id)!,
			id: s.id,
			projectId: s.projectId,
			isPrivate: s.isPrivate,
			project: {
				name: s.project.name,
				isPrivate: s.project.isPrivate,
				isRestricted: s.project.isRestricted,
			},
		}))
		.sort((a, b) => b.latest.getTime() - a.latest.getTime());
}

/** The account's sessions with chat messages the person has not seen, newest unread first, for the dashboard's Conversations block. */
export async function unreadSessionChats(
	accountId: string,
	accountSlug: string,
	userId: string,
): Promise<
	{
		sessionId: string;
		name: string;
		place: string;
		kind: SessionKind;
		startsOn: string;
		href: string;
		unread: number;
		latest: Date;
	}[]
> {
	const messages = await db
		.select({
			key: sessionChatMessage.sessionId,
			userId: sessionChatMessage.userId,
			createdAt: sessionChatMessage.createdAt,
		})
		.from(sessionChatMessage)
		.where(eq(sessionChatMessage.accountId, accountId));
	const sessionIds = [...new Set(messages.map((m) => m.key))];
	if (sessionIds.length === 0) return [];
	const reads = await db
		.select({ key: sessionChatRead.sessionId, readAt: sessionChatRead.readAt })
		.from(sessionChatRead)
		.where(and(eq(sessionChatRead.userId, userId), inArray(sessionChatRead.sessionId, sessionIds)));
	const unread = unreadByKey(messages, reads, userId);
	if (unread.size === 0) return [];
	const sessions = await db.query.recordingSession.findMany({
		where: and(
			eq(recordingSession.accountId, accountId),
			inArray(recordingSession.id, [...unread.keys()]),
		),
		columns: { id: true, name: true, place: true, kind: true, startsOn: true },
	});
	return sessions
		.map((s) => ({
			sessionId: s.id,
			name: s.name,
			place: s.place,
			kind: s.kind,
			startsOn: s.startsOn,
			href: `/${accountSlug}/sessions?session=${s.id}&open=chat`,
			...unread.get(s.id)!,
		}))
		.sort((a, b) => b.latest.getTime() - a.latest.getTime());
}

// ---- The dashboard's Activity and "Still rendering" (docs/dashboard-plan.md, "Step 3") ----

/** The song columns an activity or pending row carries: what its href, its title and `canViewSong` read, and whether it is still active. */
const ACTIVITY_SONG = {
	columns: { id: true, title: true, slug: true, isPrivate: true, projectId: true, status: true },
	with: {
		project: {
			columns: { slug: true, name: true, status: true, isPrivate: true, isRestricted: true },
		},
	},
} as const;

/** The session columns `sessionDisplayName` reads. */
const ACTIVITY_SESSION = {
	columns: { id: true, name: true, place: true, kind: true, startsOn: true },
} as const;

interface ActivitySongRow {
	id: string;
	title: string;
	slug: string;
	isPrivate: boolean;
	projectId: string;
	status: string;
	project: {
		slug: string;
		name: string;
		status: string;
		isPrivate: boolean;
		isRestricted: boolean;
	} | null;
}

type ActivityPlace = Pick<ActivityEvent, "title" | "href" | "song">;

/** Where a song-bound row lives (title, href, view facts), or null when the song or its project is gone or not active. */
function songPlace(
	accountSlug: string,
	s: ActivitySongRow | null | undefined,
): ActivityPlace | null {
	if (!s || s.status !== "active" || !s.project || s.project.status !== "active") return null;
	return {
		title: s.title,
		href: `/${accountSlug}/projects/${s.project.slug}/${s.slug}`,
		song: {
			id: s.id,
			isPrivate: s.isPrivate,
			projectId: s.projectId,
			project: { isPrivate: s.project.isPrivate, isRestricted: s.project.isRestricted },
		},
	};
}

/** Where a session-bound row lives, or null when the session is gone. */
function sessionPlace(
	accountSlug: string,
	s:
		| { id: string; name: string; place: string; kind: SessionKind; startsOn: string }
		| null
		| undefined,
): ActivityPlace | null {
	if (!s) return null;
	return { title: sessionDisplayName(s), href: `/${accountSlug}/sessions/s/${s.id}`, song: null };
}

/** A mix's label as the dashboard shows it: "v3 Rough mix". */
const mixLabel = (m: { version: number; label: string }) => `v${m.version} ${m.label}`.trim();

/**
 * Everything that happened in the account after `since`, newest first, at
 * most `limit` events, for the dashboard's Activity (docs/dashboard-plan.md,
 * "Step 3"): ready stems, demos, mixes and session recordings, shared doc
 * revisions (a private note's are nobody else's business; a run of saves
 * to one document by one person is one event, `collapseDocEdits`), chat messages
 * and comments on songs and sessions, and new songs and projects. Each
 * source reads its own newest `limit` in parallel, the merge keeps the
 * newest `limit` of all; a row whose song or project is not active is left
 * out, and the names come from one query over every person named. The
 * caller drops what the person may not open with `canViewSong` on `song`.
 */
export async function accountActivity(
	accountId: string,
	accountSlug: string,
	since: Date,
	limit: number,
): Promise<ActivityEvent[]> {
	const [
		stems,
		demos,
		mixes,
		recordings,
		docRevisions,
		chats,
		sessionChats,
		comments,
		sessionComments,
		songs,
		projects,
	] = await Promise.all([
		db.query.stem.findMany({
			where: and(
				eq(stem.accountId, accountId),
				eq(stem.status, "ready"),
				gt(stem.createdAt, since),
				mainStems,
			),
			orderBy: desc(stem.createdAt),
			limit,
			columns: { id: true, label: true, uploadedBy: true, createdAt: true },
			with: { song: ACTIVITY_SONG },
		}),
		db.query.demo.findMany({
			where: and(
				eq(demo.accountId, accountId),
				eq(demo.status, "ready"),
				gt(demo.createdAt, since),
			),
			orderBy: desc(demo.createdAt),
			limit,
			columns: { id: true, label: true, uploadedBy: true, createdAt: true },
			with: { song: ACTIVITY_SONG },
		}),
		db.query.songMix.findMany({
			where: and(
				eq(songMix.accountId, accountId),
				eq(songMix.status, "ready"),
				gt(songMix.createdAt, since),
			),
			orderBy: desc(songMix.createdAt),
			limit,
			columns: { id: true, version: true, label: true, uploadedBy: true, createdAt: true },
			with: { song: ACTIVITY_SONG },
		}),
		db.query.sessionRecording.findMany({
			where: and(
				eq(sessionRecording.accountId, accountId),
				eq(sessionRecording.status, "ready"),
				gt(sessionRecording.createdAt, since),
			),
			orderBy: desc(sessionRecording.createdAt),
			limit,
			columns: { id: true, title: true, uploadedBy: true, createdAt: true },
			with: { session: ACTIVITY_SESSION },
		}),
		// A doc revision carries no account: its song's says whose it is.
		db
			.select({
				id: songDocVersion.id,
				songId: songDocVersion.songId,
				kind: songDocVersion.kind,
				createdBy: songDocVersion.createdBy,
				createdAt: songDocVersion.createdAt,
			})
			.from(songDocVersion)
			.where(
				and(
					isNull(songDocVersion.userId),
					gt(songDocVersion.createdAt, since),
					exists(
						db
							.select({ id: song.id })
							.from(song)
							.where(and(eq(song.id, songDocVersion.songId), eq(song.accountId, accountId))),
					),
				),
			)
			.orderBy(desc(songDocVersion.createdAt))
			.limit(limit * ACTIVITY_DOC_EDIT_OVERSCAN),
		db.query.chatMessage.findMany({
			where: and(eq(chatMessage.accountId, accountId), gt(chatMessage.createdAt, since)),
			orderBy: desc(chatMessage.createdAt),
			limit,
			columns: { id: true, userId: true, createdAt: true },
			with: { song: ACTIVITY_SONG },
		}),
		db.query.sessionChatMessage.findMany({
			where: and(
				eq(sessionChatMessage.accountId, accountId),
				gt(sessionChatMessage.createdAt, since),
			),
			orderBy: desc(sessionChatMessage.createdAt),
			limit,
			columns: { id: true, userId: true, createdAt: true },
			with: { session: ACTIVITY_SESSION },
		}),
		db.query.comment.findMany({
			where: and(eq(comment.accountId, accountId), gt(comment.createdAt, since)),
			orderBy: desc(comment.createdAt),
			limit,
			columns: { id: true, userId: true, createdAt: true },
			with: { song: ACTIVITY_SONG },
		}),
		// A session comment is on a recording; the recording names the session.
		db.query.sessionComment.findMany({
			where: and(eq(sessionComment.accountId, accountId), gt(sessionComment.createdAt, since)),
			orderBy: desc(sessionComment.createdAt),
			limit,
			columns: { id: true, userId: true, createdAt: true },
			with: { recording: { columns: { id: true }, with: { session: ACTIVITY_SESSION } } },
		}),
		db.query.song.findMany({
			where: and(
				eq(song.accountId, accountId),
				eq(song.status, "active"),
				gt(song.createdAt, since),
			),
			orderBy: desc(song.createdAt),
			limit,
			columns: { ...ACTIVITY_SONG.columns, createdBy: true, createdAt: true },
			with: ACTIVITY_SONG.with,
		}),
		db.query.project.findMany({
			where: and(
				eq(project.accountId, accountId),
				eq(project.status, "active"),
				gt(project.createdAt, since),
			),
			orderBy: desc(project.createdAt),
			limit,
			columns: { id: true, name: true, slug: true, createdBy: true, createdAt: true },
		}),
	]);

	// A sitting's saves to one document are one edit (utils/collapseDocEdits.ts), then the feed's cap.
	const docs = collapseDocEdits(docRevisions, ACTIVITY_DOC_EDIT_GAP_MS).slice(0, limit);
	const docSongIds = [...new Set(docs.map((d) => d.songId))];
	const userIds = [
		...new Set(
			[
				...stems.map((r) => r.uploadedBy),
				...demos.map((r) => r.uploadedBy),
				...mixes.map((r) => r.uploadedBy),
				...recordings.map((r) => r.uploadedBy),
				...docs.map((r) => r.createdBy),
				...chats.map((r) => r.userId),
				...sessionChats.map((r) => r.userId),
				...comments.map((r) => r.userId),
				...sessionComments.map((r) => r.userId),
				...songs.map((r) => r.createdBy),
				...projects.map((r) => r.createdBy),
			].filter((id): id is string => id != null),
		),
	];
	const [docSongs, people, members] = await Promise.all([
		docSongIds.length === 0
			? []
			: db.query.song.findMany({
					where: and(eq(song.accountId, accountId), inArray(song.id, docSongIds)),
					columns: ACTIVITY_SONG.columns,
					with: ACTIVITY_SONG.with,
				}),
		userIds.length === 0
			? []
			: db.query.user.findMany({
					where: inArray(user.id, userIds),
					columns: { id: true, name: true, isSuperAdmin: true },
				}),
		// Which of them really belong here: a super admin who does not is acting as the owner.
		userIds.length === 0
			? []
			: db
					.select({ userId: accountMember.userId })
					.from(accountMember)
					.where(
						and(eq(accountMember.accountId, accountId), inArray(accountMember.userId, userIds)),
					),
	]);
	const songById = new Map<string, ActivitySongRow>(docSongs.map((s) => [s.id, s]));
	const nameById = new Map(people.map((p) => [p.id, p.name]));
	const who = (id: string | null) => (id ? (nameById.get(id) ?? null) : null);
	const acting = actingActors(
		people,
		members.map((m) => m.userId),
	);

	const events: ActivityEvent[] = [];
	const push = (
		kind: ActivityEvent["kind"],
		rowId: string,
		at: Date,
		place: ActivityPlace | null,
		label: string,
		by: string | null,
	) => {
		if (place)
			events.push({
				id: `${kind}:${rowId}`,
				kind,
				at,
				who: who(by),
				byId: by,
				acting: by !== null && acting.has(by),
				label,
				...place,
			});
	};
	for (const r of stems)
		push("stem", r.id, r.createdAt, songPlace(accountSlug, r.song), r.label, r.uploadedBy);
	for (const r of demos)
		push("demo", r.id, r.createdAt, songPlace(accountSlug, r.song), r.label, r.uploadedBy);
	for (const r of mixes)
		push("mix", r.id, r.createdAt, songPlace(accountSlug, r.song), mixLabel(r), r.uploadedBy);
	for (const r of recordings)
		push(
			"session-recording",
			r.id,
			r.createdAt,
			sessionPlace(accountSlug, r.session),
			r.title,
			r.uploadedBy,
		);
	for (const r of docs)
		push(
			"doc",
			r.id,
			r.createdAt,
			songPlace(accountSlug, songById.get(r.songId)),
			r.kind,
			r.createdBy,
		);
	for (const r of chats)
		push("chat", r.id, r.createdAt, songPlace(accountSlug, r.song), "", r.userId);
	for (const r of sessionChats)
		push("session-chat", r.id, r.createdAt, sessionPlace(accountSlug, r.session), "", r.userId);
	for (const r of comments)
		push("comment", r.id, r.createdAt, songPlace(accountSlug, r.song), "", r.userId);
	for (const r of sessionComments)
		push(
			"session-comment",
			r.id,
			r.createdAt,
			sessionPlace(accountSlug, r.recording?.session),
			"",
			r.userId,
		);
	for (const r of songs)
		push("song", r.id, r.createdAt, songPlace(accountSlug, r), r.title, r.createdBy);
	for (const r of projects)
		push(
			"project",
			r.id,
			r.createdAt,
			{ title: r.name, href: `/${accountSlug}/projects/${r.slug}`, song: null },
			r.name,
			r.createdBy,
		);
	return events.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
}

/** An activity row's account and the person who made it (null when the row records nobody). */
interface ActivityOwner {
	accountId: string;
	actorId: string | null;
}

/** Per kind, the account and the actor of one activity row by id (unscoped: the caller checks both). */
const ACTIVITY_OWNER: Record<ActivityKind, (id: string) => Promise<ActivityOwner[]>> = {
	stem: (id) =>
		db
			.select({ accountId: stem.accountId, actorId: stem.uploadedBy })
			.from(stem)
			.where(eq(stem.id, id)),
	demo: (id) =>
		db
			.select({ accountId: demo.accountId, actorId: demo.uploadedBy })
			.from(demo)
			.where(eq(demo.id, id)),
	mix: (id) =>
		db
			.select({ accountId: songMix.accountId, actorId: songMix.uploadedBy })
			.from(songMix)
			.where(eq(songMix.id, id)),
	"session-recording": (id) =>
		db
			.select({ accountId: sessionRecording.accountId, actorId: sessionRecording.uploadedBy })
			.from(sessionRecording)
			.where(eq(sessionRecording.id, id)),
	// A shared doc's revision only: a private note's is not activity.
	doc: (id) =>
		db
			.select({ accountId: song.accountId, actorId: songDocVersion.createdBy })
			.from(songDocVersion)
			.innerJoin(song, eq(song.id, songDocVersion.songId))
			.where(and(eq(songDocVersion.id, id), isNull(songDocVersion.userId))),
	chat: (id) =>
		db
			.select({ accountId: chatMessage.accountId, actorId: chatMessage.userId })
			.from(chatMessage)
			.where(eq(chatMessage.id, id)),
	"session-chat": (id) =>
		db
			.select({ accountId: sessionChatMessage.accountId, actorId: sessionChatMessage.userId })
			.from(sessionChatMessage)
			.where(eq(sessionChatMessage.id, id)),
	comment: (id) =>
		db
			.select({ accountId: comment.accountId, actorId: comment.userId })
			.from(comment)
			.where(eq(comment.id, id)),
	"session-comment": (id) =>
		db
			.select({ accountId: sessionComment.accountId, actorId: sessionComment.userId })
			.from(sessionComment)
			.where(eq(sessionComment.id, id)),
	song: (id) =>
		db
			.select({ accountId: song.accountId, actorId: song.createdBy })
			.from(song)
			.where(eq(song.id, id)),
	project: (id) =>
		db
			.select({ accountId: project.accountId, actorId: project.createdBy })
			.from(project)
			.where(eq(project.id, id)),
};

/** The account an activity event's row belongs to and who made it, or null when the row is gone (dashboard.remote.ts `removeActivityItem`). */
export async function activityItemOf(kind: ActivityKind, rowId: string) {
	const [row] = await ACTIVITY_OWNER[kind](rowId);
	return row ?? null;
}

/** A file's unfinished state: still uploading, its rendition owed (null = not attempted yet) or rendering, or the rendition failed. */
function fileState(r: { status: string; playbackStatus: string | null }): PendingState {
	if (r.status === "uploading") return "uploading";
	return r.playbackStatus === "failed" ? "failed" : "rendering";
}

/**
 * Everything the server has not finished in the account, oldest first, for
 * the dashboard's "Still rendering" (docs/dashboard-plan.md, "Step 3"):
 * stems, demos, mixes and session recordings still uploading, with their
 * rendition owed or rendering, or with it failed (an abandoned upload,
 * status "failed", is not pending work); a song's original mixdown or notes
 * transcription while a job holds it (`mixStartedAt`, `notesStartedAt`);
 * and notation files uploading or with their PDF owed (null `pdfStatus` on a
 * ready row is a file from before PDFs, which the song page schedules),
 * rendering or failed. A row whose song or project is not active is left
 * out; the caller filters with `canViewSong` on `song`.
 */
export async function accountPendingWork(
	accountId: string,
	accountSlug: string,
): Promise<PendingWork[]> {
	const fileColumns = {
		id: true,
		label: true,
		status: true,
		playbackStatus: true,
		createdAt: true,
	} as const;
	const [stems, demos, mixes, recordings, songs, notations] = await Promise.all([
		db.query.stem.findMany({
			where: and(
				eq(stem.accountId, accountId),
				mainStems,
				or(
					eq(stem.status, "uploading"),
					and(
						eq(stem.status, "ready"),
						or(isNull(stem.playbackStatus), ne(stem.playbackStatus, "ready")),
					),
				),
			),
			columns: fileColumns,
			with: { song: ACTIVITY_SONG },
		}),
		db.query.demo.findMany({
			where: and(
				eq(demo.accountId, accountId),
				or(
					eq(demo.status, "uploading"),
					and(
						eq(demo.status, "ready"),
						or(isNull(demo.playbackStatus), ne(demo.playbackStatus, "ready")),
					),
				),
			),
			columns: fileColumns,
			with: { song: ACTIVITY_SONG },
		}),
		db.query.songMix.findMany({
			where: and(
				eq(songMix.accountId, accountId),
				or(
					eq(songMix.status, "uploading"),
					and(
						eq(songMix.status, "ready"),
						or(isNull(songMix.playbackStatus), ne(songMix.playbackStatus, "ready")),
					),
				),
			),
			columns: { ...fileColumns, version: true },
			with: { song: ACTIVITY_SONG },
		}),
		db.query.sessionRecording.findMany({
			where: and(
				eq(sessionRecording.accountId, accountId),
				or(
					eq(sessionRecording.status, "uploading"),
					and(
						eq(sessionRecording.status, "ready"),
						or(
							isNull(sessionRecording.playbackStatus),
							ne(sessionRecording.playbackStatus, "ready"),
						),
					),
				),
			),
			columns: { id: true, title: true, status: true, playbackStatus: true, createdAt: true },
			with: { session: ACTIVITY_SESSION },
		}),
		db.query.song.findMany({
			where: and(
				eq(song.accountId, accountId),
				eq(song.status, "active"),
				or(isNotNull(song.mixStartedAt), isNotNull(song.notesStartedAt)),
			),
			columns: { ...ACTIVITY_SONG.columns, mixStartedAt: true, notesStartedAt: true },
			with: ACTIVITY_SONG.with,
		}),
		db.query.songNotation.findMany({
			where: and(
				eq(songNotation.accountId, accountId),
				or(
					eq(songNotation.status, "uploading"),
					and(
						eq(songNotation.status, "ready"),
						or(isNull(songNotation.pdfStatus), ne(songNotation.pdfStatus, "ready")),
					),
				),
			),
			columns: { id: true, title: true, status: true, pdfStatus: true, createdAt: true },
			with: { song: ACTIVITY_SONG },
		}),
	]);

	const out: PendingWork[] = [];
	const push = (
		kind: PendingWork["kind"],
		rowId: string,
		state: PendingState,
		since: Date,
		place: ActivityPlace | null,
		label: string,
	) => {
		if (place) out.push({ id: `${kind}:${rowId}`, kind, state, label, since, ...place });
	};
	for (const r of stems)
		push("stem", r.id, fileState(r), r.createdAt, songPlace(accountSlug, r.song), r.label);
	for (const r of demos)
		push("demo", r.id, fileState(r), r.createdAt, songPlace(accountSlug, r.song), r.label);
	for (const r of mixes)
		push("mix", r.id, fileState(r), r.createdAt, songPlace(accountSlug, r.song), mixLabel(r));
	for (const r of recordings)
		push(
			"session-recording",
			r.id,
			fileState(r),
			r.createdAt,
			sessionPlace(accountSlug, r.session),
			r.title,
		);
	for (const r of songs) {
		const place = songPlace(accountSlug, r);
		if (r.mixStartedAt) push("song-mix", r.id, "rendering", r.mixStartedAt, place, "");
		if (r.notesStartedAt) push("notes", r.id, "rendering", r.notesStartedAt, place, "");
	}
	for (const r of notations)
		push(
			"notation",
			r.id,
			r.status === "uploading" ? "uploading" : r.pdfStatus === "failed" ? "failed" : "rendering",
			r.createdAt,
			songPlace(accountSlug, r.song),
			r.title,
		);
	return out.sort((a, b) => a.since.getTime() - b.since.getTime());
}

/** Marks a session's chat read now for a person; returns the mark (ms). */
export async function markSessionChatRead(sessionId: string, userId: string): Promise<number> {
	const readAt = new Date();
	await db
		.insert(sessionChatRead)
		.values({ sessionId, userId, readAt })
		.onConflictDoUpdate({
			target: [sessionChatRead.userId, sessionChatRead.sessionId],
			set: { readAt },
		});
	return readAt.getTime();
}

// ---- Files attached to projects and songs (docs/uploads-and-blob.md, "Attachments") ----

/** Whether a song, or the project itself (its own files, not its songs'), has room for one more file under its cap. */
async function fileRoom(projectId: string, songId: string | null): Promise<boolean> {
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(songFile)
		.where(
			songId
				? eq(songFile.songId, songId)
				: and(eq(songFile.projectId, projectId), isNull(songFile.songId)),
		);
	return n < (songId ? MAX_FILES_PER_SONG : MAX_FILES_PER_PROJECT);
}

/**
 * Step 1 of an attachment upload: the row in `uploading` state with its
 * kind, pathname and share code. A song-level file (`songId` set) lives
 * under the song's folder and counts against the song's cap; a
 * project-level one (`songId` null) under the project's folder and against
 * the project's, and is never a score. Null for a project or song the
 * account lacks (or a song outside the project), "full" at the cap.
 */
export async function createFile(input: {
	accountId: string;
	userId: string;
	projectId: string;
	songId: string | null;
	filename: string;
	sizeBytes: number;
	kind: FileKind;
	isNotation?: boolean;
}) {
	const { accountId, userId, projectId, songId } = input;
	const p = await db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.id, projectId)),
		columns: { id: true },
	});
	if (!p) return null;
	if (songId && !(await songInProject(accountId, projectId, songId))) return null;
	if (!(await fileRoom(projectId, songId))) return "full" as const;
	const id = nanoid();
	const [row] = await db
		.insert(songFile)
		.values({
			id,
			accountId,
			projectId,
			songId,
			kind: input.kind,
			title: labelFromFilename(input.filename),
			isNotation: songId ? (input.isNotation ?? false) : false,
			url: "",
			pathname: songId
				? filePathname(accountId, songId, id, input.filename)
				: projectFilePathname(accountId, projectId, id, input.filename),
			filename: input.filename,
			sizeBytes: input.sizeBytes,
			shareCode: nanoid(16),
			uploadedBy: userId,
		})
		.returning();
	return row;
}

async function songInProject(accountId: string, projectId: string, songId: string) {
	const s = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.projectId, projectId), eq(song.id, songId)),
		columns: { id: true },
	});
	return !!s;
}

/** The marker a DAWproject file carries in its description while the jobs function renders it (docs/dawproject-plan.md, phase 2): the Dawn song and the audio format. */
const DAWPROJECT_MARKER = /^dawproject-export:([A-Za-z0-9_-]+):(flac|wav24|wav16)$/;
export type DawprojectAudio = "flac" | "wav24" | "wav16";

/**
 * The file row a DAWproject of a Dawn song lands in, under a song of the
 * account (the song's project, "<title>.dawproject"), status uploading
 * until the jobs function fills it; the description holds the job's
 * parameters until then. Null for a song the account lacks, "full" when the
 * song has no room for another file.
 */
export async function createDawprojectFile(
	accountId: string,
	userId: string,
	songId: string,
	input: { ideaId: string; title: string; audio: DawprojectAudio },
) {
	const target = await projectOfSong(accountId, songId);
	if (!target) return null;
	const safe =
		input.title
			.replace(/[\\/:*?"<>|]+/g, " ")
			.replace(/\s+/g, " ")
			.trim()
			.slice(0, 80) || "song";
	const row = await createFile({
		accountId,
		userId,
		projectId: target.projectId,
		songId,
		filename: `${safe}.dawproject`,
		sizeBytes: 0,
		kind: "dawproject",
	});
	if (!row || row === "full") return row;
	const [marked] = await db
		.update(songFile)
		.set({
			title: `${input.title} (DAWproject)`,
			description: `dawproject-export:${input.ideaId}:${input.audio}`,
		})
		.where(eq(songFile.id, row.id))
		.returning();
	return marked ?? row;
}

/** What the jobs function needs to render a DAWproject file: the row still uploading and the marker's Dawn song and audio format; null once done or gone. */
export async function dawprojectExportJob(fileId: string) {
	const row = await db.query.songFile.findFirst({
		where: and(
			eq(songFile.id, fileId),
			eq(songFile.status, "uploading"),
			eq(songFile.kind, "dawproject"),
		),
		columns: {
			id: true,
			accountId: true,
			songId: true,
			pathname: true,
			shareCode: true,
			uploadedBy: true,
			description: true,
		},
	});
	const m = row?.description.match(DAWPROJECT_MARKER);
	if (!row || !m) return null;
	return { ...row, ideaId: m[1]!, audio: m[2] as DawprojectAudio };
}

/** A Dawn song as the DAWproject writer wants it: its title, its newest arrangement and its ready sources with the stores' own URLs (the jobs function reads them directly). */
export async function studioExportInput(accountId: string, ideaId: string) {
	const row = await db.query.idea.findFirst({
		where: and(eq(idea.accountId, accountId), eq(idea.id, ideaId), eq(idea.kind, "song")),
		columns: { id: true, title: true, notes: true },
		with: {
			sources: {
				where: eq(studioSource.status, "ready"),
				columns: {
					id: true,
					url: true,
					filename: true,
					trackLabel: true,
					durationSeconds: true,
					sampleRate: true,
					channels: true,
				},
			},
			revisions: {
				orderBy: [desc(studioRevision.number)],
				limit: 1,
				columns: { number: true, data: true },
			},
		},
	});
	if (!row) return null;
	const newest = row.revisions[0];
	return {
		title: row.title,
		notes: row.notes,
		revision: newest?.number ?? 0,
		arrangement: newest?.data ?? null,
		sources: row.sources,
	};
}

/** The rendered DAWproject in its row: the file ready, its size and a description a user reads. */
export async function finishDawprojectFile(
	accountId: string,
	fileId: string,
	data: { url: string; sizeBytes: number; description: string },
) {
	const [row] = await db
		.update(songFile)
		.set({ ...data, status: "ready" })
		.where(and(eq(songFile.accountId, accountId), eq(songFile.id, fileId)))
		.returning({ id: songFile.id, shareCode: songFile.shareCode, title: songFile.title });
	return row ?? null;
}

/** A DAWproject attachment to open in Dawn (`/multitrack-recorder?open=<id>`): its account (the caller checks the viewer edits it), file and name. */
export async function dawprojectFileToOpen(fileId: string) {
	const row = await db.query.songFile.findFirst({
		where: and(
			eq(songFile.id, fileId),
			eq(songFile.status, "ready"),
			eq(songFile.kind, "dawproject"),
		),
		columns: { accountId: true, url: true, filename: true, title: true },
	});
	return row ?? null;
}

/**
 * Moves a file to a song of its project, or back to the project level
 * (`songId` null). The blob stays where it is: pathnames are ID-based and
 * the share code is the permanent address. A file leaving a song is no
 * longer a score (`isNotation` cleared). Null for a file the account lacks
 * or a song outside the file's project, "full" when the target has no room.
 */
export async function attachFile(accountId: string, fileId: string, songId: string | null) {
	const f = await db.query.songFile.findFirst({
		where: and(eq(songFile.accountId, accountId), eq(songFile.id, fileId)),
	});
	if (!f) return null;
	if (f.songId === songId) return f;
	if (songId && !(await songInProject(accountId, f.projectId, songId))) return null;
	if (!(await fileRoom(f.projectId, songId))) return "full" as const;
	const [row] = await db
		.update(songFile)
		.set({ songId, isNotation: f.songId ? false : f.isNotation })
		.where(and(eq(songFile.accountId, accountId), eq(songFile.id, fileId)))
		.returning();
	return row ?? null;
}

/**
 * A score file's stored read (docs/audio-engine.md, "The chart read is
 * stored"): the row of a ready notation PDF or image of the account, with
 * its read and whether a member corrected it; null for any other file.
 */
export async function chartReadOfFile(accountId: string, fileId: string) {
	const row = await db.query.songFile.findFirst({
		where: and(
			eq(songFile.accountId, accountId),
			eq(songFile.id, fileId),
			eq(songFile.status, "ready"),
			eq(songFile.isNotation, true),
			inArray(songFile.kind, ["pdf", "image"]),
		),
		columns: {
			id: true,
			songId: true,
			url: true,
			filename: true,
			kind: true,
			chartRead: true,
			chartReadEdited: true,
		},
	});
	return row ? { ...row, kind: row.kind as "pdf" | "image" } : null;
}

/**
 * Stores a score's read: the model's (`edited` false) or a member's
 * correction (`edited` true); `text` null with `edited` false clears it, so
 * the next check reads the file again. Null for a file the account lacks.
 */
export async function saveChartRead(
	accountId: string,
	fileId: string,
	text: string | null,
	edited: boolean,
) {
	const [row] = await db
		.update(songFile)
		.set({ chartRead: text, chartReadEdited: edited })
		.where(and(eq(songFile.accountId, accountId), eq(songFile.id, fileId)))
		.returning({ chartRead: songFile.chartRead, chartReadEdited: songFile.chartReadEdited });
	return row ?? null;
}

/** A file's URLs as a page may send them (presigned for a private store), like `presentSongFiles`. */
async function presentFile<F extends { url: string; thumbnailUrl: string | null }>(
	f: F,
): Promise<F> {
	return {
		...f,
		url: (await presentUrl(f.url)) ?? f.url,
		thumbnailUrl: await presentUrl(f.thumbnailUrl),
	};
}

/**
 * The project page's library (docs/uploads-and-blob.md, "Attachments"):
 * every ready file of the project, song-level and project-level, newest
 * first, each with the song it is attached to (null at the project level)
 * and URLs the browser may fetch.
 */
export async function listProjectFiles(accountId: string, projectId: string) {
	const rows = await db.query.songFile.findMany({
		where: and(
			eq(songFile.accountId, accountId),
			eq(songFile.projectId, projectId),
			eq(songFile.status, "ready"),
		),
		orderBy: [desc(songFile.createdAt)],
		with: { song: { columns: { id: true, title: true, slug: true } } },
	});
	return Promise.all(rows.map((r) => presentFile({ ...r, song: r.song ?? null })));
}

/**
 * The project's scores (docs/uploads-and-blob.md, "Notation files"): every
 * ready notation file of the project's active songs, newest first, with
 * its song and the state of its rendered PDF, URLs presented (the PDF's
 * only once it is ready).
 */
export async function listProjectScores(accountId: string, projectId: string) {
	const songs = await db
		.select({ id: song.id })
		.from(song)
		.where(
			and(eq(song.accountId, accountId), eq(song.projectId, projectId), eq(song.status, "active")),
		);
	if (songs.length === 0) return [];
	const rows = await db.query.songNotation.findMany({
		where: and(
			eq(songNotation.accountId, accountId),
			inArray(
				songNotation.songId,
				songs.map((s) => s.id),
			),
			eq(songNotation.status, "ready"),
		),
		orderBy: [desc(songNotation.createdAt)],
		with: { song: { columns: { id: true, title: true, slug: true } } },
	});
	return Promise.all(
		rows.map(async (n) => ({
			...(await presentFile(n)),
			pdfUrl: n.pdfStatus === "ready" ? await presentUrl(n.pdfUrl) : null,
		})),
	);
}

/**
 * What the documentation PDF needs of a song (src/lib/server/documentation.ts),
 * unscoped by id like `songForMix`: the route checks the view rules on it.
 */
export async function songForDocumentation(songId: string) {
	const row = await db.query.song.findFirst({
		where: and(eq(song.id, songId), eq(song.status, "active")),
		columns: {
			id: true,
			accountId: true,
			projectId: true,
			isPrivate: true,
			title: true,
			version: true,
			lyricsMarkdown: true,
			chartMarkdown: true,
			notesMarkdown: true,
			// The declared tempo, for the MIDI chart (`songChartTempo`).
			changes: true,
		},
		with: {
			project: { columns: { name: true, isPrivate: true, isRestricted: true } },
			// Its notation, merged after the text (documentation.ts, `notationPartsOf`).
			notation: {
				where: eq(songNotation.status, "ready"),
				orderBy: [asc(songNotation.createdAt)],
				columns: { id: true, pdfUrl: true, pdfStatus: true },
			},
			files: {
				where: and(eq(songFile.status, "ready"), eq(songFile.isNotation, true)),
				orderBy: [asc(songFile.createdAt)],
				columns: { id: true, url: true, kind: true, filename: true },
			},
		},
	});
	return row ?? null;
}

/**
 * What the project downloads need (src/lib/server/documentation.ts): the
 * project with its active songs in page order, each with its documents,
 * its ready scores and the files marked as notation. Scoped to the account.
 */
export async function projectForDocumentation(accountId: string, projectId: string) {
	const row = await db.query.project.findFirst({
		where: and(eq(project.accountId, accountId), eq(project.id, projectId)),
		columns: { id: true, name: true, slug: true, isPrivate: true, isRestricted: true },
		with: {
			songs: {
				where: eq(song.status, "active"),
				orderBy: [asc(song.sortOrder), asc(song.title)],
				columns: {
					id: true,
					projectId: true,
					isPrivate: true,
					title: true,
					slug: true,
					version: true,
					lyricsMarkdown: true,
					chartMarkdown: true,
					notesMarkdown: true,
				},
				with: {
					notation: {
						where: eq(songNotation.status, "ready"),
						orderBy: [asc(songNotation.createdAt)],
						columns: {
							id: true,
							title: true,
							filename: true,
							url: true,
							pdfUrl: true,
							pdfStatus: true,
						},
					},
					files: {
						where: and(eq(songFile.status, "ready"), eq(songFile.isNotation, true)),
						orderBy: [asc(songFile.createdAt)],
						columns: { id: true, title: true, filename: true, url: true, kind: true },
					},
				},
			},
		},
	});
	return row ?? null;
}

/** The reserved row's pathname and kind, for the ready route to check the stored bytes against. */
export async function findFileById(accountId: string, fileId: string) {
	const row = await db.query.songFile.findFirst({
		where: and(eq(songFile.accountId, accountId), eq(songFile.id, fileId)),
		columns: { pathname: true, kind: true },
	});
	return row ?? null;
}

export function findUploadingFile(accountId: string, pathname: string) {
	return db.query.songFile.findFirst({
		where: and(
			eq(songFile.accountId, accountId),
			eq(songFile.pathname, pathname),
			eq(songFile.status, "uploading"),
		),
	});
}

/** Vercel's completion webhook (production only): the URL lands even if the browser's own report never does; the bytes are checked when it does. */
export async function recordFileUrl(pathname: string, url: string) {
	await db
		.update(songFile)
		.set({ url })
		.where(and(eq(songFile.pathname, pathname), eq(songFile.status, "uploading")));
}

/** Step 3: the file checked, the thumbnail stored, the row ready. */
export async function markFileReady(
	accountId: string,
	fileId: string,
	data: {
		url: string;
		pageCount: number | null;
		thumbnailUrl: string | null;
		thumbnailPathname: string | null;
	},
) {
	const [row] = await db
		.update(songFile)
		.set({ ...data, status: "ready" })
		.where(and(eq(songFile.accountId, accountId), eq(songFile.id, fileId)))
		.returning();
	return row ?? null;
}

/** The upload was not what its name said (or never finished): the row goes, and whatever landed. */
export async function failFile(accountId: string, fileId: string) {
	const [row] = await db
		.delete(songFile)
		.where(and(eq(songFile.accountId, accountId), eq(songFile.id, fileId)))
		.returning({ url: songFile.url, thumbnailUrl: songFile.thumbnailUrl });
	if (row) await deleteBlobs([row.url, row.thumbnailUrl ?? ""]);
}

/** Title and description; `isNotation` only when the caller sets it. */
export async function updateFile(
	accountId: string,
	fileId: string,
	fields: { title: string; description: string; isNotation?: boolean },
) {
	const { isNotation, ...words } = fields;
	const [row] = await db
		.update(songFile)
		.set(isNotation === undefined ? words : { ...words, isNotation })
		.where(and(eq(songFile.accountId, accountId), eq(songFile.id, fileId)))
		.returning();
	return row ?? null;
}

export async function deleteFile(accountId: string, fileId: string) {
	const [row] = await db
		.delete(songFile)
		.where(and(eq(songFile.accountId, accountId), eq(songFile.id, fileId)))
		.returning({ url: songFile.url, thumbnailUrl: songFile.thumbnailUrl });
	if (!row) return false;
	await deleteBlobs([row.url, row.thumbnailUrl ?? ""]);
	return true;
}

/** The file a permanent link names (`/f/<code>`), ready ones only, with the type to serve it as (from its name: the table stores none). */
export async function fileByShareCode(code: string) {
	const row = await db.query.songFile.findFirst({
		where: and(eq(songFile.shareCode, code), eq(songFile.status, "ready")),
		columns: { url: true, filename: true, title: true, kind: true },
	});
	return row ? { ...row, contentType: FILE_CONTENT_TYPE_OF(row.filename) } : null;
}

/**
 * An audio attachment as a demo of its song ("Use as demo"): a new demo row
 * with the file copied under the song's demos in the song's store, ready at
 * once like a recording added to a song (`copyRecordingToSong`); the caller
 * schedules the playback rendition. The attachment stays. Null when the
 * file is not the account's, not ready or not audio; "full" at the demos cap.
 */
export async function createDemoFromFile(accountId: string, userId: string, fileId: string) {
	const f = await db.query.songFile.findFirst({
		where: and(
			eq(songFile.accountId, accountId),
			eq(songFile.id, fileId),
			eq(songFile.status, "ready"),
			eq(songFile.kind, "audio"),
		),
	});
	// A project-level file has no song to be a demo of.
	if (!f?.songId) return null;
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(demo)
		.where(eq(demo.songId, f.songId));
	if (n >= MAX_DEMOS_PER_SONG) return "full" as const;
	const access = (await accessOfSongId(f.songId)) ?? "public";
	const id = nanoid();
	const pathname = demoPathname(accountId, f.songId, id, f.filename);
	const url = await copyBlob(f.url, pathname, access);
	const [row] = await db
		.insert(demo)
		.values({
			id,
			accountId,
			songId: f.songId,
			label: labelFromFilename(f.filename),
			status: "ready",
			url,
			pathname,
			filename: f.filename,
			contentType: demoContentType(f.filename) ?? FILE_CONTENT_TYPE_OF(f.filename),
			sizeBytes: f.sizeBytes,
			uploadedBy: userId,
		})
		.returning({ id: demo.id });
	return row;
}

/** What a song's documents may mention by `@name` (utils/mentionTargets.ts): its ready attachments and notation files, and its demos. */
export async function songMentionSources(accountId: string, songId: string) {
	const [files, notation, demos] = await Promise.all([
		db.query.songFile.findMany({
			where: and(eq(songFile.accountId, accountId), eq(songFile.songId, songId)),
			columns: { status: true, title: true, filename: true, shareCode: true },
		}),
		db.query.songNotation.findMany({
			where: and(eq(songNotation.accountId, accountId), eq(songNotation.songId, songId)),
			columns: { status: true, title: true, filename: true, shareCode: true },
		}),
		db.query.demo.findMany({
			where: and(eq(demo.accountId, accountId), eq(demo.songId, songId)),
			columns: { id: true, label: true },
		}),
	]);
	return { files, notation, demos };
}

// ---- Notation files attached to songs (docs/uploads-and-blob.md, "Notation files") ----

/** Step 1 of a notation upload: the row in `uploading` state with its pathname and share code; null for a song the account lacks, "full" at the cap. */
export async function createNotation(
	accountId: string,
	userId: string,
	songId: string,
	file: { filename: string; sizeBytes: number; format: NotationFormat },
) {
	const s = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true },
	});
	if (!s) return null;
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(songNotation)
		.where(eq(songNotation.songId, songId));
	if (n >= MAX_NOTATION_PER_SONG) return "full" as const;
	const id = nanoid();
	const [row] = await db
		.insert(songNotation)
		.values({
			id,
			accountId,
			songId,
			title: labelFromFilename(file.filename),
			format: file.format,
			url: "",
			pathname: notationPathname(accountId, songId, id, file.filename),
			filename: file.filename,
			contentType: NOTATION_CONTENT_TYPE_OF[file.format],
			sizeBytes: file.sizeBytes,
			shareCode: nanoid(16),
			uploadedBy: userId,
		})
		.returning();
	return row;
}

export function findUploadingNotation(accountId: string, pathname: string) {
	return db.query.songNotation.findFirst({
		where: and(
			eq(songNotation.accountId, accountId),
			eq(songNotation.pathname, pathname),
			eq(songNotation.status, "uploading"),
		),
	});
}

/** Vercel's completion webhook (production only): the URL lands even if the browser's own report never does; the bytes are checked when it does. */
export async function recordNotationUrl(pathname: string, url: string) {
	await db
		.update(songNotation)
		.set({ url })
		.where(and(eq(songNotation.pathname, pathname), eq(songNotation.status, "uploading")));
}

/** Step 3: the file checked, the thumbnail stored, the row ready; the PDF is owed (`pdfStatus` pending), the caller schedules it. */
export async function markNotationReady(
	accountId: string,
	notationId: string,
	data: {
		url: string;
		pageCount: number | null;
		thumbnailUrl: string | null;
		thumbnailPathname: string | null;
	},
) {
	const [row] = await db
		.update(songNotation)
		.set({ ...data, status: "ready", pdfStatus: "pending" })
		.where(and(eq(songNotation.accountId, accountId), eq(songNotation.id, notationId)))
		.returning();
	return row ?? null;
}

/** The upload was not MusicXML (or never finished): the row goes, and whatever landed. */
export async function failNotation(accountId: string, notationId: string) {
	const [row] = await db
		.delete(songNotation)
		.where(and(eq(songNotation.accountId, accountId), eq(songNotation.id, notationId)))
		.returning({
			url: songNotation.url,
			thumbnailUrl: songNotation.thumbnailUrl,
			pdfUrl: songNotation.pdfUrl,
		});
	if (row) await deleteBlobs([row.url, row.thumbnailUrl ?? "", row.pdfUrl ?? ""]);
}

export async function updateNotation(
	accountId: string,
	notationId: string,
	fields: { title: string; description: string },
) {
	const [row] = await db
		.update(songNotation)
		.set(fields)
		.where(and(eq(songNotation.accountId, accountId), eq(songNotation.id, notationId)))
		.returning();
	return row ?? null;
}

/** The file, its thumbnail and its rendered PDF gone from the store and the song. */
export async function deleteNotation(accountId: string, notationId: string) {
	const [row] = await db
		.delete(songNotation)
		.where(and(eq(songNotation.accountId, accountId), eq(songNotation.id, notationId)))
		.returning({
			url: songNotation.url,
			thumbnailUrl: songNotation.thumbnailUrl,
			pdfUrl: songNotation.pdfUrl,
		});
	if (!row) return false;
	await deleteBlobs([row.url, row.thumbnailUrl ?? "", row.pdfUrl ?? ""]);
	return true;
}

/** The notation file a permanent link names (`/f/<code>`), ready ones only, with its PDF when that is ready too. */
export function notationByShareCode(code: string) {
	return db.query.songNotation.findFirst({
		where: and(eq(songNotation.shareCode, code), eq(songNotation.status, "ready")),
		columns: {
			url: true,
			filename: true,
			title: true,
			format: true,
			contentType: true,
			pdfUrl: true,
			pdfStatus: true,
		},
	});
}

/** A notation file of the account, for "Chart from score" (files.remote.ts `chartFromScore`); null when another tenant's or missing. */
export async function notationForImport(accountId: string, id: string) {
	const row = await db.query.songNotation.findFirst({
		where: and(eq(songNotation.accountId, accountId), eq(songNotation.id, id)),
		columns: { id: true, songId: true, url: true, format: true, filename: true, status: true },
	});
	return row ?? null;
}

/** An attachment of the account, for "Chart from MIDI" (files.remote.ts `chartFromMidi`), which checks its kind and status; null when another tenant's or missing. */
export async function midiFileForImport(accountId: string, id: string) {
	const row = await db.query.songFile.findFirst({
		where: and(eq(songFile.accountId, accountId), eq(songFile.id, id)),
		columns: {
			id: true,
			songId: true,
			url: true,
			filename: true,
			title: true,
			status: true,
			kind: true,
		},
	});
	return row ?? null;
}

/** What the jobs function needs to engrave a notation file's PDF (src/lib/server/notationPdf.ts); by id alone, as a job has no account. */
export function notationForPdf(notationId: string) {
	return db.query.songNotation.findFirst({
		where: eq(songNotation.id, notationId),
		columns: {
			id: true,
			accountId: true,
			songId: true,
			status: true,
			url: true,
			pathname: true,
			filename: true,
			pdfUrl: true,
			pdfStatus: true,
		},
	});
}

/** The rendered PDF's place on the row: where it landed and that it is ready, or that the render failed. */
export async function setNotationPdf(
	notationId: string,
	data: { pdfUrl: string; pdfPathname: string; pdfStatus: "ready" } | { pdfStatus: "failed" },
) {
	await db.update(songNotation).set(data).where(eq(songNotation.id, notationId));
}

export function findUploadingDemo(accountId: string, pathname: string) {
	return db.query.demo.findFirst({
		where: and(
			eq(demo.accountId, accountId),
			eq(demo.pathname, pathname),
			eq(demo.status, "uploading"),
		),
	});
}

/** Step 3: the browser reports the blob URL; the row becomes ready. */
export async function markDemoReady(accountId: string, demoId: string, url: string) {
	const [row] = await db
		.update(demo)
		.set({ status: "ready", url })
		.where(and(eq(demo.accountId, accountId), eq(demo.id, demoId)))
		.returning({ id: demo.id });
	return row ?? null;
}

/** Production backstop from Vercel's completion webhook. */
export async function recordDemoUrl(pathname: string, url: string) {
	await db
		.update(demo)
		.set({ url, status: "ready" })
		.where(and(eq(demo.pathname, pathname), eq(demo.status, "uploading")));
}

export async function deleteDemo(accountId: string, demoId: string) {
	const [row] = await db
		.delete(demo)
		.where(and(eq(demo.accountId, accountId), eq(demo.id, demoId)))
		.returning({ url: demo.url, playbackUrl: demo.playbackUrl });
	if (!row) return false;
	await deleteCommentRows(eq(comment.demoId, demoId));
	// Turso keeps no foreign keys: a link made for the demo falls back to the song (`share_link.demo_id` is "set null").
	await db.update(shareLink).set({ demoId: null }).where(eq(shareLink.demoId, demoId));
	await deleteBlobs([row.url, row.playbackUrl ?? ""]);
	return true;
}

/**
 * Which of a song's demos with an MP3 still want their waveform measured
 * (docs/uploads-and-blob.md, "Demos" review): no peaks yet and no measuring
 * under way (or one that stalled). A visit with nothing to do posts nothing.
 */
export function demosWantingPeaks(
	demos: {
		id: string;
		playbackStatus: PlaybackStatus | null;
		peaks: number[] | null;
		peaksStartedAt: Date | null;
	}[],
	now = Date.now(),
) {
	return demos
		.filter((d) => d.playbackStatus === "ready" && d.peaks === null)
		.filter((d) => now - (d.peaksStartedAt?.getTime() ?? 0) > PLAYBACK_STALE_MS)
		.map((d) => d.id);
}

/** The lock on measuring a demo's waveform: the row with its MP3, once, unless an earlier claim stalled. */
export async function claimDemoPeaks(demoId: string) {
	const now = new Date();
	const [row] = await db
		.update(demo)
		.set({ peaksStartedAt: now })
		.where(
			and(
				eq(demo.id, demoId),
				eq(demo.playbackStatus, "ready"),
				isNull(demo.peaks),
				sql`(${demo.peaksStartedAt} is null or ${demo.peaksStartedAt} < ${now.getTime() - PLAYBACK_STALE_MS})`,
			),
		)
		.returning({ id: demo.id, playbackUrl: demo.playbackUrl });
	return row?.playbackUrl ? { id: row.id, url: row.playbackUrl } : null;
}
export async function finishDemoPeaks(
	demoId: string,
	r: { peaks: number[]; durationSeconds: number },
) {
	await db
		.update(demo)
		.set({ peaks: r.peaks, durationSeconds: r.durationSeconds })
		.where(eq(demo.id, demoId));
}

/** Which of a song's ready demos still want an MP3 (same rules as stems' renditions). */
export function demosWantingPlayback(
	demos: {
		id: string;
		status: string;
		url: string;
		playbackStatus: PlaybackStatus | null;
		playbackStartedAt: Date | null;
	}[],
	now = Date.now(),
) {
	return stemsWantingPlayback(demos, now);
}

export async function claimDemoPlayback(demoId: string) {
	const now = new Date();
	const [row] = await db
		.update(demo)
		.set({ playbackStatus: "pending", playbackStartedAt: now })
		.where(
			and(
				eq(demo.id, demoId),
				eq(demo.status, "ready"),
				sql`(${demo.playbackStatus} is null
					or (${demo.playbackStatus} = 'failed' and ${demo.playbackStartedAt} < ${now.getTime() - PLAYBACK_RETRY_MS})
					or (${demo.playbackStatus} = 'pending' and ${demo.playbackStartedAt} < ${now.getTime() - PLAYBACK_STALE_MS}))`,
			),
		)
		.returning({
			id: demo.id,
			url: demo.url,
			pathname: demo.pathname,
			playbackUrl: demo.playbackUrl,
			sizeBytes: demo.sizeBytes,
		});
	return row ?? null;
}

export async function finishDemoPlayback(
	demoId: string,
	r: { url: string; pathname: string; bytes: number; peaks?: number[]; durationSeconds?: number },
) {
	await db
		.update(demo)
		.set({
			playbackStatus: "ready",
			playbackUrl: r.url,
			playbackPathname: r.pathname,
			playbackBytes: r.bytes,
			...(r.peaks ? { peaks: r.peaks, durationSeconds: r.durationSeconds ?? null } : {}),
		})
		.where(eq(demo.id, demoId));
}

export async function failDemoPlayback(demoId: string) {
	await db.update(demo).set({ playbackStatus: "failed" }).where(eq(demo.id, demoId));
}

// ---- mixes (docs/mixes.md) ------------------------------------------------

/** Step 1 of a mix upload: the row with the next version number, its pathname and the label from the filename; "full" at the ceiling. */
export async function createMix(
	accountId: string,
	userId: string,
	songId: string,
	file: NewStemFile,
) {
	const s = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true },
	});
	if (!s) return null;
	const [{ n, top }] = await db
		.select({ n: sql<number>`count(*)`, top: sql<number | null>`max(${songMix.version})` })
		.from(songMix)
		.where(eq(songMix.songId, songId));
	if (n >= MAX_MIXES_PER_SONG) return "full" as const;
	const id = nanoid();
	const [row] = await db
		.insert(songMix)
		.values({
			id,
			accountId,
			songId,
			version: (top ?? 0) + 1,
			label: labelFromFilename(file.filename),
			url: "",
			pathname: songMixPathname(accountId, songId, id, file.filename),
			filename: file.filename,
			contentType: file.contentType,
			sizeBytes: file.sizeBytes,
			uploadedBy: userId,
		})
		.returning();
	return row;
}

export function findUploadingMix(accountId: string, pathname: string) {
	return db.query.songMix.findFirst({
		where: and(
			eq(songMix.accountId, accountId),
			eq(songMix.pathname, pathname),
			eq(songMix.status, "uploading"),
		),
	});
}

/** Step 3: the browser reports the blob URL and what it decoded (null when it could not); the row becomes ready. */
export async function markMixReady(
	accountId: string,
	mixId: string,
	url: string,
	decoded: { durationSeconds: number | null; peaks: number[] | null },
) {
	const [row] = await db
		.update(songMix)
		.set({ status: "ready", url, durationSeconds: decoded.durationSeconds, peaks: decoded.peaks })
		.where(and(eq(songMix.accountId, accountId), eq(songMix.id, mixId)))
		.returning({ id: songMix.id, songId: songMix.songId, label: songMix.label });
	return row ?? null;
}

/** Production backstop from Vercel's completion webhook. */
export async function recordMixUrl(pathname: string, url: string) {
	await db
		.update(songMix)
		.set({ url, status: "ready" })
		.where(and(eq(songMix.pathname, pathname), eq(songMix.status, "uploading")));
}

/** Who a mix belongs to, for the remote functions' checks. */
export async function mixOwnership(id: string) {
	return db.query.songMix.findFirst({
		where: eq(songMix.id, id),
		columns: { id: true, accountId: true, songId: true, version: true, label: true },
	});
}

export async function renameMix(accountId: string, mixId: string, label: string) {
	const [row] = await db
		.update(songMix)
		.set({ label })
		.where(and(eq(songMix.accountId, accountId), eq(songMix.id, mixId)))
		.returning({ id: songMix.id, label: songMix.label });
	return row ?? null;
}

/** The engineer's notes, markdown; the page renders them. */
export async function setMixNotes(accountId: string, mixId: string, notes: string) {
	const [row] = await db
		.update(songMix)
		.set({ notes })
		.where(and(eq(songMix.accountId, accountId), eq(songMix.id, mixId)))
		.returning({ id: songMix.id, notes: songMix.notes });
	return row ?? null;
}

/** The mix, its comments (with their revisions) and its blobs go. */
export async function deleteMix(accountId: string, mixId: string) {
	const [row] = await db
		.delete(songMix)
		.where(and(eq(songMix.accountId, accountId), eq(songMix.id, mixId)))
		.returning({ url: songMix.url, playbackUrl: songMix.playbackUrl });
	if (!row) return false;
	await deleteCommentRows(eq(comment.mixId, mixId));
	// A link made for the mix falls back to the song, as a deleted demo's does (Turso runs no `set null`).
	await db.update(shareLink).set({ mixId: null }).where(eq(shareLink.mixId, mixId));
	await deleteBlobs([row.url, row.playbackUrl ?? ""]);
	return true;
}

/** Which of a song's ready mixes still want an MP3 (the demos' rules). */
export function mixesWantingPlayback(
	mixes: {
		id: string;
		status: string;
		url: string;
		playbackStatus: PlaybackStatus | null;
		playbackStartedAt: Date | null;
	}[],
	now = Date.now(),
) {
	return stemsWantingPlayback(mixes, now);
}

export async function claimMixPlayback(mixId: string) {
	const now = new Date();
	const [row] = await db
		.update(songMix)
		.set({ playbackStatus: "pending", playbackStartedAt: now })
		.where(
			and(
				eq(songMix.id, mixId),
				eq(songMix.status, "ready"),
				sql`(${songMix.playbackStatus} is null
					or (${songMix.playbackStatus} = 'failed' and ${songMix.playbackStartedAt} < ${now.getTime() - PLAYBACK_RETRY_MS})
					or (${songMix.playbackStatus} = 'pending' and ${songMix.playbackStartedAt} < ${now.getTime() - PLAYBACK_STALE_MS}))`,
			),
		)
		.returning({
			id: songMix.id,
			url: songMix.url,
			pathname: songMix.pathname,
			playbackUrl: songMix.playbackUrl,
			sizeBytes: songMix.sizeBytes,
		});
	return row ?? null;
}

export async function finishMixPlayback(
	mixId: string,
	r: { url: string; pathname: string; bytes: number },
) {
	await db
		.update(songMix)
		.set({
			playbackStatus: "ready",
			playbackUrl: r.url,
			playbackPathname: r.pathname,
			playbackBytes: r.bytes,
		})
		.where(eq(songMix.id, mixId));
}

export async function failMixPlayback(mixId: string) {
	await db.update(songMix).set({ playbackStatus: "failed" }).where(eq(songMix.id, mixId));
}

// ---- scratch recordings (docs/demo-recording.md) ---------------------------

/** Step 1 of a recording upload: the row, its pathname and the store it goes to. */
/** A new idea: a title and an empty note board; takes come later. */
export async function createIdea(
	accountId: string,
	userId: string,
	title: string,
	kind: IdeaKind = "idea",
) {
	const [row] = await db
		.insert(idea)
		.values({ accountId, createdBy: userId, title: title.trim() || "Untitled", kind })
		.returning();
	return row;
}

/** A loop exported into the recorder's list (kind "idea"), or hidden again (docs/looper.md, "Save and Export"). */
export async function setIdeaKind(accountId: string, ideaId: string, kind: IdeaKind) {
	const [row] = await db
		.update(idea)
		.set({ kind })
		.where(and(eq(idea.accountId, accountId), eq(idea.id, ideaId)))
		.returning({ id: idea.id });
	return !!row;
}

/**
 * Ideas are the user's own within the account: other members do not see
 * them until a take is added to a song (a share feature may come later).
 */
export async function userOwnsIdea(accountId: string, userId: string, ideaId: string) {
	const row = await db.query.idea.findFirst({
		where: and(eq(idea.accountId, accountId), eq(idea.id, ideaId), eq(idea.createdBy, userId)),
		columns: { id: true },
	});
	return !!row;
}

/** A take is the user's when its idea is. */
export async function userOwnsRecording(accountId: string, userId: string, recordingId: string) {
	const row = await db.query.recording.findFirst({
		where: and(eq(recording.accountId, accountId), eq(recording.id, recordingId)),
		columns: { ideaId: true },
	});
	return !!row?.ideaId && (await userOwnsIdea(accountId, userId, row.ideaId));
}

/** The user's ideas, whichever account they were recorded in (ideas are the user's own), newest first, each with its ready takes in order and URLs the browser may fetch. */
export async function listUserIdeas(userId: string) {
	const rows = await db.query.idea.findMany({
		where: eq(idea.createdBy, userId),
		orderBy: [desc(idea.createdAt)],
		with: {
			takes: {
				where: eq(recording.status, "ready"),
				orderBy: [asc(recording.takeNumber), asc(recording.createdAt)],
				with: {
					stems: {
						where: eq(recordingStem.status, "ready"),
						orderBy: [asc(recordingStem.sortOrder)],
						columns: { id: true, label: true },
					},
				},
			},
		},
	});
	return Promise.all(
		rows.map(async (i) => ({
			...i,
			takes: await Promise.all(
				i.takes.map(async (t) => ({
					...t,
					url: (await presentUrl(t.url)) ?? t.url,
					playbackUrl: await presentUrl(t.playbackUrl),
					codec: t.codec,
				})),
			),
		})),
	);
}

export async function renameIdea(accountId: string, ideaId: string, title: string) {
	const [row] = await db
		.update(idea)
		.set({ title })
		.where(and(eq(idea.accountId, accountId), eq(idea.id, ideaId)))
		.returning({ id: idea.id });
	return !!row;
}

/**
 * The idea's instrument settings (IdeaInstrumentsDataSchema), stored as
 * JSON, an instrument at a time: a null leaves what the idea holds for
 * that instrument (a take recorded with one instrument's switch off keeps
 * the other's earlier settings). Returns what the idea now holds, or null
 * when there is no such idea.
 */
export async function setIdeaInstruments(
	accountId: string,
	ideaId: string,
	instruments: IdeaInstruments,
): Promise<IdeaInstruments | null> {
	const row = await db.query.idea.findFirst({
		where: and(eq(idea.accountId, accountId), eq(idea.id, ideaId)),
		columns: { instruments: true },
	});
	if (!row) return null;
	const had = parseIdeaInstruments(row.instruments);
	const next: IdeaInstruments = {
		drums: instruments.drums ?? had?.drums ?? null,
		piano: instruments.piano ?? had?.piano ?? null,
		looper: instruments.looper ?? had?.looper ?? null,
		chords: instruments.chords ?? had?.chords ?? null,
	};
	await db
		.update(idea)
		.set({ instruments: JSON.stringify(next) })
		.where(and(eq(idea.accountId, accountId), eq(idea.id, ideaId)));
	return next;
}

/**
 * The user's loops (docs/looper.md, "Export and Load"): the takes whose
 * idea came from the looper (its `instruments.looper` is set), newest
 * first, with how many sources they carry; each export makes an idea of
 * its own, so a loop is one take.
 */
export async function listUserLoops(userId: string) {
	const rows = await db.query.idea.findMany({
		where: and(eq(idea.createdBy, userId), like(idea.instruments, '%"looper":{%')),
		orderBy: [desc(idea.createdAt)],
		with: {
			takes: {
				where: eq(recording.status, "ready"),
				orderBy: [asc(recording.takeNumber)],
				columns: { id: true, createdAt: true },
				with: { stems: { where: eq(recordingStem.status, "ready"), columns: { id: true } } },
			},
		},
	});
	return rows.flatMap((i) => {
		const settings = parseIdeaInstruments(i.instruments)?.looper;
		const take = i.takes[0];
		if (!settings || !take) return [];
		return [
			{
				id: take.id,
				ideaId: i.id,
				kind: i.kind,
				title: i.title,
				createdAt: take.createdAt,
				layers: take.stems.length,
				bpm: settings.bpm,
				bars: settings.bars,
			},
		];
	});
}

/** A take's own file and its sources with URLs the browser may fetch, and the loop's settings when the take came from the looper, for the looper to load or import (the caller checked ownership). */
export async function loopSources(accountId: string, recordingId: string) {
	const rec = await db.query.recording.findFirst({
		where: and(eq(recording.accountId, accountId), eq(recording.id, recordingId)),
		columns: { id: true, url: true, durationSeconds: true, title: true, takeNumber: true },
		with: {
			idea: { columns: { id: true, kind: true, title: true, notes: true, instruments: true } },
			stems: { where: eq(recordingStem.status, "ready"), orderBy: [asc(recordingStem.sortOrder)] },
		},
	});
	if (!rec) return null;
	const settings = parseIdeaInstruments(rec.idea?.instruments ?? null)?.looper ?? null;
	return {
		settings,
		idea: rec.idea
			? { id: rec.idea.id, kind: rec.idea.kind, title: rec.idea.title, notes: rec.idea.notes }
			: null,
		// The take as recorded (the lossless source, which the browser decodes itself), for an import as one layer.
		mix: {
			url: (await presentUrl(rec.url)) ?? rec.url,
			durationSeconds: rec.durationSeconds,
			title: rec.title || `Take ${rec.takeNumber}`,
		},
		sources: await Promise.all(
			rec.stems.map(async (s) => ({
				label: s.label,
				sortOrder: s.sortOrder,
				url: (await presentUrl(s.url)) ?? s.url,
			})),
		),
	};
}

/** The column's JSON as settings; a row from before the column, or one that fails the schema, holds nothing. */
export function parseIdeaInstruments(json: string | null): IdeaInstruments | null {
	if (!json) return null;
	try {
		const r = v.safeParse(IdeaInstrumentsDataSchema, JSON.parse(json));
		return r.success ? r.output : null;
	} catch {
		return null;
	}
}

/** One of the idea's documents, saved whole; false without the idea in the account. */
async function setIdeaDoc(
	accountId: string,
	ideaId: string,
	doc: { notes: string } | { chart: string },
) {
	const [row] = await db
		.update(idea)
		.set(doc)
		.where(and(eq(idea.accountId, accountId), eq(idea.id, ideaId)))
		.returning({ id: idea.id });
	return !!row;
}

export function setIdeaNotes(accountId: string, ideaId: string, notes: string) {
	return setIdeaDoc(accountId, ideaId, { notes });
}

export function setIdeaChart(accountId: string, ideaId: string, chart: string) {
	return setIdeaDoc(accountId, ideaId, { chart });
}

/**
 * Removes the idea when it has neither takes, notes nor a chart (nothing worth
 * keeping): after its last take goes, after its notes are cleared, after a
 * failed upload is discarded. A Studio song (docs/multitrack-recorder.md)
 * also keeps itself alive with a source or a revision. True when it went.
 */
export async function deleteIdeaIfEmpty(accountId: string, ideaId: string) {
	const row = await db.query.idea.findFirst({
		where: and(eq(idea.accountId, accountId), eq(idea.id, ideaId)),
		columns: { notes: true, chart: true },
		with: {
			takes: { columns: { id: true }, limit: 1 },
			sources: { columns: { id: true }, limit: 1 },
			revisions: { columns: { id: true }, limit: 1 },
		},
	});
	if (
		!row ||
		row.notes.trim() ||
		row.chart.trim() ||
		row.takes.length > 0 ||
		row.sources.length > 0 ||
		row.revisions.length > 0
	)
		return false;
	return deleteIdea(accountId, ideaId);
}

/**
 * Sweeps the user's ideas that never got a take or notes and are older than
 * `olderThanMs` (a fresh one may still have its first take uploading).
 * Runs when the recorder page loads.
 */
export async function deleteEmptyIdeas(userId: string, olderThanMs: number) {
	const cutoff = new Date(Date.now() - olderThanMs);
	const rows = await db
		.select({ id: idea.id })
		.from(idea)
		.where(
			and(
				eq(idea.createdBy, userId),
				lt(idea.createdAt, cutoff),
				sql`trim(${idea.notes}) = ''`,
				sql`trim(${idea.chart}) = ''`,
				notExists(
					db.select({ id: recording.id }).from(recording).where(eq(recording.ideaId, idea.id)),
				),
				// A Studio song with a source or a saved arrangement is not empty either.
				notExists(
					db
						.select({ id: studioSource.id })
						.from(studioSource)
						.where(eq(studioSource.ideaId, idea.id)),
				),
				notExists(
					db
						.select({ id: studioRevision.id })
						.from(studioRevision)
						.where(eq(studioRevision.ideaId, idea.id)),
				),
			),
		);
	for (const r of rows) {
		const accountId = await accountOfIdeaRow(r.id);
		if (accountId) await deleteIdea(accountId, r.id);
	}
	return rows.length;
}

/** The account an idea's files are filed under. */
async function accountOfIdeaRow(ideaId: string) {
	const row = await db.query.idea.findFirst({
		where: eq(idea.id, ideaId),
		columns: { accountId: true },
	});
	return row?.accountId ?? null;
}

/** Removes the idea and every take (and a Studio song's sources), files included. */
export async function deleteIdea(accountId: string, ideaId: string) {
	const takes = await db
		.select({ url: recording.url, playbackUrl: recording.playbackUrl })
		.from(recording)
		.where(and(eq(recording.accountId, accountId), eq(recording.ideaId, ideaId)));
	const studioFiles = await db
		.select({ url: studioSource.url })
		.from(studioSource)
		.where(and(eq(studioSource.accountId, accountId), eq(studioSource.ideaId, ideaId)));
	const sources = await db
		.select({ url: recordingStem.url })
		.from(recordingStem)
		.innerJoin(recording, eq(recording.id, recordingStem.recordingId))
		.where(and(eq(recording.accountId, accountId), eq(recording.ideaId, ideaId)));
	const row = await db.query.idea.findFirst({
		where: and(eq(idea.accountId, accountId), eq(idea.id, ideaId)),
		columns: { id: true },
	});
	if (!row) return false;
	await deleteIdeaRows([ideaId]);
	await deleteBlobs([
		...takes.flatMap((t) => [t.url, t.playbackUrl ?? ""]),
		...sources.map((x) => x.url),
		...studioFiles.map((x) => x.url),
	]);
	return true;
}

/** Step 1 of saving a take: the row (numbered after the idea's last take), its pathname and the store it goes to. */
export async function createRecording(
	accountId: string,
	userId: string,
	ideaId: string,
	file: NewStemFile & { title: string; codec: string | null; trimSilence: boolean },
) {
	const owner = await db.query.idea.findFirst({
		where: and(eq(idea.accountId, accountId), eq(idea.id, ideaId)),
		columns: { id: true },
	});
	if (!owner) return null;
	const [{ last }] = await db
		.select({ last: sql<number | null>`max(${recording.takeNumber})` })
		.from(recording)
		.where(eq(recording.ideaId, ideaId));
	const id = nanoid();
	const [row] = await db
		.insert(recording)
		.values({
			id,
			accountId,
			recordedBy: userId,
			ideaId,
			takeNumber: (last ?? 0) + 1,
			title: file.title,
			url: "",
			pathname: recordingPathname(accountId, id, file.filename),
			filename: file.filename,
			contentType: file.contentType,
			sizeBytes: file.sizeBytes,
			codec: file.codec,
			trimSilence: file.trimSilence,
		})
		.returning();
	return row;
}

/** The recording a pathname was reserved for, for the upload handler's ownership check (ideas are the user's own). */
export async function recordingOfPathname(pathname: string) {
	const rec = await db.query.recording.findFirst({
		where: eq(recording.pathname, pathname),
		columns: { id: true, accountId: true },
	});
	if (rec) return rec;
	// a take's source: the take it belongs to.
	const st = await db.query.recordingStem.findFirst({
		where: eq(recordingStem.pathname, pathname),
		columns: { recordingId: true, accountId: true },
	});
	return st ? { id: st.recordingId, accountId: st.accountId } : null;
}

/** a take's source reserved under this pathname, for the upload token. */
export function findUploadingRecordingStem(accountId: string, pathname: string) {
	return db.query.recordingStem.findFirst({
		where: and(
			eq(recordingStem.accountId, accountId),
			eq(recordingStem.pathname, pathname),
			eq(recordingStem.status, "uploading"),
		),
	});
}

/** Step 1 of saving a take's source: the row under its take and the pathname to upload to. */
export async function createRecordingStem(
	accountId: string,
	recordingId: string,
	file: NewStemFile & { label: string; sortOrder: number; codec: string | null },
) {
	const owner = await db.query.recording.findFirst({
		where: and(eq(recording.accountId, accountId), eq(recording.id, recordingId)),
		columns: { id: true },
	});
	if (!owner) return null;
	const id = nanoid();
	const [row] = await db
		.insert(recordingStem)
		.values({
			id,
			accountId,
			recordingId,
			label: file.label,
			sortOrder: file.sortOrder,
			url: "",
			pathname: recordingStemPathname(accountId, recordingId, id, file.filename),
			filename: file.filename,
			contentType: file.contentType,
			sizeBytes: file.sizeBytes,
			codec: file.codec,
		})
		.returning();
	return row;
}

/** Step 3: the browser reports the source's blob URL and the length it timed. */
export async function markRecordingStemReady(
	accountId: string,
	stemId: string,
	url: string,
	durationSeconds: number | null,
) {
	const [row] = await db
		.update(recordingStem)
		.set({ status: "ready", url, durationSeconds })
		.where(and(eq(recordingStem.accountId, accountId), eq(recordingStem.id, stemId)))
		.returning({ id: recordingStem.id, recordingId: recordingStem.recordingId });
	return row ?? null;
}

/** a take's source by id: its account and its take, for the ready route's ownership check. */
export async function recordingStemById(stemId: string) {
	const row = await db.query.recordingStem.findFirst({
		where: eq(recordingStem.id, stemId),
		columns: { accountId: true, recordingId: true },
	});
	return row ?? null;
}

/**
 * The take's sources onto a song as stems (docs/demo-recording.md,
 * "Takes with sources"): each file copied under the song, in the song's
 * store, a `stem` row per source with the source's label, ready at once
 * (the player computes peaks it lacks; the jobs function makes the
 * playback renditions). Null without the take or the song; "full" when the
 * song cannot take them all; "none" when the take has no sources.
 */
export async function copyRecordingStemsToSong(
	recordingAccountId: string,
	userId: string,
	recordingId: string,
	songId: string,
) {
	const rec = await db.query.recording.findFirst({
		where: and(eq(recording.accountId, recordingAccountId), eq(recording.id, recordingId)),
		with: {
			stems: { where: eq(recordingStem.status, "ready"), orderBy: [asc(recordingStem.sortOrder)] },
		},
	});
	if (!rec) return null;
	if (rec.stems.length === 0) return "none" as const;
	const s = await db.query.song.findFirst({
		where: eq(song.id, songId),
		columns: { id: true, accountId: true },
		with: { stems: { where: mainStems, columns: { sortOrder: true } } },
	});
	if (!s) return null;
	if (s.stems.length + rec.stems.length > MAX_STEMS_PER_SONG) return "full" as const;
	const accountId = s.accountId;
	const access = (await accessOfSongId(songId)) ?? "public";
	let sortOrder = s.stems.reduce((m, x) => Math.max(m, x.sortOrder + 1), 0);
	const ids: string[] = [];
	for (const source of rec.stems) {
		const id = nanoid();
		const pathname = stemPathname(accountId, songId, id, source.filename);
		const url = await copyBlob(source.url, pathname, access);
		await db.insert(stem).values({
			id,
			accountId,
			songId,
			label: source.label,
			sortOrder: sortOrder++,
			status: "ready",
			url,
			pathname,
			filename: source.filename,
			contentType: source.contentType,
			sizeBytes: source.sizeBytes,
			durationSeconds: source.durationSeconds,
			uploadedBy: userId,
		});
		ids.push(id);
	}
	await stemsChanged(songId);
	return ids;
}

export function findUploadingRecording(accountId: string, pathname: string) {
	return db.query.recording.findFirst({
		where: and(
			eq(recording.accountId, accountId),
			eq(recording.pathname, pathname),
			eq(recording.status, "uploading"),
		),
	});
}

/** Step 3: the browser reports the blob URL and the length it timed. */
export async function markRecordingReady(
	accountId: string,
	recordingId: string,
	url: string,
	durationSeconds: number | null,
) {
	const [row] = await db
		.update(recording)
		.set({ status: "ready", url, durationSeconds })
		.where(and(eq(recording.accountId, accountId), eq(recording.id, recordingId)))
		.returning({ id: recording.id });
	return row ?? null;
}

/** Production backstop from Vercel's completion webhook. */
export async function recordRecordingUrl(pathname: string, url: string) {
	await db
		.update(recording)
		.set({ url, status: "ready" })
		.where(and(eq(recording.pathname, pathname), eq(recording.status, "uploading")));
	await db
		.update(recordingStem)
		.set({ url, status: "ready" })
		.where(and(eq(recordingStem.pathname, pathname), eq(recordingStem.status, "uploading")));
}

export async function renameRecording(accountId: string, recordingId: string, title: string) {
	const [row] = await db
		.update(recording)
		.set({ title })
		.where(and(eq(recording.accountId, accountId), eq(recording.id, recordingId)))
		.returning({ id: recording.id });
	return !!row;
}

/** A take's star, on or off (docs/demo-recording.md, "Favorite takes"); false when the account has no such take. */
export async function setRecordingFavorite(
	accountId: string,
	recordingId: string,
	favorite: boolean,
) {
	const [row] = await db
		.update(recording)
		.set({ favorite })
		.where(and(eq(recording.accountId, accountId), eq(recording.id, recordingId)))
		.returning({ id: recording.id });
	return !!row;
}

export async function deleteRecording(accountId: string, recordingId: string) {
	const sources = await db
		.delete(recordingStem)
		.where(and(eq(recordingStem.accountId, accountId), eq(recordingStem.recordingId, recordingId)))
		.returning({ url: recordingStem.url });
	const [row] = await db
		.delete(recording)
		.where(and(eq(recording.accountId, accountId), eq(recording.id, recordingId)))
		.returning({
			url: recording.url,
			playbackUrl: recording.playbackUrl,
			ideaId: recording.ideaId,
		});
	if (!row) return null;
	await deleteBlobs([row.url, row.playbackUrl ?? "", ...sources.map((x) => x.url)]);
	return { ideaId: row.ideaId };
}

/**
 * Adds a recording to a song as a demo: the file (and its MP3, when
 * rendered) are copied under the song, in the song's store, so the
 * recording stays in the library and the demo lives and dies with the song.
 */
export async function copyRecordingToSong(
	recordingAccountId: string,
	userId: string,
	recordingId: string,
	songId: string,
) {
	const rec = await db.query.recording.findFirst({
		where: and(
			eq(recording.accountId, recordingAccountId),
			eq(recording.id, recordingId),
			eq(recording.status, "ready"),
		),
	});
	if (!rec) return null;
	// The song may belong to another of the user's accounts (ideas are the user's own): the demo is filed under the song's.
	const s = await db.query.song.findFirst({
		where: eq(song.id, songId),
		columns: { id: true, accountId: true },
	});
	if (!s) return null;
	const accountId = s.accountId;
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(demo)
		.where(eq(demo.songId, songId));
	if (n >= MAX_DEMOS_PER_SONG) return "full" as const;
	const access = (await accessOfSongId(songId)) ?? "public";
	const id = nanoid();
	const pathname = demoPathname(accountId, songId, id, rec.filename);
	const url = await copyBlob(rec.url, pathname, access);
	let playback: { url: string; pathname: string; bytes: number } | null = null;
	if (rec.playbackStatus === "ready" && rec.playbackUrl && rec.playbackPathname) {
		const playbackPath =
			pathname.replace(/\.[a-z0-9]+$/i, "") + `.play-${Date.now().toString(36)}.mp3`;
		playback = {
			url: await copyBlob(rec.playbackUrl, playbackPath, access),
			pathname: playbackPath,
			bytes: rec.playbackBytes ?? 0,
		};
	}
	const [row] = await db
		.insert(demo)
		.values({
			id,
			accountId,
			songId,
			label: rec.title,
			status: "ready",
			url,
			pathname,
			filename: rec.filename,
			contentType: rec.contentType,
			sizeBytes: rec.sizeBytes,
			uploadedBy: userId,
			...(playback
				? {
						playbackStatus: "ready" as const,
						playbackUrl: playback.url,
						playbackPathname: playback.pathname,
						playbackBytes: playback.bytes,
						playbackStartedAt: new Date(),
					}
				: {}),
		})
		.returning({ id: demo.id });
	return row;
}

/**
 * The idea's notes join the song's notes document (a new version, like any
 * edit): appended under a heading naming the idea and take, or the whole
 * document when the song had none. Empty idea notes change nothing.
 */
export async function mergeIdeaNotesIntoSong(
	recordingAccountId: string,
	userId: string,
	songId: string,
	recordingId: string,
) {
	const take = await db.query.recording.findFirst({
		where: and(eq(recording.accountId, recordingAccountId), eq(recording.id, recordingId)),
		with: { idea: { columns: { title: true, notes: true } } },
	});
	const notes = take?.idea?.notes.trim() ?? "";
	if (!take?.idea || !notes) return false;
	// The song may be in another of the user's accounts.
	const s = await db.query.song.findFirst({
		where: eq(song.id, songId),
		columns: { accountId: true, notesMarkdown: true },
	});
	if (!s) return false;
	const label = `${take.idea.title} · Take ${take.takeNumber}${take.title ? ` · ${take.title}` : ""}`;
	const merged = s.notesMarkdown.trim()
		? `${s.notesMarkdown.replace(/\s+$/, "")}\n\n## ${label}\n\n${notes}\n`
		: `${notes}\n`;
	const result = await saveSongDoc(s.accountId, userId, songId, "notes", merged);
	return result.ok;
}

/**
 * The idea's chord chart becomes the song's chart document (a new version,
 * like any edit) when the song has none; a song's own chart is never
 * replaced, and an empty idea chart changes nothing. True when it copied.
 */
export async function copyIdeaChartIntoSong(
	recordingAccountId: string,
	userId: string,
	songId: string,
	recordingId: string,
) {
	const take = await db.query.recording.findFirst({
		where: and(eq(recording.accountId, recordingAccountId), eq(recording.id, recordingId)),
		with: { idea: { columns: { chart: true } } },
	});
	const chart = take?.idea?.chart.trim() ?? "";
	if (!chart) return false;
	// The song may be in another of the user's accounts.
	const s = await db.query.song.findFirst({
		where: eq(song.id, songId),
		columns: { accountId: true, chartMarkdown: true },
	});
	if (!s || s.chartMarkdown.trim()) return false;
	const result = await saveSongDoc(s.accountId, userId, songId, "chart", `${chart}\n`);
	return result.ok;
}

/** Which recordings still want an MP3 (same rules as stems' renditions). */
export function recordingsWantingPlayback(
	rows: {
		id: string;
		status: string;
		url: string;
		playbackStatus: PlaybackStatus | null;
		playbackStartedAt: Date | null;
	}[],
	now = Date.now(),
) {
	return stemsWantingPlayback(rows, now);
}

export async function claimRecordingPlayback(recordingId: string) {
	const now = new Date();
	const [row] = await db
		.update(recording)
		.set({ playbackStatus: "pending", playbackStartedAt: now })
		.where(
			and(
				eq(recording.id, recordingId),
				eq(recording.status, "ready"),
				sql`(${recording.playbackStatus} is null
					or (${recording.playbackStatus} = 'failed' and ${recording.playbackStartedAt} < ${now.getTime() - PLAYBACK_RETRY_MS})
					or (${recording.playbackStatus} = 'pending' and ${recording.playbackStartedAt} < ${now.getTime() - PLAYBACK_STALE_MS}))`,
			),
		)
		.returning({
			id: recording.id,
			url: recording.url,
			pathname: recording.pathname,
			playbackUrl: recording.playbackUrl,
			sizeBytes: recording.sizeBytes,
			contentType: recording.contentType,
			codec: recording.codec,
			trimSilence: recording.trimSilence,
		});
	return row ?? null;
}

export async function finishRecordingPlayback(
	recordingId: string,
	r: { url: string; pathname: string; bytes: number },
) {
	await db
		.update(recording)
		.set({
			playbackStatus: "ready",
			playbackUrl: r.url,
			playbackPathname: r.pathname,
			playbackBytes: r.bytes,
		})
		.where(eq(recording.id, recordingId));
}

/**
 * The take's source file was replaced by the jobs function (raw PCM from
 * Chrome turned into FLAC, or silence trimmed off the ends): the row
 * follows, with the new length when it changed, and the trim request is
 * cleared so a retry does not cut again. The copy a song may already hold
 * keeps the old file.
 */
export async function replaceRecordingSource(
	recordingId: string,
	r: {
		url: string;
		pathname: string;
		filename: string;
		contentType: string;
		sizeBytes: number;
		codec: string | null;
		durationSeconds?: number;
	},
) {
	await db
		.update(recording)
		.set({
			url: r.url,
			pathname: r.pathname,
			filename: r.filename,
			contentType: r.contentType,
			sizeBytes: r.sizeBytes,
			codec: r.codec,
			...(r.durationSeconds !== undefined ? { durationSeconds: r.durationSeconds } : {}),
			trimSilence: false,
		})
		.where(eq(recording.id, recordingId));
}

export async function failRecordingPlayback(recordingId: string) {
	await db.update(recording).set({ playbackStatus: "failed" }).where(eq(recording.id, recordingId));
}

/** The store a recording's own upload goes to (the upload handler's token). */
export const recordingStore = recordingAccess;

// ---- studio (docs/multitrack-recorder.md) ---------------------------------

/** A source row as the page holds it, with a URL the browser may fetch. */
async function studioSourceView(s: typeof studioSource.$inferSelect): Promise<StudioSourceView> {
	return {
		id: s.id,
		kind: s.kind,
		takeNumber: s.takeNumber,
		trackLabel: s.trackLabel,
		url: (await presentUrl(s.url)) ?? s.url,
		filename: s.filename,
		codec: s.codec,
		sampleRate: s.sampleRate,
		channels: s.channels,
		durationSeconds: s.durationSeconds,
		sizeBytes: s.sizeBytes,
		peaks: s.peaks ?? [],
		createdAt: s.createdAt,
	};
}

function studioRevisionView(r: {
	id: string;
	number: number;
	name: string | null;
	createdAt: Date;
}): StudioRevisionView {
	return { id: r.id, number: r.number, name: r.name, createdAt: r.createdAt };
}

/** The relations a song view is built from: ready sources in take order, every revision newest first (without their data). */
const studioSongWith = () => ({
	sources: {
		where: eq(studioSource.status, "ready"),
		orderBy: [asc(studioSource.takeNumber), asc(studioSource.createdAt)],
	},
	revisions: {
		orderBy: [desc(studioRevision.number)],
		columns: { id: true, number: true, name: true, createdAt: true } as const,
	},
});

type StudioSongRow = {
	id: string;
	title: string;
	notes: string;
	chart: string;
	createdAt: Date;
	instruments: string | null;
	createdBy: string | null;
	shared: boolean;
	sources: (typeof studioSource.$inferSelect)[];
	revisions: { id: string; number: number; name: string | null; createdAt: Date }[];
};

/**
 * Song views from idea rows: the newest revision's data (named or not) is
 * the current arrangement, fetched in one query for every song, since a
 * song's older revisions can hold megabytes the page never reads.
 */
async function studioSongViews(rows: StudioSongRow[], userId: string): Promise<StudioSongView[]> {
	const newestIds = rows.flatMap((i) => (i.revisions[0] ? [i.revisions[0].id] : []));
	const current = new Map<string, StudioArrangement>();
	if (newestIds.length > 0) {
		const found = await db
			.select({ id: studioRevision.id, data: studioRevision.data })
			.from(studioRevision)
			.where(inArray(studioRevision.id, newestIds));
		for (const r of found) current.set(r.id, r.data);
	}
	return Promise.all(
		rows.map(async (i) => ({
			id: i.id,
			title: i.title,
			shared: i.shared,
			own: i.createdBy === userId,
			notes: i.notes,
			chart: i.chart,
			createdAt: i.createdAt,
			instruments: parseIdeaInstruments(i.instruments),
			current: (i.revisions[0] && current.get(i.revisions[0].id)) ?? null,
			revisions: i.revisions.map(studioRevisionView),
			sources: await Promise.all(i.sources.map(studioSourceView)),
		})),
	);
}

/** The user's Studio songs (ideas of kind "song", theirs whichever account holds the files), newest first. */
/** The user's Dawn songs (ideas of kind "song", theirs whichever account holds the files) and the songs shared with the band in the accounts they edit (D7), newest first. */
export async function listStudioSongs(
	userId: string,
	editorAccountIds: string[] = [],
): Promise<StudioSongView[]> {
	const mine = eq(idea.createdBy, userId);
	const rows = await db.query.idea.findMany({
		where: and(
			eq(idea.kind, "song"),
			editorAccountIds.length
				? or(mine, and(eq(idea.shared, true), inArray(idea.accountId, editorAccountIds)))
				: mine,
		),
		orderBy: [desc(idea.createdAt)],
		columns: {
			id: true,
			title: true,
			notes: true,
			chart: true,
			createdAt: true,
			instruments: true,
			createdBy: true,
			shared: true,
		},
		with: studioSongWith(),
	});
	return studioSongViews(rows, userId);
}

/** Who may work on a Dawn song (access.ts requireStudioAccess): its account, its creator and whether it is shared. */
export async function studioSongAccess(ideaId: string) {
	const row = await db.query.idea.findFirst({
		where: and(eq(idea.id, ideaId), eq(idea.kind, "song")),
		columns: { accountId: true, createdBy: true, shared: true },
	});
	return row ?? null;
}

/** Shares a Dawn song with the band, or takes it back. */
export async function setStudioShared(accountId: string, ideaId: string, shared: boolean) {
	const res = await db
		.update(idea)
		.set({ shared, updatedAt: new Date() })
		.where(and(eq(idea.accountId, accountId), eq(idea.id, ideaId), eq(idea.kind, "song")))
		.returning({ id: idea.id });
	return res.length > 0;
}

// ---- Dawn comments (D7) ---------------------------------------------------

function studioCommentView(c: {
	id: string;
	userId: string;
	body: string;
	at: number | null;
	createdAt: Date;
	author: { name: string } | null;
}): StudioCommentView {
	return {
		id: c.id,
		userId: c.userId,
		userName: c.author?.name ?? "Someone",
		body: c.body,
		at: c.at,
		createdAt: c.createdAt,
	};
}

export async function listStudioComments(
	accountId: string,
	ideaId: string,
): Promise<StudioCommentView[]> {
	const rows = await db.query.studioComment.findMany({
		where: and(eq(studioComment.accountId, accountId), eq(studioComment.ideaId, ideaId)),
		orderBy: [asc(studioComment.createdAt)],
		with: { author: { columns: { name: true } } },
	});
	return rows.map(studioCommentView);
}

export async function createStudioComment(
	accountId: string,
	ideaId: string,
	userId: string,
	input: { body: string; at: number | null },
): Promise<StudioCommentView | null> {
	const [row] = await db
		.insert(studioComment)
		.values({ accountId, ideaId, userId, body: input.body, at: input.at })
		.returning();
	if (!row) return null;
	const author = await db.query.user.findFirst({
		where: eq(user.id, userId),
		columns: { name: true },
	});
	return studioCommentView({ ...row, author: author ?? null });
}

export async function studioCommentOwner(id: string) {
	const row = await db.query.studioComment.findFirst({
		where: eq(studioComment.id, id),
		columns: { accountId: true, ideaId: true, userId: true },
	});
	return row ?? null;
}

export async function deleteStudioComment(accountId: string, id: string) {
	const res = await db
		.delete(studioComment)
		.where(and(eq(studioComment.accountId, accountId), eq(studioComment.id, id)))
		.returning({ id: studioComment.id });
	return res.length > 0;
}

/** Who hears about a comment on a Dawn song: its creator and everyone who commented on it. */
export async function studioCommentAudience(accountId: string, ideaId: string): Promise<string[]> {
	const [song, rows] = await Promise.all([
		db.query.idea.findFirst({
			where: and(eq(idea.accountId, accountId), eq(idea.id, ideaId)),
			columns: { createdBy: true, title: true },
		}),
		db
			.selectDistinct({ userId: studioComment.userId })
			.from(studioComment)
			.where(and(eq(studioComment.accountId, accountId), eq(studioComment.ideaId, ideaId))),
	]);
	const ids = new Set(rows.map((r) => r.userId));
	if (song?.createdBy) ids.add(song.createdBy);
	return [...ids];
}

/** One Studio song in the account, or null (the caller checked ownership). */
export async function studioSongView(
	accountId: string,
	ideaId: string,
	userId = "",
): Promise<StudioSongView | null> {
	const row = await db.query.idea.findFirst({
		where: and(eq(idea.accountId, accountId), eq(idea.id, ideaId), eq(idea.kind, "song")),
		columns: {
			id: true,
			title: true,
			notes: true,
			chart: true,
			createdAt: true,
			instruments: true,
			createdBy: true,
			shared: true,
		},
		with: studioSongWith(),
	});
	if (!row) return null;
	const [view] = await studioSongViews([row], userId);
	return view;
}

/**
 * Step 1 of saving a Studio source: the row under its song, the pathname to
 * upload to and the store it goes to. The browser may mint the id itself
 * (its clips already name the source before the upload); "exists" when a
 * row carries that id, "full" when the song already holds
 * MAX_STUDIO_SOURCES (counting ones still uploading), "unsupported" for a
 * file type no demo would take either, null without the idea.
 */
export async function createStudioSource(
	accountId: string,
	userId: string,
	reserve: StudioSourceReserve,
): Promise<
	| { sourceId: string; pathname: string; access: BlobAccess }
	| "full"
	| "exists"
	| "unsupported"
	| null
> {
	const owner = await db.query.idea.findFirst({
		where: and(eq(idea.accountId, accountId), eq(idea.id, reserve.ideaId)),
		columns: { id: true },
	});
	if (!owner) return null;
	const contentType = demoContentType(reserve.filename);
	if (!contentType) return "unsupported";
	if (reserve.id) {
		const taken = await db.query.studioSource.findFirst({
			where: eq(studioSource.id, reserve.id),
			columns: { id: true },
		});
		if (taken) return "exists";
	}
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(studioSource)
		.where(and(eq(studioSource.accountId, accountId), eq(studioSource.ideaId, reserve.ideaId)));
	if (Number(n) >= MAX_STUDIO_SOURCES) return "full";
	const id = reserve.id ?? nanoid();
	const pathname = studioSourcePathname(accountId, reserve.ideaId, id, reserve.filename);
	await db.insert(studioSource).values({
		id,
		accountId,
		ideaId: reserve.ideaId,
		recordedBy: userId,
		kind: reserve.kind,
		takeNumber: reserve.takeNumber,
		trackLabel: reserve.trackLabel,
		url: "",
		pathname,
		filename: reserve.filename,
		contentType,
		sizeBytes: reserve.sizeBytes,
		codec: reserve.codec,
		sampleRate: reserve.sampleRate,
		channels: reserve.channels,
		durationSeconds: reserve.durationSeconds,
	});
	return { sourceId: id, pathname, access: recordingAccess() };
}

/**
 * A song's stems into a new Dawn song (Kevin, 2026-10-20: "load the latest
 * stems from a song into the Dawn Multitrack recorder"): the song's ready
 * stems, in their order, each copied in Blob to a source of the new song
 * (kind "import", the stem's label, channels, length and peaks) and laid
 * on a track of its own as one clip from 0, the stem's gain and pan on
 * the track; the song's first tempo and meter set the grid. The first
 * revision holds it. null without the song, "empty" without a ready stem.
 */
export async function importSongStemsIntoStudio(
	accountId: string,
	userId: string,
	songId: string,
): Promise<{ ideaId: string; tracks: number; left: number } | "empty" | null> {
	const s = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true, title: true, changes: true },
		with: { stems: { where: mainStems, orderBy: [asc(stem.sortOrder), asc(stem.createdAt)] } },
	});
	if (!s) return null;
	const ready = s.stems.filter((st) => st.status === "ready" && st.url);
	const stems = ready.slice(0, MAX_STUDIO_TRACKS);
	if (stems.length === 0) return "empty";
	const made = await createIdea(accountId, userId, s.title, "song");
	const tracks: StudioArrangement["tracks"] = [];
	const clips: StudioArrangement["clips"] = [];
	for (const st of stems) {
		const reserved = await createStudioSource(accountId, userId, {
			ideaId: made.id,
			kind: "import",
			trackLabel: st.label,
			takeNumber: 0,
			filename: st.filename,
			sizeBytes: st.sizeBytes,
			codec: null,
			// The file's own rate when the stem recorded one; the browser decodes at its own rate either way.
			sampleRate: st.sampleRate ?? 48000,
			channels: st.channels === 1 ? 1 : 2,
			durationSeconds: st.durationSeconds ?? 0,
		});
		if (!reserved || typeof reserved === "string") continue;
		const url = await copyBlob(st.url, reserved.pathname, reserved.access);
		await markStudioSourceReady(accountId, reserved.sourceId, {
			url,
			peaks: st.peaks ?? [],
			durationSeconds: st.durationSeconds ?? 0,
		});
		const trackId = nanoid();
		tracks.push({
			id: trackId,
			kind: "audio",
			name: st.label,
			colour: st.tint ?? undefined,
			gain: Math.min(Math.max(st.gain, 0), STUDIO_FADER_MAX),
			pan: Math.min(Math.max(st.pan, -1), 1),
			muted: false,
			solo: false,
			armed: false,
			input: null,
		});
		clips.push({
			id: nanoid(),
			trackId,
			sourceId: reserved.sourceId,
			start: 0,
			offset: 0,
			duration: Math.max(0.001, st.durationSeconds ?? 0.001),
			gain: 1,
			fadeIn: 0,
			fadeOut: 0,
			name: st.label,
		});
	}
	// The song's tempo, meter and key changes, the first of each from zero and the rest on the ruler (utils/studioChanges.ts).
	const data: StudioArrangement = {
		version: 1,
		...songChangesToStudio(s.changes),
		gridOn: true,
		countIn: false,
		click: false,
		loop: null,
		master: 1,
		tracks,
		clips,
	};
	await saveStudioRevision(accountId, userId, made.id, `Stems of ${s.title}`, data);
	// `left`: stems past the track cap, so the page can say so (docs/multitrack-recorder.md "Caps").
	return { ideaId: made.id, tracks: tracks.length, left: ready.length - stems.length };
}

/** The source reserved under a pathname, for the upload handler's ownership check and token (ideas are the user's own). */
export async function studioSourceOfPathname(pathname: string) {
	const row = await db.query.studioSource.findFirst({
		where: eq(studioSource.pathname, pathname),
		columns: {
			id: true,
			accountId: true,
			ideaId: true,
			status: true,
			contentType: true,
			sizeBytes: true,
		},
	});
	return row ?? null;
}

/** A source by id: its account, its song and the pathname reserved for it, for the ready route's and the commands' ownership checks, with the type and codec that tell the ready route whether a FLAC is due. */
export async function studioSourceOwner(id: string) {
	const row = await db.query.studioSource.findFirst({
		where: eq(studioSource.id, id),
		columns: { accountId: true, ideaId: true, pathname: true, contentType: true, codec: true },
	});
	return row ?? null;
}

/** Step 3: the browser reports the blob URL, the peaks it computed and the length it decoded; the reserved size stands. Idempotent, since Vercel's completion webhook may have marked the row ready first. */
export async function markStudioSourceReady(
	accountId: string,
	id: string,
	ready: { url: string; peaks: number[]; durationSeconds?: number },
) {
	const [row] = await db
		.update(studioSource)
		.set({
			status: "ready",
			url: ready.url,
			peaks: ready.peaks,
			...(ready.durationSeconds === undefined ? {} : { durationSeconds: ready.durationSeconds }),
		})
		.where(and(eq(studioSource.accountId, accountId), eq(studioSource.id, id)))
		.returning({ id: studioSource.id });
	return row ?? null;
}

/** Production backstop from Vercel's completion webhook. */
export async function recordStudioSourceUrl(pathname: string, url: string) {
	await db
		.update(studioSource)
		.set({ url, status: "ready" })
		.where(and(eq(studioSource.pathname, pathname), eq(studioSource.status, "uploading")));
}

/** Removes a source and its file ("Clean up unused sources"); clips that still name it are the browser's to drop. True when it went. */
export async function deleteStudioSource(accountId: string, id: string) {
	const [row] = await db
		.delete(studioSource)
		.where(and(eq(studioSource.accountId, accountId), eq(studioSource.id, id)))
		.returning({ url: studioSource.url });
	if (!row) return false;
	await deleteBlobs([row.url]);
	return true;
}

/** A source as the jobs function's FLAC pass reads it (src/lib/server/transcode.ts `flacStudioSources`), or null when it is gone. */
export async function studioSourceForTranscode(id: string) {
	const row = await db.query.studioSource.findFirst({
		where: eq(studioSource.id, id),
		columns: {
			id: true,
			accountId: true,
			url: true,
			pathname: true,
			filename: true,
			contentType: true,
			codec: true,
			status: true,
			sizeBytes: true,
		},
	});
	return row ?? null;
}

/**
 * The jobs function made a FLAC of a WAV source: the row points at the new
 * file (its own ID-based pathname; the old one ended in .wav) with the
 * smaller size the storage total counts. The id stays, so every clip and
 * revision that names the source still does. null when the source was
 * deleted meanwhile; the caller then removes the FLAC it wrote.
 */
export async function replaceStudioSourceFile(
	accountId: string,
	id: string,
	r: {
		url: string;
		pathname: string;
		filename: string;
		contentType: string;
		sizeBytes: number;
		codec: "flac";
	},
) {
	const [row] = await db
		.update(studioSource)
		.set({
			url: r.url,
			pathname: r.pathname,
			filename: r.filename,
			contentType: r.contentType,
			sizeBytes: r.sizeBytes,
			codec: r.codec,
		})
		.where(and(eq(studioSource.accountId, accountId), eq(studioSource.id, id)))
		.returning({ id: studioSource.id });
	return row ?? null;
}

/** The song's ready sources still in WAV (utils/studioSourceWantsFlac.ts says the same of one row), at most 50 a visit, for the backfill the song's load schedules. */
export async function studioSourcesWantingFlac(accountId: string, ideaId: string) {
	const rows = await db
		.select({ id: studioSource.id })
		.from(studioSource)
		.where(
			and(
				eq(studioSource.accountId, accountId),
				eq(studioSource.ideaId, ideaId),
				eq(studioSource.status, "ready"),
				or(
					eq(studioSource.codec, "pcm"),
					inArray(studioSource.contentType, WAV_CONTENT_TYPES),
					like(studioSource.pathname, "%.wav"),
				),
				not(like(studioSource.pathname, "%.flac")),
			),
		)
		.limit(50);
	return rows.map((r) => r.id);
}

/** The song's newest revision by number, with its hash, or null before any save. */
async function newestStudioRevision(accountId: string, ideaId: string) {
	return (
		(await db.query.studioRevision.findFirst({
			where: and(eq(studioRevision.accountId, accountId), eq(studioRevision.ideaId, ideaId)),
			orderBy: [desc(studioRevision.number)],
			columns: { id: true, number: true, name: true, hash: true, createdAt: true },
		})) ?? null
	);
}

/**
 * Writes the arrangement as the next revision, named or not, and bumps the
 * idea so the song lists as recently worked on.
 */
async function insertStudioRevision(
	accountId: string,
	userId: string,
	ideaId: string,
	name: string | null,
	data: StudioArrangement,
	hash: string,
) {
	const newest = await newestStudioRevision(accountId, ideaId);
	const [row] = await db
		.insert(studioRevision)
		.values({
			accountId,
			ideaId,
			savedBy: userId,
			name,
			number: (newest?.number ?? 0) + 1,
			data,
			hash,
		})
		.returning({
			id: studioRevision.id,
			number: studioRevision.number,
			name: studioRevision.name,
			createdAt: studioRevision.createdAt,
		});
	await db
		.update(idea)
		.set({ updatedAt: new Date() })
		.where(and(eq(idea.accountId, accountId), eq(idea.id, ideaId)));
	return row;
}

/**
 * An autosave: nothing is written when the newest revision (named or not)
 * already holds this arrangement; otherwise an unnamed revision is added
 * and the unnamed ones beyond STUDIO_AUTOSAVES_KEPT go (named ones stay).
 * Null when the idea is not the account's.
 */
export async function saveStudioAutosave(
	accountId: string,
	userId: string,
	ideaId: string,
	data: StudioArrangement,
	base?: number,
): Promise<{ id: string; number: number; unchanged: boolean; conflict?: boolean } | null> {
	const owner = await db.query.idea.findFirst({
		where: and(eq(idea.accountId, accountId), eq(idea.id, ideaId)),
		columns: { id: true },
	});
	if (!owner) return null;
	const hash = arrangementHash(data);
	const newest = await newestStudioRevision(accountId, ideaId);
	if (newest && newest.hash === hash)
		return { id: newest.id, number: newest.number, unchanged: true };
	// Someone else saved since this browser last loaded (D7): nothing is written; the browser reloads the newest.
	if (base !== undefined && newest && newest.number > base)
		return { id: newest.id, number: newest.number, unchanged: false, conflict: true };
	const row = await insertStudioRevision(accountId, userId, ideaId, null, data, hash);
	const all = await db
		.select({ id: studioRevision.id, number: studioRevision.number, name: studioRevision.name })
		.from(studioRevision)
		.where(and(eq(studioRevision.accountId, accountId), eq(studioRevision.ideaId, ideaId)));
	const stale = staleAutosaves(all, STUDIO_AUTOSAVES_KEPT);
	if (stale.length > 0) await db.delete(studioRevision).where(inArray(studioRevision.id, stale));
	return { id: row.id, number: row.number, unchanged: false };
}

/** A named revision of the current state, kept for good. Null when the idea is not the account's. */
export async function saveStudioRevision(
	accountId: string,
	userId: string,
	ideaId: string,
	name: string,
	data: StudioArrangement,
): Promise<StudioRevisionView | null> {
	const owner = await db.query.idea.findFirst({
		where: and(eq(idea.accountId, accountId), eq(idea.id, ideaId)),
		columns: { id: true },
	});
	if (!owner) return null;
	const row = await insertStudioRevision(
		accountId,
		userId,
		ideaId,
		name,
		data,
		arrangementHash(data),
	);
	return studioRevisionView(row);
}

/** A revision by id: its account and its song, for the commands' ownership checks. */
export async function studioRevisionOwner(id: string) {
	const row = await db.query.studioRevision.findFirst({
		where: eq(studioRevision.id, id),
		columns: { accountId: true, ideaId: true },
	});
	return row ?? null;
}

export async function renameStudioRevision(accountId: string, id: string, name: string) {
	const [row] = await db
		.update(studioRevision)
		.set({ name })
		.where(and(eq(studioRevision.accountId, accountId), eq(studioRevision.id, id)))
		.returning({ id: studioRevision.id });
	return !!row;
}

/**
 * Removes a named revision. The newest revision of a song is refused
 * whatever its name: it is the current arrangement, and deleting it would
 * make an older state current without anyone restoring it. Autosaves are
 * pruned by the next autosave, not deleted by hand. True when it went.
 */
export async function deleteStudioRevision(accountId: string, id: string) {
	const row = await db.query.studioRevision.findFirst({
		where: and(eq(studioRevision.accountId, accountId), eq(studioRevision.id, id)),
		columns: { id: true, ideaId: true, name: true },
	});
	if (!row || row.name === null) return false;
	const newest = await newestStudioRevision(accountId, row.ideaId);
	if (newest?.id === row.id) return false;
	await db
		.delete(studioRevision)
		.where(and(eq(studioRevision.accountId, accountId), eq(studioRevision.id, id)));
	return true;
}

/** A revision's arrangement, or null (a revision preview, when the page wants one; the restore reads the row itself). */
export async function studioRevisionData(
	accountId: string,
	id: string,
): Promise<StudioArrangement | null> {
	const row = await db.query.studioRevision.findFirst({
		where: and(eq(studioRevision.accountId, accountId), eq(studioRevision.id, id)),
		columns: { data: true },
	});
	return row?.data ?? null;
}

/**
 * Restores a revision: its data is written forward as a new autosave (so
 * history is never rewritten) and handed back for the browser to load.
 * When that revision is already the newest, nothing is written and the
 * newest revision comes back as it is.
 */
export async function restoreStudioRevision(
	accountId: string,
	userId: string,
	id: string,
): Promise<{ data: StudioArrangement; revision: StudioRevisionView } | null> {
	const row = await db.query.studioRevision.findFirst({
		where: and(eq(studioRevision.accountId, accountId), eq(studioRevision.id, id)),
		columns: { ideaId: true, data: true },
	});
	if (!row) return null;
	const saved = await saveStudioAutosave(accountId, userId, row.ideaId, row.data);
	if (!saved) return null;
	const revision = await db.query.studioRevision.findFirst({
		where: and(eq(studioRevision.accountId, accountId), eq(studioRevision.id, saved.id)),
		columns: { id: true, number: true, name: true, createdAt: true },
	});
	if (!revision) return null;
	return { data: row.data, revision: studioRevisionView(revision) };
}

/** Active projects with their active songs, for the "add this recording to a song" picker. */
export async function songPicker(accountId: string) {
	const rows = await db.query.project.findMany({
		where: and(eq(project.accountId, accountId), eq(project.status, "active")),
		orderBy: [asc(project.sortOrder), asc(project.name)],
		columns: { id: true, name: true },
		with: {
			songs: {
				where: eq(song.status, "active"),
				orderBy: [asc(song.title)],
				columns: { id: true, title: true },
			},
		},
	});
	return rows;
}

/**
 * The songs with ready stems in the accounts a user edits, for the looper's
 * "Import a stem" (docs/looper.md, "Stems from songs"): each stem's label,
 * length and the URL to decode (the AAC rendition when it is there, a
 * tenth of the WAV; signed when private). Sixty songs at most.
 */
export async function stemsForImport(accountIds: string[]) {
	if (accountIds.length === 0) return [];
	const rows = await db.query.song.findMany({
		where: and(inArray(song.accountId, accountIds), eq(song.status, "active")),
		orderBy: [asc(song.title)],
		columns: { id: true, title: true, accountId: true },
		with: {
			project: { columns: { name: true } },
			stems: {
				where: and(eq(stem.status, "ready"), mainStems),
				orderBy: [asc(stem.sortOrder), asc(stem.createdAt)],
				columns: { id: true, label: true, url: true, playbackUrl: true, durationSeconds: true },
			},
		},
	});
	const out = [];
	for (const r of rows) {
		if (r.stems.length === 0) continue;
		out.push({
			id: r.id,
			title: r.title,
			project: r.project.name,
			stems: await Promise.all(
				r.stems.map(async (st) => ({
					id: st.id,
					label: st.label,
					url: (await presentUrl(st.playbackUrl ?? st.url)) ?? st.url,
					durationSeconds: st.durationSeconds,
				})),
			),
		});
		if (out.length >= 60) break;
	}
	return out;
}

/** A song's title and page, for the recorder opened from that song. */
export async function songLink(accountId: string, songId: string) {
	const row = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true, title: true, slug: true },
		with: { project: { columns: { slug: true } }, account: { columns: { slug: true } } },
	});
	return row
		? {
				id: row.id,
				title: row.title,
				href: `/${row.account.slug}/projects/${row.project.slug}/${row.slug}`,
			}
		: null;
}

// ---- mixdowns (see src/lib/server/mix.ts) ---------------------------------

/** A song with its ready stems and the names a mix file needs, by id (public: viewing needs no member). */
/**
 * The chart the AI check reads with the mix (docs/audio-engine.md, "The
 * score as the AI's chart" and "The chord chart as the AI's chart"): the
 * song's first ready MusicXML, else its first ready notation attachment
 * (a PDF or an image marked as a score), else the song's own chord chart
 * document when it has words in it; null when the song has none of them.
 */
export async function scoreForAi(
	accountId: string,
	songId: string,
): Promise<
	| { kind: "musicxml"; format: "mxl" | "musicxml"; url: string; filename: string; title: string }
	| {
			kind: "pdf" | "image";
			fileId: string;
			url: string;
			filename: string;
			title: string;
			sizeBytes: number;
			chartRead: string | null;
			chartReadEdited: boolean;
	  }
	| { kind: "chart"; markdown: string; title: string }
	| null
> {
	const xml = await db.query.songNotation.findFirst({
		where: and(
			eq(songNotation.accountId, accountId),
			eq(songNotation.songId, songId),
			eq(songNotation.status, "ready"),
		),
		orderBy: [asc(songNotation.createdAt)],
		columns: { format: true, url: true, filename: true, title: true },
	});
	if (xml) return { kind: "musicxml", ...xml };
	const file = await db.query.songFile.findFirst({
		where: and(
			eq(songFile.accountId, accountId),
			eq(songFile.songId, songId),
			eq(songFile.status, "ready"),
			eq(songFile.isNotation, true),
			inArray(songFile.kind, ["pdf", "image"]),
		),
		orderBy: [asc(songFile.createdAt)],
		columns: {
			id: true,
			kind: true,
			url: true,
			filename: true,
			title: true,
			sizeBytes: true,
			chartRead: true,
			chartReadEdited: true,
		},
	});
	if (file) {
		const { id, ...rest } = file;
		return { ...rest, fileId: id, kind: file.kind as "pdf" | "image" };
	}
	const row = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { title: true, chartMarkdown: true },
	});
	if (!row || !row.chartMarkdown.trim()) return null;
	return { kind: "chart", markdown: row.chartMarkdown, title: row.title };
}

export async function songForMix(songId: string, arrangementId: string | null = null) {
	const row = await db.query.song.findFirst({
		where: eq(song.id, songId),
		columns: {
			id: true,
			accountId: true,
			projectId: true,
			isPrivate: true,
			noAi: true,
			title: true,
			slug: true,
			mixUrl: true,
			mixKey: true,
			mixStartedAt: true,
			changes: true,
		},
		with: {
			project: {
				columns: {
					id: true,
					slug: true,
					name: true,
					isPrivate: true,
					isRestricted: true,
					noAi: true,
				},
				with: { account: { columns: { name: true } } },
			},
			stems: {
				where: stemsOf(arrangementId),
				columns: {
					id: true,
					status: true,
					url: true,
					// The mix reads a big source without a rendition as a stream (effect/stemInput.ts).
					sizeBytes: true,
					channels: true,
					playbackStatus: true,
					playbackUrl: true,
					gain: true,
					pan: true,
					muted: true,
				},
				orderBy: [asc(stem.sortOrder)],
			},
		},
	});
	if (!row) return null;
	return { ...row, stems: row.stems.filter((s) => s.status === "ready" && s.url) };
}

export async function setSongMix(songId: string, mix: { url: string; key: string } | null) {
	await db
		.update(song)
		.set({ mixUrl: mix?.url ?? null, mixKey: mix?.key ?? null, mixStartedAt: null })
		.where(eq(song.id, songId));
}

const MIX_STALE_MS = 15 * 60 * 1000;

/**
 * Takes the song for a background mix render: true when its cached mix is
 * not `key` and no other render holds it (a hold older than MIX_STALE_MS is
 * presumed crashed). The update is the lock.
 */
export async function claimSongMix(songId: string, key: string) {
	const now = Date.now();
	const rows = await db
		.update(song)
		.set({ mixStartedAt: new Date(now) })
		.where(
			and(
				eq(song.id, songId),
				sql`(${song.mixKey} is null or ${song.mixKey} != ${key} or ${song.mixUrl} is null)`,
				sql`(${song.mixStartedAt} is null or ${song.mixStartedAt} < ${now - MIX_STALE_MS})`,
			),
		)
		.returning({ id: song.id });
	return rows.length > 0;
}

export async function releaseSongMix(songId: string) {
	await db.update(song).set({ mixStartedAt: null }).where(eq(song.id, songId));
}

/** Ids of songs whose cached mix does not match their current stems (for page-load backstops). */
export function songsWantingMix(
	songs: {
		id: string;
		mixKey: string | null;
		mixUrl: string | null;
		stems: {
			id: string;
			status: string;
			url: string;
			playbackStatus: PlaybackStatus | null;
			playbackUrl: string | null;
			gain: number;
			muted?: boolean | null;
		}[];
	}[],
	keyOf: (stems: (typeof songs)[number]["stems"]) => string,
) {
	// A song whose ready stems are all saved muted has nothing to render (ensureOriginalMix skips it).
	return songs
		.filter((s) => s.stems.some((st) => st.status === "ready" && st.url && !st.muted))
		.filter(
			(s) =>
				!s.mixUrl || s.mixKey !== keyOf(s.stems.filter((st) => st.status === "ready" && st.url)),
		)
		.map((s) => s.id);
}

// ---- playback renditions (see src/lib/server/transcode.ts) ----------------

const NO_PLAYBACK = {
	playbackStatus: null,
	playbackUrl: null,
	playbackPathname: null,
	playbackBytes: null,
	playbackStartedAt: null,
	waveUrl: null,
	waveStartedAt: null,
};

/** A failed render is retried after this; a "pending" older than this is presumed crashed. */
const PLAYBACK_RETRY_MS = 60 * 60 * 1000;
const PLAYBACK_STALE_MS = 15 * 60 * 1000;

/**
 * Ready stems with no stored length, peaks or channel count (uploaded by a
 * path that reported none): the jobs function measures them
 * (`measureStemMetadata`), so the player draws them and an import into
 * Dawn lays them out at their length.
 */
export function stemsWantingMetadata(
	stems: {
		id: string;
		status: string;
		url: string;
		peaks: number[] | null;
		durationSeconds: number | null;
		channels: number | null;
	}[],
) {
	return stems
		.filter((s) => s.status === "ready" && s.url)
		.filter((s) => s.peaks === null || s.durationSeconds === null || s.channels === null)
		.map((s) => s.id);
}

/** A ready stem's file and what of its metadata is missing, for the measuring pass; null when it is not ready. */
export async function stemForMetadata(stemId: string) {
	const row = await db.query.stem.findFirst({
		where: and(eq(stem.id, stemId), eq(stem.status, "ready")),
		columns: {
			id: true,
			url: true,
			playbackUrl: true,
			peaks: true,
			durationSeconds: true,
			channels: true,
		},
	});
	return row?.url ? row : null;
}

/**
 * Fills the stem's metadata the measuring found, where the row had none;
 * what was there stands. Nothing is written when the row lacks nothing:
 * two visits can schedule the same stem, the second measuring then ends
 * after the first filled the row, and Drizzle refuses an update with no
 * values ("No values to set", STEM-SHOVEL-82).
 */
export async function finishStemMetadata(
	stemId: string,
	m: { peaks: number[]; durationSeconds: number; channels: number; sampleRate?: number | null },
) {
	const row = await db.query.stem.findFirst({
		where: eq(stem.id, stemId),
		columns: { peaks: true, durationSeconds: true, channels: true, sampleRate: true },
	});
	if (!row) return;
	const missing = {
		...(row.peaks === null ? { peaks: m.peaks } : {}),
		...(row.durationSeconds === null ? { durationSeconds: m.durationSeconds } : {}),
		...(row.channels === null ? { channels: m.channels } : {}),
		...(row.sampleRate === null && m.sampleRate ? { sampleRate: m.sampleRate } : {}),
	};
	if (Object.keys(missing).length === 0) return;
	await db.update(stem).set(missing).where(eq(stem.id, stemId));
}

/** Which of a song's ready stems still want a rendition (never tried, failed a while ago, or stuck). */
export function stemsWantingPlayback(
	stems: {
		id: string;
		status: string;
		url: string;
		playbackStatus: PlaybackStatus | null;
		playbackStartedAt: Date | null;
	}[],
	now = Date.now(),
) {
	return stems
		.filter((s) => s.status === "ready" && s.url)
		.filter((s) => {
			const age = now - (s.playbackStartedAt?.getTime() ?? 0);
			if (s.playbackStatus === null) return true;
			if (s.playbackStatus === "failed") return age > PLAYBACK_RETRY_MS;
			if (s.playbackStatus === "pending") return age > PLAYBACK_STALE_MS;
			return false;
		})
		.map((s) => s.id);
}

/**
 * Marks a stem "pending" and returns what the transcoder needs, or null when
 * another request already claimed it (the update is the lock).
 */
export async function claimPlayback(stemId: string) {
	const now = new Date();
	const [row] = await db
		.update(stem)
		.set({ playbackStatus: "pending", playbackStartedAt: now })
		.where(
			and(
				eq(stem.id, stemId),
				eq(stem.status, "ready"),
				sql`(${stem.playbackStatus} is null
					or (${stem.playbackStatus} = 'failed' and ${stem.playbackStartedAt} < ${now.getTime() - PLAYBACK_RETRY_MS})
					or (${stem.playbackStatus} = 'pending' and ${stem.playbackStartedAt} < ${now.getTime() - PLAYBACK_STALE_MS}))`,
			),
		)
		.returning({
			id: stem.id,
			songId: stem.songId,
			url: stem.url,
			pathname: stem.pathname,
			channels: stem.channels,
			playbackUrl: stem.playbackUrl,
			waveUrl: stem.waveUrl,
		});
	return row ?? null;
}

/** Records a stem's new rendition, with its detail peaks when they were made with it (none: `stemsWantingWave` asks again). */
export async function finishPlayback(
	stemId: string,
	r: { url: string; pathname: string; bytes: number; waveUrl?: string | null },
) {
	await db
		.update(stem)
		.set({
			playbackStatus: "ready",
			playbackUrl: r.url,
			playbackPathname: r.pathname,
			playbackBytes: r.bytes,
			waveUrl: r.waveUrl ?? null,
			waveStartedAt: null,
		})
		.where(eq(stem.id, stemId));
}

/**
 * Which stems with a rendition still want its detail peaks
 * (constants/stemWave.ts; docs/stem-engine.md "Zoom"): rendered before
 * they existed, or the making failed with the render. None yet and no
 * making under way (or one that stalled). A visit with nothing to do posts
 * nothing.
 */
export function stemsWantingWave(
	stems: {
		id: string;
		playbackStatus: PlaybackStatus | null;
		playbackUrl: string | null;
		waveUrl: string | null;
		waveStartedAt: Date | null;
	}[],
	now = Date.now(),
) {
	return stems
		.filter((s) => s.playbackStatus === "ready" && s.playbackUrl && s.waveUrl === null)
		.filter((s) => now - (s.waveStartedAt?.getTime() ?? 0) > PLAYBACK_STALE_MS)
		.map((s) => s.id);
}

/** The lock on making a rendition's detail peaks: the rendition, once, unless an earlier claim stalled. */
export async function claimStemWave(stemId: string) {
	const now = new Date();
	const [row] = await db
		.update(stem)
		.set({ waveStartedAt: now })
		.where(
			and(
				eq(stem.id, stemId),
				eq(stem.playbackStatus, "ready"),
				isNull(stem.waveUrl),
				sql`(${stem.waveStartedAt} is null or ${stem.waveStartedAt} < ${now.getTime() - PLAYBACK_STALE_MS})`,
			),
		)
		.returning({
			id: stem.id,
			playbackUrl: stem.playbackUrl,
			playbackPathname: stem.playbackPathname,
		});
	return row?.playbackUrl && row.playbackPathname
		? { id: row.id, url: row.playbackUrl, pathname: row.playbackPathname }
		: null;
}

/**
 * Records the detail peaks on every row that plays the rendition they were
 * made from (an arrangement's copy shares it); false when none does any
 * more (rendered again, replaced or deleted meanwhile), and the caller
 * drops the file.
 */
export async function finishStemWave(playbackUrl: string, waveUrl: string) {
	const rows = await db
		.update(stem)
		.set({ waveUrl, waveStartedAt: null })
		.where(and(eq(stem.playbackUrl, playbackUrl), eq(stem.playbackStatus, "ready")))
		.returning({ id: stem.id });
	return rows.length > 0;
}

export async function failPlayback(stemId: string) {
	await db.update(stem).set({ playbackStatus: "failed" }).where(eq(stem.id, stemId));
}

async function refreshSongDuration(songId: string) {
	const [{ max }] = await db
		.select({ max: sql<number | null>`max(${stem.durationSeconds})` })
		.from(stem)
		.where(and(eq(stem.songId, songId), eq(stem.status, "ready"), mainStems));
	await db.update(song).set({ durationSeconds: max }).where(eq(song.id, songId));
}

function uniqueSlug(base: string, taken: Set<string>): string {
	if (!taken.has(base)) return base;
	for (let n = 2; ; n++) {
		const candidate = `${base.slice(0, 60)}-${n}`;
		if (!taken.has(candidate)) return candidate;
	}
}

// ---- song documents: chart, lyrics, notes --------------------------------

const DOC_VERSIONS_TO_KEEP = 10;
/** Blanking a document longer than this needs `confirmEmpty` (accidental-wipe guard). */
const DOC_WIPE_GUARD_CHARS = 200;

const DOC_COLUMNS = {
	chart: { markdown: "chartMarkdown", hash: "chartHash", version: "chartVersion" },
	lyrics: { markdown: "lyricsMarkdown", hash: "lyricsHash", version: "lyricsVersion" },
	notes: { markdown: "notesMarkdown", hash: "notesHash", version: "notesVersion" },
} as const;

export type SaveDocResult =
	| { ok: true; version: number; changed: boolean }
	| { ok: false; error: string; needsConfirm?: boolean };

/** The markdown of one document, for pages that need only that. */
export function docText(
	s: { chartMarkdown: string; lyricsMarkdown: string; notesMarkdown: string },
	kind: SongDocKind,
) {
	return s[DOC_COLUMNS[kind].markdown];
}

export function docVersion(
	s: { chartVersion: number; lyricsVersion: number; notesVersion: number },
	kind: SongDocKind,
) {
	return s[DOC_COLUMNS[kind].version];
}

/**
 * Saves a song document. Mirrors replicator's blog save: the markdown's hash
 * gates whether a new version row is written (a no-op save stays on the
 * current version), and only the most recent DOC_VERSIONS_TO_KEEP are kept.
 * A chart saved with `source` (a draft from a score file or the stems)
 * remembers it; a chart change without one (a hand edit, a restore) clears
 * it, so the chart is the band's own (`song.chartSource`).
 */
export async function saveSongDoc(
	accountId: string,
	userId: string,
	songId: string,
	kind: SongDocKind,
	markdown: string,
	opts: { confirmEmpty?: boolean; source?: ChartSource } = {},
): Promise<SaveDocResult> {
	const cols = DOC_COLUMNS[kind];
	const existing = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
	});
	if (!existing) return { ok: false, error: "Song not found." };
	const currentText = existing[cols.markdown];
	const currentHash = existing[cols.hash];
	const currentVersion = existing[cols.version];

	const next = markdown.replace(/\r\n/g, "\n");
	if (
		next.trim() === "" &&
		currentText.trim().length > DOC_WIPE_GUARD_CHARS &&
		!opts.confirmEmpty
	) {
		return {
			ok: false,
			needsConfirm: true,
			error: `This would empty the ${kind} while it has content. Save again to confirm.`,
		};
	}

	const contentHash = await hashMarkdown(next);
	if (contentHash === currentHash) {
		// The same chart read again from its source: the line moves on, the text stays.
		if (kind === "chart" && opts.source)
			await db.update(song).set({ chartSource: opts.source }).where(eq(song.id, songId));
		return { ok: true, version: currentVersion, changed: false };
	}

	const versionNumber = currentVersion + 1;
	await writeDocVersion({
		songId,
		kind,
		userId: null,
		versionNumber,
		markdown: next,
		contentHash,
		createdBy: userId,
	});
	// A chart edit the timing map no longer fits drops it and its confidence (the hash is over the canonical print).
	const staleTiming =
		kind === "chart" &&
		!!existing.chartTiming &&
		existing.chartTiming.chart?.hash !== chartHash(next);
	await db
		.update(song)
		.set({
			[cols.markdown]: next,
			[cols.hash]: contentHash,
			[cols.version]: versionNumber,
			...(staleTiming ? { chartTiming: null, chartConfidence: null, useChartTiming: false } : {}),
			...(kind === "chart" ? { chartSource: opts.source ?? null } : {}),
		})
		.where(eq(song.id, songId));
	return { ok: true, version: versionNumber, changed: true };
}

/** Which document a song_doc_version row belongs to: a shared kind, or one person's private note. */
function docVersionScope(songId: string, kind: SongDocSaveKind, userId: string | null) {
	return and(
		eq(songDocVersion.songId, songId),
		eq(songDocVersion.kind, kind),
		userId === null ? isNull(songDocVersion.userId) : eq(songDocVersion.userId, userId),
	);
}

/**
 * Writes one revision of a song document (shared, or a private note with its
 * owner's `userId`) and prunes that document to the newest
 * DOC_VERSIONS_TO_KEEP. Best-effort: the current text is already safe on its
 * own row.
 */
async function writeDocVersion(row: {
	songId: string;
	kind: SongDocSaveKind;
	userId: string | null;
	versionNumber: number;
	markdown: string;
	contentHash: string;
	createdBy: string;
}) {
	await db.insert(songDocVersion).values(row);
	const stale = await db
		.select({ id: songDocVersion.id })
		.from(songDocVersion)
		.where(docVersionScope(row.songId, row.kind, row.userId))
		.orderBy(desc(songDocVersion.versionNumber))
		.limit(1000) // SQLite requires LIMIT alongside OFFSET
		.offset(DOC_VERSIONS_TO_KEEP);
	if (stale.length > 0) {
		await db.delete(songDocVersion).where(
			inArray(
				songDocVersion.id,
				stale.map((r) => r.id),
			),
		);
	}
}

/**
 * A document's revisions, newest first, at most DOC_VERSIONS_TO_KEEP, with
 * who saved each (history.remote.ts). For "mynotes" the caller passes the
 * owner's id and gets only that person's rows; for a shared kind `userId`
 * is null. The markdown comes back raw: the reader renders it.
 */
export async function listDocVersions(
	songId: string,
	kind: SongDocSaveKind,
	userId: string | null,
) {
	const rows = await db.query.songDocVersion.findMany({
		where: docVersionScope(songId, kind, userId),
		orderBy: [desc(songDocVersion.versionNumber)],
		limit: DOC_VERSIONS_TO_KEEP,
		with: { author: { columns: { name: true } } },
	});
	return rows.map((r) => ({
		id: r.id,
		versionNumber: r.versionNumber,
		markdown: r.markdown,
		createdAt: r.createdAt.getTime(),
		createdBy: r.author ? { name: r.author.name } : null,
	}));
}

/** One revision by id, within the same scope as listDocVersions, so another document's row is "not found". */
export async function docVersionById(
	songId: string,
	kind: SongDocSaveKind,
	userId: string | null,
	versionId: string,
) {
	const row = await db.query.songDocVersion.findFirst({
		where: and(docVersionScope(songId, kind, userId), eq(songDocVersion.id, versionId)),
		columns: { id: true, versionNumber: true, markdown: true },
	});
	return row ?? null;
}

/**
 * Deletes one revision of a song's shared document (a chart, lyrics or notes
 * edit) when the song is the account's; the document's current text stays on
 * the song. A super admin removes their acting edits this way
 * (dashboard.remote.ts `removeActivityItem`). False when there is no such row.
 */
export async function deleteSongDocVersion(accountId: string, versionId: string) {
	const [row] = await db
		.select({ id: songDocVersion.id })
		.from(songDocVersion)
		.innerJoin(song, eq(song.id, songDocVersion.songId))
		.where(
			and(
				eq(songDocVersion.id, versionId),
				isNull(songDocVersion.userId),
				eq(song.accountId, accountId),
			),
		);
	if (!row) return false;
	await db.delete(songDocVersion).where(eq(songDocVersion.id, versionId));
	return true;
}

// ---- private song notes: one per user and song ---------------------------

/** What the view rules need of a project by id (viewAccess.canViewProject) and its name, unscoped; null when there is none. */
export async function projectViewRow(projectId: string) {
	const row = await db.query.project.findFirst({
		where: and(eq(project.id, projectId), eq(project.status, "active")),
		columns: { id: true, accountId: true, name: true, isPrivate: true, isRestricted: true },
	});
	return row ?? null;
}

/** What the view rules need of a song by id (viewAccess.canViewSong), unscoped; null when there is none. */
export async function songViewRow(songId: string) {
	const row = await db.query.song.findFirst({
		where: eq(song.id, songId),
		columns: { id: true, accountId: true, projectId: true, isPrivate: true },
		with: { project: { columns: { isPrivate: true, isRestricted: true } } },
	});
	return row ?? null;
}

/**
 * The caller's own private note on a song ("mynotes"), or null before the
 * first save. Takes the user id as well as the song: another person's note
 * is never returned, and nothing lists them.
 */
/** Which of these songs the user keeps a private note on (the project page's tiles count it; nothing of the note itself leaves). */
export async function userNoteSongIds(userId: string, songIds: string[]): Promise<Set<string>> {
	if (songIds.length === 0) return new Set();
	const rows = await db
		.select({ songId: songUserNote.songId })
		.from(songUserNote)
		.where(and(eq(songUserNote.userId, userId), inArray(songUserNote.songId, songIds)));
	return new Set(rows.map((r) => r.songId));
}

export async function getUserNote(
	songId: string,
	userId: string,
): Promise<{ markdown: string; html: string; version: number } | null> {
	const row = await db.query.songUserNote.findFirst({
		where: and(eq(songUserNote.songId, songId), eq(songUserNote.userId, userId)),
		columns: { markdown: true, html: true, version: true },
	});
	return row ?? null;
}

/**
 * Saves the caller's private note on a song, creating the row on the first
 * save. Same rules as saveSongDoc: the wipe guard, a no-op save (same text)
 * stays on the current version, a change bumps it and writes a revision
 * (song_doc_version, kind "mynotes", the owner's user id; the newest ten per
 * person and song are kept); the sanitized HTML is stored beside the
 * markdown. With `expectedVersion`, a save over a newer version (another tab
 * of the same person) is refused.
 */
export async function saveUserNote(
	songId: string,
	userId: string,
	accountId: string,
	markdown: string,
	expectedVersion?: number,
	opts: { confirmEmpty?: boolean } = {},
): Promise<SaveDocResult & { html?: string }> {
	const owned = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { id: true },
	});
	if (!owned) return { ok: false, error: "Song not found." };
	const existing = await db.query.songUserNote.findFirst({
		where: and(eq(songUserNote.songId, songId), eq(songUserNote.userId, userId)),
	});
	const currentText = existing?.markdown ?? "";
	const currentVersion = existing?.version ?? 0;
	if (expectedVersion !== undefined && expectedVersion !== currentVersion) {
		return {
			ok: false,
			error:
				"Your note changed elsewhere (another tab, perhaps). Reload to see the latest and save again.",
		};
	}

	const next = markdown.replace(/\r\n/g, "\n");
	if (
		next.trim() === "" &&
		currentText.trim().length > DOC_WIPE_GUARD_CHARS &&
		!opts.confirmEmpty
	) {
		return {
			ok: false,
			needsConfirm: true,
			error: "This would empty your notes while they have content. Save again to confirm.",
		};
	}
	if (next === currentText) {
		return { ok: true, version: currentVersion, changed: false, html: existing?.html ?? "" };
	}

	const html = renderMarkdown(next);
	const version = currentVersion + 1;
	// One row per song and user (unique index): the first save inserts, the rest update it.
	await db
		.insert(songUserNote)
		.values({ accountId, songId, userId, markdown: next, html, version })
		.onConflictDoUpdate({
			target: [songUserNote.songId, songUserNote.userId],
			set: { markdown: next, html, version },
		});
	// The same history the shared documents keep, scoped to this person (history.remote.ts).
	await writeDocVersion({
		songId,
		kind: MY_NOTES_KIND,
		userId,
		versionNumber: version,
		markdown: next,
		contentHash: await hashMarkdown(next),
		createdBy: userId,
	});
	return { ok: true, version, changed: true, html };
}

// ---- app settings and the home page demo ----------------------------------

/** The song the home page demos, when none is chosen: Kevin's "Eat All the Clocks". */
export const DEFAULT_FEATURED_SONG = {
	account: "mmkk",
	project: "badverbs",
	song: "eat-all-the-clocks",
} as const;

/**
 * Whether sign-up is open or invite-only (docs/auth.md): the `signUpMode`
 * app setting, read on every page load, so it is cached per instance for a
 * moment; unset means open.
 */
let signUpModeCache: { value: SignUpMode; until: number } | null = null;
export async function signUpMode(): Promise<SignUpMode> {
	if (signUpModeCache && signUpModeCache.until > Date.now()) return signUpModeCache.value;
	const value = (await getAppSetting("signUpMode")) === "invite" ? "invite" : "open";
	signUpModeCache = { value, until: Date.now() + 15_000 };
	return value;
}

export async function setSignUpMode(mode: SignUpMode) {
	await setAppSetting("signUpMode", mode);
	signUpModeCache = null;
}

/** How the site streams stems (docs/stem-streaming.md): the `stemStreaming` app setting, cached for 15 s. */
let stemStreamingCache: { value: StemStreaming; until: number } | null = null;
export async function stemStreaming(): Promise<StemStreaming> {
	if (stemStreamingCache && stemStreamingCache.until > Date.now()) return stemStreamingCache.value;
	const value = (await getAppSetting("stemStreaming")) === "always" ? "always" : "auto";
	stemStreamingCache = { value, until: Date.now() + 15_000 };
	return value;
}

export async function setStemStreaming(mode: StemStreaming) {
	await setAppSetting("stemStreaming", mode);
	stemStreamingCache = null;
}

/** The person accepted the plan terms at sign-up (the hook records when). */
export async function recordPlanTermsAccepted(userId: string) {
	await db
		.update(schema.user)
		.set({ planTermsAcceptedAt: new Date() })
		.where(eq(schema.user.id, userId));
}

export async function getAppSetting(key: string) {
	const row = await db.query.appSetting.findFirst({ where: eq(schema.appSetting.key, key) });
	return row?.value ?? null;
}

export async function setAppSetting(key: string, value: string) {
	await db
		.insert(schema.appSetting)
		.values({ key, value })
		.onConflictDoUpdate({ target: schema.appSetting.key, set: { value } });
}

export async function deleteAppSetting(key: string) {
	await db.delete(schema.appSetting).where(eq(schema.appSetting.key, key));
}

/** The beat the home page's drum machine opens with on a first visit (`homeBeat`, set from the demo itself by a system admin); null for the built-in one. A stored project from an older version upgrades through the schema's defaults. */
export async function homeBeat(): Promise<DrumProject | null> {
	const raw = await getAppSetting("homeBeat");
	if (!raw) return null;
	try {
		const parsed = v.safeParse(DrumProjectSchema, JSON.parse(raw));
		return parsed.success ? parsed.output : null;
	} catch {
		return null;
	}
}

/** A song by its address, the shape the song page loads. */
async function songByPath(accountSlug: string, projectSlug: string, songSlug: string) {
	const acct = await db.query.account.findFirst({
		where: eq(account.slug, accountSlug),
		columns: { id: true, slug: true, status: true },
	});
	if (!acct || acct.status !== "active") return null;
	const row = await getSong(acct.id, projectSlug, songSlug);
	return row ? { ...row, accountSlug: acct.slug } : null;
}

/**
 * The home page's featured song: the chosen one if it is still public and
 * live, else the default. Public means the song and its project are not
 * private and the account is active; nothing else ever reaches the page.
 */
/**
 * The Dawn song the home page demos (docs/multitrack-recorder.md, "The
 * home demo"): the `homeStudioSongId` app setting, as its view (sources
 * presented); null when none is chosen or it is gone.
 */
export async function homeStudioSong(): Promise<StudioSongView | null> {
	const chosen = await getAppSetting("homeStudioSongId");
	if (!chosen) return null;
	const row = await db.query.idea.findFirst({
		where: and(eq(idea.id, chosen), eq(idea.kind, "song")),
		columns: { accountId: true },
	});
	return row ? studioSongView(row.accountId, chosen) : null;
}

/** The featured song's stems as a new Dawn song of the admin's, made the home demo (null without a featured song or its stems). */
export async function makeHomeStudioSongFromFeatured(userId: string) {
	const featured = await featuredSong();
	if (!featured) return null;
	const made = await importSongStemsIntoStudio(featured.accountId, userId, featured.id);
	if (!made || made === "empty") return null;
	await setAppSetting("homeStudioSongId", made.ideaId);
	return made;
}

export async function featuredSong() {
	const chosen = await getAppSetting("featuredSongId");
	if (chosen) {
		const found = await db.query.song.findFirst({
			where: and(eq(song.id, chosen), eq(song.status, "active")),
			columns: { slug: true },
			with: {
				project: { columns: { slug: true }, with: { account: { columns: { slug: true } } } },
			},
		});
		if (found) {
			const row = await songByPath(found.project.account.slug, found.project.slug, found.slug);
			if (row && isPublicSong(row)) return row;
		}
	}
	const fallback = await songByPath(
		DEFAULT_FEATURED_SONG.account,
		DEFAULT_FEATURED_SONG.project,
		DEFAULT_FEATURED_SONG.song,
	);
	return fallback && isPublicSong(fallback) ? fallback : null;
}

function isPublicSong(s: { isPrivate: boolean; status: string; project: { isPrivate: boolean } }) {
	return !s.isPrivate && !s.project.isPrivate && s.status === "active";
}

/** Every public, playable song on the platform, for the admin's featured-song picker. */
export async function listPublicSongs() {
	const rows = await db.query.song.findMany({
		where: and(eq(song.isPrivate, false), eq(song.status, "active")),
		columns: { id: true, title: true, slug: true, version: true },
		with: {
			project: {
				columns: { name: true, slug: true, isPrivate: true, status: true },
				with: { account: { columns: { name: true, slug: true, status: true } } },
			},
			stems: { where: mainStems, columns: { status: true } },
		},
	});
	return rows
		.filter(
			(r) =>
				!r.project.isPrivate &&
				r.project.status === "active" &&
				r.project.account.status === "active" &&
				r.stems.some((st) => st.status === "ready"),
		)
		.map((r) => ({
			id: r.id,
			title: r.title,
			version: r.version,
			project: r.project.name,
			account: r.project.account.name,
			path: `/${r.project.account.slug}/projects/${r.project.slug}/${r.slug}`,
			stems: r.stems.filter((st) => st.status === "ready").length,
		}))
		.sort((a, b) => a.account.localeCompare(b.account) || a.title.localeCompare(b.title));
}

// ---- the beta waitlist ---------------------------------------------------------

const { waitlistSignup } = schema;

/**
 * Joins the waitlist, or refreshes an existing entry. Returns what to do
 * next: "confirm" (a confirmation email is due, for a new or still-pending
 * address), "already" (confirmed or invited; nothing to send), or "removed"
 * (they left; the entry is revived as pending and a confirmation is due).
 */
export async function joinWaitlist(input: {
	email: string;
	name: string;
	updatesOk: boolean;
	source: string;
}) {
	const existing = await db.query.waitlistSignup.findFirst({
		where: eq(waitlistSignup.email, input.email),
	});
	if (existing) {
		if (existing.status === "confirmed" || existing.status === "invited") {
			return { next: "already" as const, row: existing };
		}
		const [row] = await db
			.update(waitlistSignup)
			.set({
				name: input.name || existing.name,
				updatesOk: input.updatesOk || existing.updatesOk,
				status: "pending",
				confirmToken: nanoid(32),
			})
			.where(eq(waitlistSignup.id, existing.id))
			.returning();
		return { next: "confirm" as const, row };
	}
	const [row] = await db
		.insert(waitlistSignup)
		.values({
			email: input.email,
			name: input.name,
			updatesOk: input.updatesOk,
			confirmToken: nanoid(32),
			manageToken: nanoid(32),
			source: input.source,
		})
		.returning();
	return { next: "confirm" as const, row };
}

/** The confirmation link: pending → confirmed. Returns the entry, or null for a token that is not open. */
export async function confirmWaitlist(token: string) {
	const [row] = await db
		.update(waitlistSignup)
		.set({ status: "confirmed", confirmedAt: new Date() })
		.where(and(eq(waitlistSignup.confirmToken, token), eq(waitlistSignup.status, "pending")))
		.returning();
	return row ?? null;
}

export function waitlistByManageToken(token: string) {
	return db.query.waitlistSignup.findFirst({ where: eq(waitlistSignup.manageToken, token) });
}

/** The manage link: consent on or off, or leave the list (the row stays as "removed" so a re-join needs a new confirmation). */
export async function setWaitlistPrefs(
	token: string,
	action: "updates-on" | "updates-off" | "leave",
) {
	const [row] = await db
		.update(waitlistSignup)
		.set(
			action === "leave"
				? { status: "removed", updatesOk: false }
				: { updatesOk: action === "updates-on" },
		)
		.where(eq(waitlistSignup.manageToken, token))
		.returning();
	return row ?? null;
}

/** Every entry for /admin/waitlist: confirmed first, then pending, newest first within each. */
export async function listWaitlist() {
	const rows = await db.query.waitlistSignup.findMany({
		orderBy: [asc(waitlistSignup.status), desc(waitlistSignup.createdAt)],
		with: { inviteCode: { columns: { code: true, uses: true, maxUses: true, revokedAt: true } } },
	});
	const order: Record<string, number> = { confirmed: 0, pending: 1, invited: 2, removed: 3 };
	return rows.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
}

export function waitlistById(id: string) {
	return db.query.waitlistSignup.findFirst({ where: eq(waitlistSignup.id, id) });
}

/** An invite went out: the entry keeps the code it was sent. */
export async function markWaitlistInvited(id: string, inviteCodeId: string) {
	await db
		.update(waitlistSignup)
		.set({ status: "invited", invitedAt: new Date(), inviteCodeId })
		.where(eq(waitlistSignup.id, id));
}

export async function removeWaitlist(id: string) {
	const [row] = await db
		.delete(waitlistSignup)
		.where(eq(waitlistSignup.id, id))
		.returning({ id: waitlistSignup.id });
	return !!row;
}

// ---- beats (docs/drum-machine.md, Phase 3) ----

/** The account's saved beats, newest first, each with its project and the song it belongs to, if any. */
// ---- custom drum kits (docs/drum-machine.md, "Custom kits") ------------------------------

/** The kit's account (null for a site kit), or null when there is no such kit. */
export async function accountOfDrumKit(kitId: string) {
	const row = await db.query.drumKit.findFirst({
		where: eq(drumKit.id, kitId),
		columns: { id: true, accountId: true },
	});
	return row ? { accountId: row.accountId } : null;
}
export async function accountOfDrumSamplePathname(pathname: string) {
	const row = await db.query.drumSample.findFirst({
		where: eq(drumSample.pathname, pathname),
		columns: { accountId: true },
	});
	return row?.accountId ?? null;
}
const kitScope = (accountId: string | null) =>
	accountId ? eq(drumKit.accountId, accountId) : isNull(drumKit.accountId);

/**
 * The kits a page may play: the site's and then the account's, each
 * voice's ready file with a URL the browser may fetch (presented for the
 * private store). A voice without a ready file is left out: it is silent.
 */
export async function listDrumKitManifests(accountId: string | null): Promise<DrumKitManifest[]> {
	const rows = await db.query.drumKit.findMany({
		where: accountId
			? or(isNull(drumKit.accountId), eq(drumKit.accountId, accountId))
			: isNull(drumKit.accountId),
		orderBy: [asc(drumKit.createdAt)],
		with: {
			samples: {
				where: eq(drumSample.status, "ready"),
				orderBy: [desc(drumSample.createdAt)],
				columns: { voice: true, url: true },
			},
		},
	});
	const out: DrumKitManifest[] = [];
	for (const k of rows) {
		const samples: DrumKitManifest["samples"] = {};
		for (const smp of k.samples) {
			if (samples[smp.voice]) continue; // the newest ready file per voice
			samples[smp.voice] = k.accountId ? ((await presentUrl(smp.url)) ?? smp.url) : smp.url;
		}
		out.push({ id: k.id, name: k.name, scope: k.accountId ? "account" : "site", samples });
	}
	// The site's first, then the account's.
	return out.sort((a, b) => (a.scope === b.scope ? 0 : a.scope === "site" ? -1 : 1));
}

/**
 * A built-in kit's row (the id is the kit's own, "acoustic" or "room"),
 * made the first time a system admin replaces one of its drums: its
 * samples override the static files voice by voice (docs/drum-machine.md,
 * "Custom kits"), and the kit itself is never renamed or deleted.
 */
export async function ensureBuiltinKitRow(id: string) {
	if (!isOverridableKit(id)) return null;
	const existing = await db.query.drumKit.findFirst({
		where: eq(drumKit.id, id),
		columns: { id: true },
	});
	if (existing) return existing;
	const [row] = await db
		.insert(drumKit)
		.values({ id, accountId: null, name: DRUM_KITS.find((k) => k.id === id)?.label ?? id })
		.returning({ id: drumKit.id });
	return row;
}

/** The kits for a manager: every sample row with its state, so an upload under way shows; `accountId` null lists the site's, the two built-ins first (their rows, or empty ones until a drum is replaced). */
export async function listDrumKitsFor(accountId: string | null) {
	const rows = await db.query.drumKit.findMany({
		where: kitScope(accountId),
		orderBy: [asc(drumKit.createdAt)],
		with: {
			samples: {
				where: ne(drumSample.status, "failed"),
				orderBy: [desc(drumSample.createdAt)],
				columns: {
					id: true,
					voice: true,
					status: true,
					filename: true,
					contentType: true,
					sizeBytes: true,
					url: true,
					source: true,
					createdAt: true,
				},
				with: { uploader: { columns: { name: true } } },
			},
		},
	});
	const listed = await Promise.all(
		rows.map(async (k) => ({
			id: k.id,
			name: k.name,
			scope: (k.accountId ? "account" : "site") as "account" | "site",
			builtin: isOverridableKit(k.id),
			samples: await Promise.all(
				k.samples.map(async ({ uploader, ...smp }) => ({
					...smp,
					uploadedBy: uploader?.name ?? null,
					url: smp.url && k.accountId ? ((await presentUrl(smp.url)) ?? smp.url) : smp.url,
				})),
			),
		})),
	);
	if (accountId) return listed;
	const builtins = OVERRIDABLE_KITS.map(
		(id) =>
			listed.find((k) => k.id === id) ?? {
				id,
				name: DRUM_KITS.find((k) => k.id === id)?.label ?? id,
				scope: "site" as const,
				builtin: true,
				samples: [],
			},
	);
	return [...builtins, ...listed.filter((k) => !isOverridableKit(k.id))];
}

export async function createDrumKit(accountId: string | null, userId: string, name: string) {
	if (accountId) {
		const [{ n }] = await db
			.select({ n: sql<number>`count(*)` })
			.from(drumKit)
			.where(eq(drumKit.accountId, accountId));
		if (n >= MAX_DRUM_KITS_PER_ACCOUNT) return "full" as const;
	}
	const [row] = await db
		.insert(drumKit)
		.values({ accountId, createdBy: userId, name: name.trim() })
		.returning();
	return row;
}
export async function renameDrumKit(accountId: string | null, id: string, name: string) {
	if (isOverridableKit(id)) return null;
	const [row] = await db
		.update(drumKit)
		.set({ name: name.trim() })
		.where(and(eq(drumKit.id, id), kitScope(accountId)))
		.returning({ id: drumKit.id, name: drumKit.name });
	return row ?? null;
}
/** The kit, its samples and their files; a built-in's row stays (its drums are removed one by one, back to the static files). */
export async function deleteDrumKit(accountId: string | null, id: string) {
	if (isOverridableKit(id)) return false;
	const kit = await db.query.drumKit.findFirst({
		where: and(eq(drumKit.id, id), kitScope(accountId)),
		columns: { id: true },
		with: { samples: { columns: { url: true } } },
	});
	if (!kit) return false;
	await db.delete(drumSample).where(eq(drumSample.kitId, id));
	await db.delete(drumKit).where(eq(drumKit.id, id));
	await deleteBlobs(kit.samples.map((smp) => smp.url));
	return true;
}
/** Step 1 of a sample upload: the row, reserved; the kit must be the scope's. */
export async function createDrumSample(
	accountId: string | null,
	userId: string,
	kitId: string,
	voice: DrumVoiceId,
	file: NewStemFile,
) {
	const kit = await db.query.drumKit.findFirst({
		where: and(eq(drumKit.id, kitId), kitScope(accountId)),
		columns: { id: true },
	});
	if (!kit) return null;
	const id = nanoid();
	const [row] = await db
		.insert(drumSample)
		.values({
			id,
			kitId,
			accountId,
			voice,
			url: "",
			pathname: drumSamplePathname(accountId, kitId, id, file.filename),
			filename: file.filename,
			contentType: file.contentType,
			sizeBytes: file.sizeBytes,
			uploadedBy: userId,
		})
		.returning();
	return row;
}
export function findUploadingDrumSample(pathname: string) {
	return db.query.drumSample.findFirst({
		where: and(eq(drumSample.pathname, pathname), eq(drumSample.status, "uploading")),
	});
}
export async function drumSampleOwner(id: string) {
	const row = await db.query.drumSample.findFirst({
		where: eq(drumSample.id, id),
		columns: { kitId: true, accountId: true, pathname: true },
	});
	return row ?? null;
}
/** Step 3: the file is up; the voice's earlier files go, so a kit keeps one file per voice. */
export async function markDrumSampleReady(id: string, url: string) {
	const [row] = await db
		.update(drumSample)
		.set({ status: "ready", url })
		.where(eq(drumSample.id, id))
		.returning({ id: drumSample.id, kitId: drumSample.kitId, voice: drumSample.voice });
	if (!row) return null;
	const older = await db
		.delete(drumSample)
		.where(
			and(
				eq(drumSample.kitId, row.kitId),
				eq(drumSample.voice, row.voice),
				ne(drumSample.id, row.id),
			),
		)
		.returning({ url: drumSample.url });
	await deleteBlobs(older.map((o) => o.url));
	return row;
}
/** Production backstop from Vercel's completion webhook. */
export async function recordDrumSampleUrl(pathname: string, url: string) {
	const row = await db.query.drumSample.findFirst({
		where: and(eq(drumSample.pathname, pathname), eq(drumSample.status, "uploading")),
		columns: { id: true },
	});
	if (row) await markDrumSampleReady(row.id, url);
}
/** Where a sample came from, as the uploader or an admin wrote it (provenance). */
export async function setDrumSampleSource(id: string, source: string) {
	const [row] = await db
		.update(drumSample)
		.set({ source })
		.where(eq(drumSample.id, id))
		.returning({ id: drumSample.id, source: drumSample.source });
	return row ?? null;
}
export async function deleteDrumSample(id: string) {
	const [row] = await db
		.delete(drumSample)
		.where(eq(drumSample.id, id))
		.returning({ url: drumSample.url });
	if (!row) return false;
	await deleteBlobs([row.url]);
	return true;
}
/** Every kit of the account with its files, for the account's deletion (src/lib/server/cascade.ts collects the rows; the files go here). */
export async function deleteAccountDrumKits(accountId: string) {
	const samples = await db
		.delete(drumSample)
		.where(eq(drumSample.accountId, accountId))
		.returning({ url: drumSample.url });
	await db.delete(drumKit).where(eq(drumKit.accountId, accountId));
	await deleteBlobs(samples.map((smp) => smp.url));
}

export async function listBeats(accountId: string) {
	return db.query.beat.findMany({
		where: eq(beat.accountId, accountId),
		orderBy: [desc(beat.updatedAt)],
		columns: { id: true, name: true, data: true, songId: true, createdBy: true, updatedAt: true },
		with: { song: { columns: { id: true, title: true } } },
	});
}

/**
 * What the drum machine needs of a song a beat is for (docs/drum-machine.md,
 * Phase 3): its title, its page, and its tempo and meter at the start
 * (the "tempo" and "meter" changes at 0) to seed a new beat. Null when the
 * song is not the account's.
 */
export async function songForBeat(accountId: string, songId: string) {
	const s = await db.query.song.findFirst({
		where: and(eq(song.id, songId), eq(song.accountId, accountId)),
		columns: { id: true, title: true, slug: true, changes: true },
		with: { project: { columns: { slug: true } }, account: { columns: { slug: true } } },
	});
	if (!s) return null;
	const at0 = (kind: string) =>
		s.changes.filter((c) => c.kind === kind).sort((a, b) => a.start - b.start)[0]?.value ?? null;
	const bpm = Number(at0("tempo"));
	return {
		id: s.id,
		title: s.title,
		href: `/${s.account.slug}/projects/${s.project.slug}/${s.slug}`,
		bpm: Number.isFinite(bpm) && bpm > 0 ? Math.round(bpm) : null,
		meter: at0("meter"),
	};
}

export async function createBeat(
	accountId: string,
	userId: string,
	name: string,
	data: DrumProject,
	songId: string | null = null,
) {
	const [row] = await db
		.insert(beat)
		.values({ accountId, createdBy: userId, name: name.trim() || "Untitled beat", data, songId })
		.returning();
	return row!;
}

export async function updateBeat(
	accountId: string,
	id: string,
	patch: { name: string; data: DrumProject },
) {
	const [row] = await db
		.update(beat)
		.set({ name: patch.name.trim() || "Untitled beat", data: patch.data })
		.where(and(eq(beat.id, id), eq(beat.accountId, accountId)))
		.returning();
	return row ?? null;
}

export async function renameBeat(accountId: string, id: string, name: string) {
	const [row] = await db
		.update(beat)
		.set({ name: name.trim() || "Untitled beat" })
		.where(and(eq(beat.id, id), eq(beat.accountId, accountId)))
		.returning();
	return row ?? null;
}

export async function deleteBeat(accountId: string, id: string) {
	await db.delete(beat).where(and(eq(beat.id, id), eq(beat.accountId, accountId)));
}

// ---- chord progressions (docs/chord-player.md, "The progression pad") ----

/** The account's saved progressions, newest first (a kilobyte or so each). */
export async function listProgressions(accountId: string) {
	return db.query.progression.findMany({
		where: eq(progression.accountId, accountId),
		orderBy: [desc(progression.updatedAt)],
		columns: { id: true, name: true, data: true, notes: true, createdBy: true, updatedAt: true },
	});
}

export async function createProgression(
	accountId: string,
	userId: string,
	name: string,
	data: ProgressionData,
	notes = "",
) {
	const [row] = await db
		.insert(progression)
		.values({
			accountId,
			createdBy: userId,
			name: name.trim() || "Untitled progression",
			data,
			notes,
		})
		.returning();
	return row!;
}

export async function updateProgression(
	accountId: string,
	id: string,
	patch: { name: string; data: ProgressionData; notes?: string },
) {
	const [row] = await db
		.update(progression)
		.set({
			name: patch.name.trim() || "Untitled progression",
			data: patch.data,
			...(patch.notes === undefined ? {} : { notes: patch.notes }),
		})
		.where(and(eq(progression.id, id), eq(progression.accountId, accountId)))
		.returning();
	return row ?? null;
}

/** The note board of a progression; true when the row was the account's. */
export async function setProgressionNotes(accountId: string, id: string, notes: string) {
	const [row] = await db
		.update(progression)
		.set({ notes })
		.where(and(eq(progression.id, id), eq(progression.accountId, accountId)))
		.returning({ id: progression.id });
	return !!row;
}

/** Removes a progression left with neither chords nor notes (the notes emptied on a pad never played); true when it went. */
export async function deleteProgressionIfEmpty(accountId: string, id: string) {
	const row = await db.query.progression.findFirst({
		where: and(eq(progression.id, id), eq(progression.accountId, accountId)),
		columns: { data: true, notes: true },
	});
	if (!row || row.data.entries.length > 0 || row.notes.trim()) return false;
	await db.delete(progression).where(eq(progression.id, id));
	return true;
}

export async function renameProgression(accountId: string, id: string, name: string) {
	const [row] = await db
		.update(progression)
		.set({ name: name.trim() || "Untitled progression" })
		.where(and(eq(progression.id, id), eq(progression.accountId, accountId)))
		.returning();
	return row ?? null;
}

export async function deleteProgression(accountId: string, id: string) {
	await db
		.delete(progression)
		.where(and(eq(progression.id, id), eq(progression.accountId, accountId)));
}

// ---- chord styles (docs/chord-player.md, "Styles") ----

export async function listChordStyles(accountId: string) {
	return db.query.chordStyle.findMany({
		where: eq(chordStyle.accountId, accountId),
		orderBy: [desc(chordStyle.updatedAt)],
		columns: { id: true, name: true, data: true, createdBy: true, updatedAt: true },
	});
}

export async function createChordStyle(
	accountId: string,
	userId: string,
	name: string,
	data: ChordStyleData,
) {
	const [row] = await db
		.insert(chordStyle)
		.values({ accountId, createdBy: userId, name: name.trim() || "Untitled style", data })
		.returning();
	return row!;
}

export async function updateChordStyle(
	accountId: string,
	id: string,
	patch: { name: string; data: ChordStyleData },
) {
	const [row] = await db
		.update(chordStyle)
		.set({ name: patch.name.trim() || "Untitled style", data: patch.data })
		.where(and(eq(chordStyle.id, id), eq(chordStyle.accountId, accountId)))
		.returning();
	return row ?? null;
}

export async function renameChordStyle(accountId: string, id: string, name: string) {
	const [row] = await db
		.update(chordStyle)
		.set({ name: name.trim() || "Untitled style" })
		.where(and(eq(chordStyle.id, id), eq(chordStyle.accountId, accountId)))
		.returning();
	return row ?? null;
}

export async function deleteChordStyle(accountId: string, id: string) {
	await db
		.delete(chordStyle)
		.where(and(eq(chordStyle.id, id), eq(chordStyle.accountId, accountId)));
}

// ---- piano presets (docs/piano.md, "Presets") ----

/** The account's piano presets: the slotted ones first by slot, then the rest newest first. */
export async function listPianoPresets(accountId: string) {
	const rows = await db.query.pianoPreset.findMany({
		where: eq(pianoPreset.accountId, accountId),
		orderBy: [desc(pianoPreset.updatedAt)],
		columns: {
			id: true,
			name: true,
			slot: true,
			chordSlot: true,
			data: true,
			createdBy: true,
			updatedAt: true,
		},
	});
	return rows.sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99));
}

/** The slot column an instrument's buttons use on the shared library (docs/piano.md, "Presets"). */
const slotColumn = (instrument: PresetInstrument) =>
	instrument === "chords" ? pianoPreset.chordSlot : pianoPreset.slot;
const slotPatch = (instrument: PresetInstrument, slot: number | null) =>
	instrument === "chords" ? { chordSlot: slot } : { slot };

/** At most one preset of an account on an instrument's slot: the slot comes off whatever held it. */
async function freePianoSlot(
	accountId: string,
	slot: number,
	instrument: PresetInstrument,
	except?: string,
) {
	await db
		.update(pianoPreset)
		.set(slotPatch(instrument, null))
		.where(
			and(
				eq(pianoPreset.accountId, accountId),
				eq(slotColumn(instrument), slot),
				...(except ? [ne(pianoPreset.id, except)] : []),
			),
		);
}

export async function createPianoPreset(
	accountId: string,
	userId: string,
	name: string,
	data: PianoPresetData,
	slot: number | null,
	instrument: PresetInstrument = "piano",
) {
	if (slot) await freePianoSlot(accountId, slot, instrument);
	const [row] = await db
		.insert(pianoPreset)
		.values({
			accountId,
			createdBy: userId,
			name: name.trim() || "Untitled preset",
			data,
			...slotPatch(instrument, slot),
		})
		.returning();
	return row!;
}

export async function updatePianoPreset(
	accountId: string,
	id: string,
	patch: {
		name: string;
		data: PianoPresetData;
		slot?: number | null;
		instrument?: PresetInstrument;
	},
) {
	const instrument = patch.instrument ?? "piano";
	if (patch.slot) await freePianoSlot(accountId, patch.slot, instrument, id);
	const [row] = await db
		.update(pianoPreset)
		.set({
			name: patch.name.trim() || "Untitled preset",
			data: patch.data,
			...(patch.slot === undefined ? {} : slotPatch(instrument, patch.slot)),
		})
		.where(and(eq(pianoPreset.id, id), eq(pianoPreset.accountId, accountId)))
		.returning();
	return row ?? null;
}

export async function renamePianoPreset(accountId: string, id: string, name: string) {
	const [row] = await db
		.update(pianoPreset)
		.set({ name: name.trim() || "Untitled preset" })
		.where(and(eq(pianoPreset.id, id), eq(pianoPreset.accountId, accountId)))
		.returning();
	return row ?? null;
}

export async function setPianoPresetSlot(
	accountId: string,
	id: string,
	slot: number | null,
	instrument: PresetInstrument = "piano",
) {
	if (slot) await freePianoSlot(accountId, slot, instrument, id);
	const [row] = await db
		.update(pianoPreset)
		.set(slotPatch(instrument, slot))
		.where(and(eq(pianoPreset.id, id), eq(pianoPreset.accountId, accountId)))
		.returning();
	return row ?? null;
}

export async function deletePianoPreset(accountId: string, id: string) {
	await db
		.delete(pianoPreset)
		.where(and(eq(pianoPreset.id, id), eq(pianoPreset.accountId, accountId)));
}

export async function countPianoPresets(accountId: string) {
	const [row] = await db
		.select({ n: count() })
		.from(pianoPreset)
		.where(eq(pianoPreset.accountId, accountId));
	return row?.n ?? 0;
}

/** The site's five demo presets (`pianoPresets`, set from the piano by a system admin), a null for an empty slot. */
/** The site's default presets for an instrument's five buttons, an app setting per instrument. */
const siteSettingKey = (instrument: PresetInstrument) =>
	instrument === "chords" ? "chordPresets" : "pianoPresets";
export async function sitePianoPresets(
	instrument: PresetInstrument = "piano",
): Promise<(NamedPianoPreset | null)[]> {
	const raw = await getAppSetting(siteSettingKey(instrument));
	const slots: (NamedPianoPreset | null)[] = Array.from({ length: PIANO_PRESET_SLOTS }, () => null);
	if (!raw) return slots;
	try {
		const json = JSON.parse(raw) as unknown[];
		json.forEach((entry, i) => {
			const parsed = v.safeParse(NamedPianoPresetSchema, entry);
			if (i < PIANO_PRESET_SLOTS && parsed.success) slots[i] = parsed.output;
		});
	} catch {
		// An unreadable setting is an empty rack.
	}
	return slots;
}

export async function setSitePianoPreset(
	slot: number,
	preset: NamedPianoPreset | null,
	instrument: PresetInstrument = "piano",
) {
	const slots = await sitePianoPresets(instrument);
	slots[slot - 1] = preset;
	await setAppSetting(siteSettingKey(instrument), JSON.stringify(slots));
}

// ---- amp presets (docs/practice-amp.md, "Presets") ----

/** The account's amp presets, both instruments: the slotted ones first by slot, then the rest newest first. */
export async function listAmpPresets(accountId: string) {
	const rows = await db.query.ampPreset.findMany({
		where: eq(ampPreset.accountId, accountId),
		orderBy: [desc(ampPreset.updatedAt)],
		columns: {
			id: true,
			name: true,
			instrument: true,
			slot: true,
			data: true,
			createdBy: true,
			updatedAt: true,
		},
	});
	return rows.sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99));
}

/** At most one preset of an account on an instrument's slot: the slot comes off whatever held it. */
async function freeAmpSlot(
	accountId: string,
	instrument: AmpInstrument,
	slot: number,
	except?: string,
) {
	await db
		.update(ampPreset)
		.set({ slot: null })
		.where(
			and(
				eq(ampPreset.accountId, accountId),
				eq(ampPreset.instrument, instrument),
				eq(ampPreset.slot, slot),
				...(except ? [ne(ampPreset.id, except)] : []),
			),
		);
}

export async function createAmpPreset(
	accountId: string,
	userId: string,
	name: string,
	instrument: AmpInstrument,
	data: AmpPresetData,
	slot: number | null,
) {
	if (slot) await freeAmpSlot(accountId, instrument, slot);
	const [row] = await db
		.insert(ampPreset)
		.values({
			accountId,
			createdBy: userId,
			name: name.trim() || "Untitled preset",
			instrument,
			data,
			slot,
		})
		.returning();
	return row!;
}

export async function updateAmpPreset(
	accountId: string,
	id: string,
	patch: { name: string; instrument: AmpInstrument; data: AmpPresetData; slot?: number | null },
) {
	if (patch.slot) await freeAmpSlot(accountId, patch.instrument, patch.slot, id);
	const [row] = await db
		.update(ampPreset)
		.set({
			name: patch.name.trim() || "Untitled preset",
			instrument: patch.instrument,
			data: patch.data,
			...(patch.slot === undefined ? {} : { slot: patch.slot }),
		})
		.where(and(eq(ampPreset.id, id), eq(ampPreset.accountId, accountId)))
		.returning();
	return row ?? null;
}

export async function renameAmpPreset(accountId: string, id: string, name: string) {
	const [row] = await db
		.update(ampPreset)
		.set({ name: name.trim() || "Untitled preset" })
		.where(and(eq(ampPreset.id, id), eq(ampPreset.accountId, accountId)))
		.returning();
	return row ?? null;
}

/** Put a preset on one of its instrument's slot buttons (taking the slot from any other), or take it off (null). */
export async function setAmpPresetSlot(accountId: string, id: string, slot: number | null) {
	const current = await db.query.ampPreset.findFirst({
		where: and(eq(ampPreset.id, id), eq(ampPreset.accountId, accountId)),
		columns: { instrument: true },
	});
	if (!current) return null;
	if (slot) await freeAmpSlot(accountId, current.instrument, slot, id);
	const [row] = await db
		.update(ampPreset)
		.set({ slot })
		.where(and(eq(ampPreset.id, id), eq(ampPreset.accountId, accountId)))
		.returning();
	return row ?? null;
}

export async function deleteAmpPreset(accountId: string, id: string) {
	await db.delete(ampPreset).where(and(eq(ampPreset.id, id), eq(ampPreset.accountId, accountId)));
}

export async function countAmpPresets(accountId: string) {
	const [row] = await db
		.select({ n: count() })
		.from(ampPreset)
		.where(eq(ampPreset.accountId, accountId));
	return row?.n ?? 0;
}

/** The site's default amp presets for an instrument's six buttons (an app setting per instrument, set from the amp by a system admin), a null for an empty slot. */
const ampSiteKey = (instrument: AmpInstrument) => `ampPresets:${instrument}`;
export async function siteAmpPresets(
	instrument: AmpInstrument,
): Promise<(NamedAmpPreset | null)[]> {
	const raw = await getAppSetting(ampSiteKey(instrument));
	const slots: (NamedAmpPreset | null)[] = Array.from({ length: AMP_PRESET_SLOTS }, () => null);
	if (!raw) return slots;
	try {
		const json = JSON.parse(raw) as unknown[];
		json.forEach((entry, i) => {
			const parsed = v.safeParse(NamedAmpPresetSchema, entry);
			if (i < AMP_PRESET_SLOTS && parsed.success) slots[i] = parsed.output;
		});
	} catch {
		// An unreadable setting is an empty rack.
	}
	return slots;
}

export async function setSiteAmpPreset(
	instrument: AmpInstrument,
	slot: number,
	preset: NamedAmpPreset | null,
) {
	const slots = await siteAmpPresets(instrument);
	slots[slot - 1] = preset;
	await setAppSetting(ampSiteKey(instrument), JSON.stringify(slots));
}

/**
 * What a song page knows that a DAWproject's metadata can carry
 * (utils/dawproject.ts, docs/multitrack-recorder.md "Song metadata in the
 * files"): the performers as the artist, the composers (or the songwriter
 * line) as the songwriter, the producers, the year it was written, and the
 * song's path on the site when it is public (the caller puts the origin in
 * front). Null when the song is not the account's.
 */
export async function songExportMetadata(accountId: string, songId: string) {
	const row = await db.query.song.findFirst({
		where: and(eq(song.accountId, accountId), eq(song.id, songId)),
		columns: { slug: true, isPrivate: true, songwriter: true, writtenOn: true },
		with: {
			credits: {
				orderBy: [asc(songCredit.sortOrder), asc(songCredit.createdAt)],
				columns: { role: true },
				with: { artist: { columns: { name: true } } },
			},
			project: {
				columns: { slug: true, isPrivate: true },
				with: { account: { columns: { slug: true } } },
			},
		},
	});
	if (!row) return null;
	const names = (role: CreditRole) =>
		row.credits
			.filter((c) => c.role === role)
			.map((c) => c.artist.name)
			.join(", ");
	const year = row.writtenOn?.match(/^(\d{4})/)?.[1] ?? "";
	const isPublic = !row.isPrivate && !row.project.isPrivate;
	return {
		artist: names("performer"),
		songwriter: names("composer") || row.songwriter,
		producer: names("producer"),
		year,
		path: isPublic ? `/${row.project.account.slug}/projects/${row.project.slug}/${row.slug}` : "",
	};
}

// ---- the dashboard (docs/dashboard-plan.md) ------------------------------------

/**
 * The account's `n` newest sessions (by their day, then when they were
 * made, as `listRecordingSessions` orders them), each with how many
 * recordings are ready in it.
 */
export async function recentRecordingSessions(accountId: string, n: number) {
	const rows = await db.query.recordingSession.findMany({
		where: eq(recordingSession.accountId, accountId),
		orderBy: [desc(recordingSession.startsOn), desc(recordingSession.createdAt)],
		limit: n,
		columns: { id: true, name: true, place: true, kind: true, startsOn: true },
		with: {
			recordings: {
				where: and(eq(sessionRecording.accountId, accountId), eq(sessionRecording.status, "ready")),
				columns: { id: true },
			},
		},
	});
	return rows.map(({ recordings, ...session }) => ({
		...session,
		recordingCount: recordings.length,
	}));
}

/** The account's `n` most recently updated set lists, for the dashboard's "Your Set Lists": how many rows each holds and who made it (as `listSetLists`). */
export async function recentSetLists(accountId: string, n: number) {
	const rows = await db.query.setList.findMany({
		where: eq(setList.accountId, accountId),
		orderBy: [desc(setList.updatedAt), desc(setList.createdAt)],
		limit: n,
		columns: { id: true, title: true, createdAt: true, updatedAt: true },
		with: { creator: { columns: { name: true } }, items: { columns: { id: true } } },
	});
	return rows.map((r) => ({
		id: r.id,
		title: r.title,
		createdAt: r.createdAt,
		updatedAt: r.updatedAt,
		itemCount: r.items.length,
		creator: r.creator ? { name: r.creator.name } : null,
	}));
}

/** The account's `n` most recently updated active projects, with their song counts and the fields the view rules read. */
export async function recentProjects(accountId: string, n: number) {
	const rows = await db.query.project.findMany({
		where: and(eq(project.accountId, accountId), eq(project.status, "active")),
		orderBy: [desc(project.updatedAt)],
		limit: n,
		columns: {
			id: true,
			name: true,
			slug: true,
			isPrivate: true,
			isRestricted: true,
			updatedAt: true,
		},
		with: { songs: { where: eq(song.status, "active"), columns: { id: true } } },
	});
	return rows.map(({ songs, ...p }) => ({ ...p, songCount: songs.length }));
}

/**
 * The account's `n` most recently updated active songs, each with its
 * project's name and address, the fields the view rules read, its counts
 * of ready stems and demos, and what `songStage` reads (whether a ready
 * stem and a ready mix exist).
 */
export async function recentSongs(accountId: string, n: number) {
	const rows = await db.query.song.findMany({
		where: and(eq(song.accountId, accountId), eq(song.status, "active")),
		orderBy: [desc(song.updatedAt)],
		limit: n,
		columns: {
			id: true,
			title: true,
			slug: true,
			projectId: true,
			isPrivate: true,
			stage: true,
			isFinished: true,
			createdAt: true,
			updatedAt: true,
		},
		with: {
			project: {
				columns: { name: true, slug: true, status: true, isPrivate: true, isRestricted: true },
			},
			stems: { where: and(eq(stem.status, "ready"), mainStems), columns: { id: true } },
			mixes: { where: eq(songMix.status, "ready"), columns: { id: true } },
			demos: { where: eq(demo.status, "ready"), columns: { id: true } },
		},
	});
	return rows.map(({ stems, mixes, demos, ...s }) => ({
		...s,
		stemCount: stems.length,
		demoCount: demos.length,
		hasStem: stems.length > 0,
		hasMix: mixes.length > 0,
	}));
}

/**
 * Practice nudges for the dashboard (docs/dashboard-plan.md, step 5): the
 * account's active, unfinished songs nobody has changed since `staleBefore`
 * ("stale"), and its songs with a chart but no ready stem or demo yet
 * ("chart-no-recording"); each with the facts `canViewSong` reads.
 */
export async function accountNudges(
	accountId: string,
	accountSlug: string,
	staleBefore: Date,
): Promise<Nudge[]> {
	const rows = await db.query.song.findMany({
		where: and(eq(song.accountId, accountId), eq(song.status, "active")),
		columns: {
			id: true,
			title: true,
			slug: true,
			isPrivate: true,
			projectId: true,
			isFinished: true,
			chartMarkdown: true,
			updatedAt: true,
		},
		with: {
			project: { columns: { slug: true, status: true, isPrivate: true, isRestricted: true } },
			stems: { where: and(eq(stem.status, "ready"), mainStems), columns: { id: true } },
			demos: { where: eq(demo.status, "ready"), columns: { id: true } },
		},
	});
	const out: Nudge[] = [];
	for (const r of rows) {
		if (r.project.status !== "active") continue;
		const facts = {
			id: r.id,
			isPrivate: r.isPrivate,
			projectId: r.projectId,
			project: { isPrivate: r.project.isPrivate, isRestricted: r.project.isRestricted },
		};
		const href = `/${accountSlug}/projects/${r.project.slug}/${r.slug}`;
		if (!r.isFinished && r.updatedAt.getTime() < staleBefore.getTime())
			out.push({
				id: `stale:${r.id}`,
				kind: "stale",
				title: r.title,
				href,
				at: r.updatedAt,
				song: facts,
			});
		if (r.chartMarkdown.trim() && r.stems.length === 0 && r.demos.length === 0)
			out.push({
				id: `chart-no-recording:${r.id}`,
				kind: "chart-no-recording",
				title: r.title,
				href,
				at: r.updatedAt,
				song: facts,
			});
	}
	return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** The person's ideas (the Idea Recorder's, not loops or Studio songs) with no take yet, oldest first: a nudge to record one. */
export async function userIdeaNudges(userId: string): Promise<Nudge[]> {
	const rows = await db.query.idea.findMany({
		where: and(eq(idea.createdBy, userId), eq(idea.kind, "idea")),
		columns: { id: true, title: true, createdAt: true },
		with: { takes: { columns: { id: true } } },
	});
	return rows
		.filter((r) => r.takes.length === 0)
		.map((r) => ({
			id: `idea-no-take:${r.id}`,
			kind: "idea-no-take" as const,
			title: r.title,
			href: "/idea-recorder",
			at: r.createdAt,
			song: null,
		}))
		.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** The band at a glance, for the dashboard tile: how many members the account has and the names of those who have used Stem Shovel since `since` (a Better Auth session touched after it), alphabetically. */
export async function accountBand(
	accountId: string,
	since: Date,
): Promise<{ total: number; active: string[] }> {
	const members = await db.query.accountMember.findMany({
		where: eq(accountMember.accountId, accountId),
		columns: { userId: true },
		with: { user: { columns: { name: true } } },
	});
	if (members.length === 0) return { total: 0, active: [] };
	const sessions = await db
		.select({ userId: session.userId })
		.from(session)
		.where(
			and(
				inArray(
					session.userId,
					members.map((m) => m.userId),
				),
				gt(session.updatedAt, since),
			),
		);
	const activeIds = new Set(sessions.map((r) => r.userId));
	const active = members
		.filter((m) => activeIds.has(m.userId))
		.map((m) => m.user.name)
		.sort((a, b) => a.localeCompare(b));
	return { total: members.length, active };
}

/**
 * The person's last visit to their dashboard (docs/dashboard-plan.md, step
 * 5), for "since you were last here": returns the stamp as it stood (null
 * on the first visit) and moves it to `now`.
 */
export async function touchDashboardSeen(userId: string, now = new Date()): Promise<Date | null> {
	const row = await db.query.user.findFirst({
		where: eq(user.id, userId),
		columns: { dashboardSeenAt: true },
	});
	await db.update(user).set({ dashboardSeenAt: now }).where(eq(user.id, userId));
	return row?.dashboardSeenAt ?? null;
}

/** The person's dashboard stamp as it stands, without moving it: what a super admin viewing their dashboard reads (docs/security.md). */
export async function dashboardSeenAtOf(userId: string): Promise<Date | null> {
	const row = await db.query.user.findFirst({
		where: eq(user.id, userId),
		columns: { dashboardSeenAt: true },
	});
	return row?.dashboardSeenAt ?? null;
}

/** A user's id, name and email, or null when there is no such user. */
export async function userById(userId: string) {
	return (
		(await db.query.user.findFirst({
			where: eq(user.id, userId),
			columns: { id: true, name: true, email: true },
		})) ?? null
	);
}

/**
 * The accounts a person really belongs to, as `locals.memberships` holds
 * them before a super admin's acting ones join (src/hooks.server.ts). A
 * suspended account counts as no membership: its pages, mutations and
 * uploads all close.
 */
export async function membershipsOfUser(userId: string): Promise<Membership[]> {
	const rows = await db.query.accountMember.findMany({
		where: eq(accountMember.userId, userId),
		with: { account: { columns: { slug: true, name: true, status: true } } },
	});
	return rows
		.filter((m) => m.account.status === "active")
		.map((m) => ({
			accountId: m.accountId,
			slug: m.account.slug,
			name: m.account.name,
			role: m.role,
		}));
}

/** One thing a person pinned to their dashboard, resolved to where it lives and what `canViewSong` / `canViewProject` read. */
export interface DashboardPinRow {
	kind: DashboardPinKind;
	targetId: string;
	accountId: string;
	/** The song's title, the project's name, the session's display name (`sessionDisplayName`), or the set list's title. */
	title: string;
	/** `/<accountSlug>/projects/<project>/<song>`, `/<accountSlug>/projects/<project>`, `/<accountSlug>/sessions/s/<id>`, `/<accountSlug>/set-lists/<id>`. */
	href: string;
	/** The target's updatedAt. */
	at: Date;
	pinnedAt: Date;
	/** For a song pin: the facts `canViewSong` reads; otherwise null. */
	song: ActivitySongFacts | null;
	/** For a project pin: the facts `canViewProject` reads; otherwise null. */
	project: { id: string; isPrivate: boolean; isRestricted: boolean } | null;
}

/**
 * The person's pins across every account (docs/dashboard-plan.md, step 5),
 * newest pin first: one query for the pins, one per kind for the targets.
 * A pin whose target is gone or archived (a song in an archived project
 * too) is left out; the caller still drops what the person may not open.
 */
export async function listDashboardPins(userId: string): Promise<DashboardPinRow[]> {
	const pins = await db.query.dashboardPin.findMany({
		where: eq(dashboardPin.userId, userId),
		orderBy: [desc(dashboardPin.createdAt)],
	});
	if (pins.length === 0) return [];
	const idsOf = (kind: DashboardPinKind) =>
		pins.filter((p) => p.kind === kind).map((p) => p.targetId);
	const [songIds, projectIds, sessionIds, setListIds] = [
		idsOf("song"),
		idsOf("project"),
		idsOf("session"),
		idsOf("setList"),
	];
	const [songs, projects, sessions, setLists] = await Promise.all([
		songIds.length === 0
			? []
			: db.query.song.findMany({
					where: inArray(song.id, songIds),
					columns: {
						id: true,
						title: true,
						slug: true,
						isPrivate: true,
						projectId: true,
						status: true,
						updatedAt: true,
					},
					with: {
						account: { columns: { slug: true } },
						project: {
							columns: {
								slug: true,
								name: true,
								status: true,
								isPrivate: true,
								isRestricted: true,
							},
						},
					},
				}),
		projectIds.length === 0
			? []
			: db.query.project.findMany({
					where: inArray(project.id, projectIds),
					columns: {
						id: true,
						name: true,
						slug: true,
						status: true,
						isPrivate: true,
						isRestricted: true,
						updatedAt: true,
					},
					with: { account: { columns: { slug: true } } },
				}),
		sessionIds.length === 0
			? []
			: db.query.recordingSession.findMany({
					where: inArray(recordingSession.id, sessionIds),
					columns: {
						id: true,
						name: true,
						place: true,
						kind: true,
						startsOn: true,
						updatedAt: true,
					},
					with: { account: { columns: { slug: true } } },
				}),
		setListIds.length === 0
			? []
			: db.query.setList.findMany({
					where: inArray(setList.id, setListIds),
					columns: { id: true, title: true, updatedAt: true },
					with: { account: { columns: { slug: true } } },
				}),
	]);
	const songsById = new Map(songs.map((s) => [s.id, s]));
	const projectsById = new Map(projects.map((p) => [p.id, p]));
	const sessionsById = new Map(sessions.map((s) => [s.id, s]));
	const setListsById = new Map(setLists.map((l) => [l.id, l]));
	type Target = Omit<DashboardPinRow, "kind" | "targetId" | "accountId" | "pinnedAt">;
	// Each kind's target as the row's own fields, or null when it is gone or archived.
	const targetOf: Record<DashboardPinKind, (id: string) => Target | null> = {
		song: (id) => {
			const s = songsById.get(id);
			const place = s?.account ? songPlace(s.account.slug, s) : null;
			return s && place ? { ...place, at: s.updatedAt, project: null } : null;
		},
		project: (id) => {
			const p = projectsById.get(id);
			if (!p?.account || p.status !== "active") return null;
			return {
				title: p.name,
				href: `/${p.account.slug}/projects/${p.slug}`,
				at: p.updatedAt,
				song: null,
				project: { id: p.id, isPrivate: p.isPrivate, isRestricted: p.isRestricted },
			};
		},
		session: (id) => {
			const s = sessionsById.get(id);
			const place = s?.account ? sessionPlace(s.account.slug, s) : null;
			return s && place ? { ...place, at: s.updatedAt, project: null } : null;
		},
		setList: (id) => {
			const l = setListsById.get(id);
			if (!l?.account) return null;
			return {
				title: l.title,
				href: `/${l.account.slug}/set-lists/${l.id}`,
				at: l.updatedAt,
				song: null,
				project: null,
			};
		},
	};
	const rows: DashboardPinRow[] = [];
	for (const pin of pins) {
		const target = targetOf[pin.kind](pin.targetId);
		if (!target) continue;
		rows.push({
			kind: pin.kind,
			targetId: pin.targetId,
			accountId: pin.accountId,
			pinnedAt: pin.createdAt,
			...target,
		});
	}
	return rows;
}

/** Pins (or unpins) a song, project, session or set list on the person's own dashboard; pinning twice keeps one row. */
export async function setDashboardPin(
	userId: string,
	kind: DashboardPinKind,
	targetId: string,
	accountId: string,
	pinned: boolean,
): Promise<void> {
	if (pinned) {
		await db
			.insert(dashboardPin)
			.values({ userId, kind, targetId, accountId })
			.onConflictDoNothing({
				target: [dashboardPin.userId, dashboardPin.kind, dashboardPin.targetId],
			});
		return;
	}
	await db
		.delete(dashboardPin)
		.where(
			and(
				eq(dashboardPin.userId, userId),
				eq(dashboardPin.kind, kind),
				eq(dashboardPin.targetId, targetId),
			),
		);
}

/** The account's storage used against its plan, for the dashboard tile of an owner or admin: bytes stored (`accountStorageBytes`) and the plan's limits (null = unlimited, a founder account). */
export async function accountQuota(accountId: string) {
	const [bytes, row] = await Promise.all([
		accountStorageBytes(accountId),
		db.query.account.findFirst({
			where: eq(account.id, accountId),
			columns: { plan: true, isFounder: true, storageLimitBytes: true },
		}),
	]);
	const limits = row ? accountLimits(row) : { storageBytes: null, members: null };
	return { bytes, storageLimit: limits.storageBytes, memberLimit: limits.members };
}

/**
 * How much the account holds, for the dashboard's tile and onboarding
 * checklist: active projects and their active songs, sessions, ready
 * session recordings and members. With a viewer, the projects and songs are the ones they may
 * open (viewAccess.canViewProject): an admin's are the account's, a
 * member's leave out the restricted projects they are not on, so the tile
 * agrees with the lists.
 */
export async function accountCounts(accountId: string, who?: Viewer) {
	const count = sql<number>`count(*)`;
	const open =
		who && !isAccountAdmin(who.accountRole) ? await openProjectIds(accountId, who) : null;
	const projectsWhere = and(
		eq(project.accountId, accountId),
		eq(project.status, "active"),
		open ? inArray(project.id, open) : undefined,
	);
	// A song counts while its project is active too (an archived project's songs leave the lists with it).
	const songsWhere = and(
		eq(song.accountId, accountId),
		eq(song.status, "active"),
		eq(project.status, "active"),
		open ? inArray(song.projectId, open) : undefined,
	);
	const none = Promise.resolve([{ n: 0 }]);
	const [[projects], [songs], [sessions], [recordings], [members]] = await Promise.all([
		open?.length === 0 ? none : db.select({ n: count }).from(project).where(projectsWhere),
		open?.length === 0
			? none
			: db
					.select({ n: count })
					.from(song)
					.innerJoin(project, eq(project.id, song.projectId))
					.where(songsWhere),
		db.select({ n: count }).from(recordingSession).where(eq(recordingSession.accountId, accountId)),
		db
			.select({ n: count })
			.from(sessionRecording)
			.where(and(eq(sessionRecording.accountId, accountId), eq(sessionRecording.status, "ready"))),
		db.select({ n: count }).from(accountMember).where(eq(accountMember.accountId, accountId)),
	]);
	return {
		projects: Number(projects?.n ?? 0),
		songs: Number(songs?.n ?? 0),
		sessions: Number(sessions?.n ?? 0),
		recordings: Number(recordings?.n ?? 0),
		members: Number(members?.n ?? 0),
	};
}

/** The active projects of the account a person may open (viewAccess.canViewProject, with no share grants). */
async function openProjectIds(accountId: string, who: Viewer): Promise<string[]> {
	const rows = await db.query.project.findMany({
		where: and(eq(project.accountId, accountId), eq(project.status, "active")),
		columns: { id: true, isPrivate: true, isRestricted: true },
	});
	return rows.filter((p) => canViewProject(p, who, [])).map((p) => p.id);
}

/** The user's `n` newest ideas of one kind (ideas, loops), whichever account holds them: just enough to list and link (no takes, no URLs). */
export function recentUserIdeas(userId: string, kind: IdeaKind, n: number) {
	return db.query.idea.findMany({
		where: and(eq(idea.createdBy, userId), eq(idea.kind, kind)),
		orderBy: [desc(idea.createdAt)],
		limit: n,
		columns: { id: true, title: true, kind: true, createdAt: true },
	});
}

// ---- set lists (docs/band-plan.md, phase 1) ---------------------------------

/** What a set list row knows of its song: where it lives, what `canViewSong` reads, and whether the show view has a chart or lyrics to open. */
export interface SetListSongFacts {
	id: string;
	slug: string;
	title: string;
	isPrivate: boolean;
	projectId: string;
	project: { slug: string; name: string; isPrivate: boolean; isRestricted: boolean };
	hasChart: boolean;
	hasLyrics: boolean;
}

/**
 * One row of a set list: a song of the catalog (`song`, null once the song
 * or its project is gone or archived) or free text. A song row's stored
 * title is the band's own title for it ("Interbellum (acoustic)"), or ''
 * to follow the song's; a free-text row's is its text. `title` is what the
 * row reads as: the custom title when set, else the song's current title,
 * else the stored title. `customTitle` is the stored title of a song row
 * ('' when it follows the song; '' too for a free-text row), and
 * `songTitle` the song's own current title while it is the account's and
 * active (null otherwise).
 */
export interface SetListItemRow {
	id: string;
	songId: string | null;
	title: string;
	customTitle: string;
	songTitle: string | null;
	note: string;
	sortOrder: number;
	song: SetListSongFacts | null;
}

/** The `with` that loads a row's song with the facts `SetListSongFacts` needs. */
const setListItemWith = {
	song: {
		columns: {
			id: true,
			accountId: true,
			slug: true,
			title: true,
			isPrivate: true,
			projectId: true,
			status: true,
			chartMarkdown: true,
			lyricsMarkdown: true,
		},
		with: {
			project: {
				columns: { slug: true, name: true, isPrivate: true, isRestricted: true, status: true },
			},
		},
	},
} as const;

interface LoadedSetListItem {
	id: string;
	songId: string | null;
	title: string;
	note: string;
	sortOrder: number;
	song?: {
		id: string;
		accountId: string;
		slug: string;
		title: string;
		isPrivate: boolean;
		projectId: string;
		status: string;
		chartMarkdown: string;
		lyricsMarkdown: string;
		project: {
			slug: string;
			name: string;
			isPrivate: boolean;
			isRestricted: boolean;
			status: string;
		};
	} | null;
}

/**
 * A loaded row as the pages read it: the song only while it is the
 * account's and active in an active project. The display title is the
 * row's custom title, else the song's current title (an archived song's
 * too, so a row following it never reads blank), else the stored title.
 */
function setListItemRow(accountId: string, r: LoadedSetListItem): SetListItemRow {
	const { own, s } = setListSongOf(accountId, r);
	const customTitle = r.songId ? r.title : "";
	return {
		id: r.id,
		songId: r.songId,
		// The active song's title is the own song's title, so the own one covers both.
		title: customTitle || own?.title || r.title,
		customTitle,
		songTitle: s ? s.title : null,
		note: r.note,
		sortOrder: r.sortOrder,
		song: s ? setListSongFactsOf(s) : null,
	};
}

/** The row's song while it is the account's (`own`), and that song only while it and its project are active (`s`). */
function setListSongOf(accountId: string, r: LoadedSetListItem) {
	const own = r.song && r.song.accountId === accountId ? r.song : null;
	const s = own && own.status === "active" && own.project.status === "active" ? own : null;
	return { own, s };
}

/** What a set list row's page reads of its (own, active) song. */
function setListSongFactsOf(s: NonNullable<LoadedSetListItem["song"]>) {
	return {
		id: s.id,
		slug: s.slug,
		title: s.title,
		isPrivate: s.isPrivate,
		projectId: s.projectId,
		project: {
			slug: s.project.slug,
			name: s.project.name,
			isPrivate: s.project.isPrivate,
			isRestricted: s.project.isRestricted,
		},
		hasChart: s.chartMarkdown.trim() !== "",
		hasLyrics: s.lyricsMarkdown.trim() !== "",
	};
}

/** The set list when it is the account's, else null. */
async function ownSetList(accountId: string, id: string) {
	return (
		(await db.query.setList.findFirst({
			where: and(eq(setList.accountId, accountId), eq(setList.id, id)),
			columns: { id: true },
		})) ?? null
	);
}

/** A row of the set list changed: the list moves to the top of "last updated". */
async function touchSetList(accountId: string, id: string) {
	await db
		.update(setList)
		.set({ updatedAt: new Date() })
		.where(and(eq(setList.accountId, accountId), eq(setList.id, id)));
}

/** A row with its set list's account, or null when it is not this account's. */
async function ownSetListItem(accountId: string, itemId: string) {
	const r = await db.query.setListItem.findFirst({
		where: eq(setListItem.id, itemId),
		with: { setList: { columns: { id: true, accountId: true } }, ...setListItemWith },
	});
	return r && r.setList.accountId === accountId ? r : null;
}

/** The account's set lists, last updated first, with how many rows each holds and who made it. */
export async function listSetLists(accountId: string) {
	const rows = await db.query.setList.findMany({
		where: eq(setList.accountId, accountId),
		orderBy: [desc(setList.updatedAt), desc(setList.createdAt)],
		columns: { id: true, title: true, notes: true, createdAt: true, updatedAt: true },
		with: { creator: { columns: { name: true } }, items: { columns: { id: true } } },
	});
	return rows.map((r) => ({
		id: r.id,
		title: r.title,
		notes: r.notes,
		createdAt: r.createdAt,
		updatedAt: r.updatedAt,
		itemCount: r.items.length,
		creator: r.creator ? { name: r.creator.name } : null,
	}));
}

/**
 * A set list for its editor and its show view: the list and its rows in
 * order, each with its song's facts (the page leaves out the songs the
 * person may not open, `canViewSong`). Null when it is not the account's.
 */
export async function setListPage(
	accountId: string,
	id: string,
): Promise<{
	setList: {
		id: string;
		accountId: string;
		title: string;
		notes: string;
		createdAt: Date;
		updatedAt: Date;
		createdBy: string | null;
	};
	items: SetListItemRow[];
} | null> {
	const l = await db.query.setList.findFirst({
		where: and(eq(setList.accountId, accountId), eq(setList.id, id)),
		columns: {
			id: true,
			accountId: true,
			title: true,
			notes: true,
			createdAt: true,
			updatedAt: true,
			createdBy: true,
		},
	});
	if (!l) return null;
	const rows = await db.query.setListItem.findMany({
		where: eq(setListItem.setListId, id),
		orderBy: [asc(setListItem.sortOrder), asc(setListItem.createdAt)],
		with: setListItemWith,
	});
	return { setList: l, items: rows.map((r) => setListItemRow(accountId, r)) };
}

/** A new set list; null when the account already holds `MAX_SET_LISTS_PER_ACCOUNT`. */
export async function createSetList(
	accountId: string,
	createdBy: string,
	input: { title: string; notes: string },
) {
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(setList)
		.where(eq(setList.accountId, accountId));
	if (n >= MAX_SET_LISTS_PER_ACCOUNT) return null;
	const [row] = await db
		.insert(setList)
		.values({ accountId, title: input.title, notes: input.notes, createdBy })
		.returning();
	return row!;
}

export async function updateSetList(
	accountId: string,
	id: string,
	input: { title: string; notes: string },
) {
	const [row] = await db
		.update(setList)
		.set({ title: input.title, notes: input.notes })
		.where(and(eq(setList.accountId, accountId), eq(setList.id, id)))
		.returning();
	return row ?? null;
}

/** The set list, its rows and the links that opened it (cascade.ts). */
export async function deleteSetList(accountId: string, id: string) {
	if (!(await ownSetList(accountId, id))) return false;
	await deleteSetListRows([id]);
	return true;
}

/**
 * A row at the end of the set list: a song of the account (`title` its
 * custom title, '' to follow the song's; the song's title is stored when the
 * song is deleted, cascade.ts) or free text. Null when the set list is not the account's or the song is not one
 * of its active songs; "full" at `MAX_SET_LIST_ITEMS`.
 */
export async function addSetListItem(
	accountId: string,
	setListId: string,
	input: { songId: string | null; title: string; note: string },
): Promise<SetListItemRow | "full" | null> {
	if (!(await ownSetList(accountId, setListId))) return null;
	if (input.songId) {
		const s = await db.query.song.findFirst({
			where: and(
				eq(song.accountId, accountId),
				eq(song.id, input.songId),
				eq(song.status, "active"),
			),
			columns: { title: true },
			with: { project: { columns: { status: true } } },
		});
		if (!s || s.project.status !== "active") return null;
	}
	const tail = await setListTail(setListId);
	if (tail.count >= MAX_SET_LIST_ITEMS) return "full";
	const [row] = await db
		.insert(setListItem)
		.values({
			setListId,
			songId: input.songId,
			title: input.title,
			note: input.note,
			sortOrder: tail.next,
		})
		.returning({ id: setListItem.id });
	await touchSetList(accountId, setListId);
	const added = await ownSetListItem(accountId, row!.id);
	return added ? setListItemRow(accountId, added) : null;
}

/** How many rows the set list holds, and the sort order a row added at the end takes. */
async function setListTail(setListId: string) {
	const [stats] = await db
		.select({ n: sql<number>`count(*)`, last: sql<number | null>`max(${setListItem.sortOrder})` })
		.from(setListItem)
		.where(eq(setListItem.setListId, setListId));
	return { count: Number(stats?.n ?? 0), next: (stats?.last ?? -1) + 1 };
}

/**
 * Rows at the end of the set list in one go, in the order given (the
 * editor's "Paste a list"). A row's `songId` is checked against the
 * account's active songs in active projects in one query: a song row stores
 * its `title` as the custom title ('' to follow the song), and a song that
 * is not one of those stays a free-text row titled by its `line` (the pasted
 * text), else its `title`. Null when the set list is not
 * the account's; "full" when the rows would take it past `MAX_SET_LIST_ITEMS`.
 */
export async function addSetListItems(
	accountId: string,
	setListId: string,
	items: { songId: string | null; title: string; note: string; line?: string }[],
): Promise<SetListItemRow[] | "full" | null> {
	if (!(await ownSetList(accountId, setListId))) return null;
	if (items.length === 0) return [];
	const tail = await setListTail(setListId);
	if (tail.count + items.length > MAX_SET_LIST_ITEMS) return "full";
	const songIds = [...new Set(items.flatMap((i) => (i.songId ? [i.songId] : [])))];
	const found =
		songIds.length === 0
			? []
			: await db
					.select({ id: song.id })
					.from(song)
					.innerJoin(project, eq(project.id, song.projectId))
					.where(
						and(
							eq(song.accountId, accountId),
							inArray(song.id, songIds),
							eq(song.status, "active"),
							eq(project.status, "active"),
						),
					);
	const active = new Set(found.map((s) => s.id));
	const inserted = await db
		.insert(setListItem)
		.values(
			items.map((i, n) => {
				const isSong = i.songId !== null && active.has(i.songId);
				return {
					setListId,
					songId: isSong ? i.songId : null,
					title: isSong ? i.title : i.line || i.title,
					note: i.note,
					sortOrder: tail.next + n,
				};
			}),
		)
		.returning({ id: setListItem.id });
	await touchSetList(accountId, setListId);
	const rows = await db.query.setListItem.findMany({
		where: inArray(
			setListItem.id,
			inserted.map((r) => r.id),
		),
		orderBy: [asc(setListItem.sortOrder)],
		with: setListItemWith,
	});
	return rows.map((r) => setListItemRow(accountId, r));
}

/** A row's note and title: a song row's custom title ('' follows the song's again), a free-text row's text (kept when sent empty). */
export async function updateSetListItem(
	accountId: string,
	itemId: string,
	input: { title: string; note: string },
): Promise<SetListItemRow | null> {
	const r = await ownSetListItem(accountId, itemId);
	if (!r) return null;
	const patch = !r.songId && input.title === "" ? { note: input.note } : input;
	await db.update(setListItem).set(patch).where(eq(setListItem.id, itemId));
	await touchSetList(accountId, r.setList.id);
	return setListItemRow(accountId, { ...r, ...patch });
}

export async function deleteSetListItem(accountId: string, itemId: string) {
	const r = await ownSetListItem(accountId, itemId);
	if (!r) return false;
	await db.delete(setListItem).where(eq(setListItem.id, itemId));
	await touchSetList(accountId, r.setList.id);
	return true;
}

/** The set list's rows in the given order; false unless `ids` names every row of it exactly once. */
export async function reorderSetListItems(accountId: string, setListId: string, ids: string[]) {
	if (!(await ownSetList(accountId, setListId))) return false;
	const rows = await db.query.setListItem.findMany({
		where: eq(setListItem.setListId, setListId),
		columns: { id: true, sortOrder: true },
		orderBy: [asc(setListItem.sortOrder), asc(setListItem.createdAt)],
	});
	const moved = sortOrderMoves(rows, ids);
	if (!moved) return false;
	await Promise.all(
		moved.map((m) =>
			db
				.update(setListItem)
				.set({ sortOrder: m.sortOrder })
				.where(and(eq(setListItem.setListId, setListId), eq(setListItem.id, m.id))),
		),
	);
	await touchSetList(accountId, setListId);
	return true;
}

/** The account's active songs in active projects for the set list editor's picker, by title (at most 1000), with what `canViewSong` reads. */
export async function accountSongChoices(accountId: string) {
	const rows = await db
		.select({
			id: song.id,
			title: song.title,
			isPrivate: song.isPrivate,
			projectId: song.projectId,
			projectName: project.name,
			projectSlug: project.slug,
			projectIsPrivate: project.isPrivate,
			projectIsRestricted: project.isRestricted,
		})
		.from(song)
		.innerJoin(project, eq(project.id, song.projectId))
		.where(
			and(eq(song.accountId, accountId), eq(song.status, "active"), eq(project.status, "active")),
		)
		.orderBy(asc(song.title))
		.limit(1000);
	return rows.map((r) => ({
		id: r.id,
		title: r.title,
		isPrivate: r.isPrivate,
		projectId: r.projectId,
		project: {
			name: r.projectName,
			slug: r.projectSlug,
			isPrivate: r.projectIsPrivate,
			isRestricted: r.projectIsRestricted,
		},
	}));
}

/**
 * A copy of the set list to change (docs/band-plan.md, "Duplicate as a new
 * set list"): its title with " (copy)", its notes and every row in order,
 * made by `createdBy`. Null when the set list is not the account's or the
 * account already holds `MAX_SET_LISTS_PER_ACCOUNT`.
 */
export async function duplicateSetList(accountId: string, id: string, createdBy: string) {
	const l = await db.query.setList.findFirst({
		where: and(eq(setList.accountId, accountId), eq(setList.id, id)),
		columns: { title: true, notes: true },
	});
	if (!l) return null;
	const copy = await createSetList(accountId, createdBy, {
		title: `${l.title} (copy)`.slice(0, 120),
		notes: l.notes,
	});
	if (!copy) return null;
	const rows = await db.query.setListItem.findMany({
		where: eq(setListItem.setListId, id),
		columns: { songId: true, title: true, note: true },
		orderBy: [asc(setListItem.sortOrder), asc(setListItem.createdAt)],
	});
	if (rows.length > 0)
		await db.insert(setListItem).values(
			rows.map((r, i) => ({
				setListId: copy.id,
				songId: r.songId,
				title: r.title,
				note: r.note,
				sortOrder: i,
			})),
		);
	return copy;
}

/**
 * The chart (with how it sizes its columns) and lyrics of the account's songs
 * among `songIds`, for a set list's show view (which decides who may read them).
 */
export async function setListSongDocs(accountId: string, songIds: string[]) {
	if (songIds.length === 0) return [];
	return db.query.song.findMany({
		where: and(eq(song.accountId, accountId), inArray(song.id, songIds)),
		columns: { id: true, chartMarkdown: true, chartColumns: true, lyricsMarkdown: true },
	});
}

// ---- events: shows and practices (docs/band-plan.md, "Event") ---------------

/** A row of the calendar page: one show or practice with how many sets and sessions it has. */
export type EventListRow = {
	id: string;
	kind: EventKind;
	title: string;
	status: EventStatus;
	startsOn: string;
	startsAt: string;
	/** Where it is (docs/band-plan.md, "Event"), null for none. */
	venue: VenueChoice | null;
	/** A practice's location, null for none (a show never has one). */
	location: PracticeLocationChoice | null;
	/** The legacy free-text venue and city (`event.venue`, `event.city`), from before venues were their own rows. */
	venueText: string;
	cityText: string;
	setCount: number;
	sessionCount: number;
	/** The ready poster's thumbnail (its first page or a smaller copy), null without one or without a poster. */
	posterThumbnailUrl: string | null;
	/** The ready poster itself, null without one. */
	posterUrl: string | null;
	/** The books (docs/band-plan.md, phase 4): tickets sold and the head count, null when not known. */
	ticketsSold: number | null;
	attendance: number | null;
	/** What the band took home, in cents (may be negative); null when not known. */
	takeCents: number | null;
	createdAt: Date;
	updatedAt: Date;
};

/** A show's or practice's poster or photo as its page and the API routes return it (docs/band-plan.md, "Posters, pictures and video"). */
export interface EventFileRow {
	id: string;
	kind: EventFileKind;
	status: StemStatus;
	url: string;
	filename: string;
	contentType: string;
	sizeBytes: number;
	width: number | null;
	height: number | null;
	caption: string;
	sortOrder: number;
	thumbnailUrl: string | null;
	shareCode: string;
	createdAt: Date;
}

/** The columns an `EventFileRow` reads. */
const eventFileColumns = {
	id: true,
	kind: true,
	status: true,
	url: true,
	filename: true,
	contentType: true,
	sizeBytes: true,
	width: true,
	height: true,
	caption: true,
	sortOrder: true,
	thumbnailUrl: true,
	shareCode: true,
	createdAt: true,
} as const;

/** One set of an event: the set list attached, its title and how many rows it holds. */
export type EventSetRow = {
	id: string;
	setListId: string;
	label: string;
	sortOrder: number;
	title: string;
	itemCount: number;
};

/** The account's shows or practices, by day then creation (the page splits upcoming from past itself); `filter.venueId` keeps those at one venue, `filter.locationId` those at one practice location, `filter.contactId` those whose promoter is one contact. */
export async function listEvents(
	accountId: string,
	kind: EventKind,
	filter: { venueId?: string; locationId?: string; contactId?: string } = {},
): Promise<EventListRow[]> {
	return eventListRows(
		and(
			eq(event.accountId, accountId),
			eq(event.kind, kind),
			filter.venueId ? eq(event.venueId, filter.venueId) : undefined,
			filter.locationId ? eq(event.locationId, filter.locationId) : undefined,
			filter.contactId ? eq(event.promoterContactId, filter.contactId) : undefined,
		),
		[asc(event.startsOn), asc(event.createdAt)],
	);
}

/** The calendar rows `where` finds, in `orderBy`, each with its venue, counts and ready poster. */
async function eventListRows(where: SQL | undefined, orderBy: SQL[]): Promise<EventListRow[]> {
	const rows = await db.query.event.findMany({
		where,
		orderBy,
		columns: {
			id: true,
			kind: true,
			title: true,
			status: true,
			startsOn: true,
			startsAt: true,
			venue: true,
			city: true,
			ticketsSold: true,
			attendance: true,
			takeCents: true,
			createdAt: true,
			updatedAt: true,
		},
		with: {
			place: { columns: { id: true, name: true, city: true } },
			location: { columns: { id: true, name: true } },
			sets: { columns: { id: true } },
			sessions: { columns: { id: true } },
			// The ready poster, newest first: one query with the rest, not one per event.
			files: {
				where: and(eq(eventFile.kind, "poster"), eq(eventFile.status, "ready")),
				orderBy: [desc(eventFile.createdAt)],
				limit: 1,
				columns: { url: true, thumbnailUrl: true },
			},
		},
	});
	return rows.map(({ sets, sessions, files, place, location, venue: venueText, city, ...r }) => ({
		...r,
		venue: place ?? null,
		location: location ?? null,
		venueText,
		cityText: city,
		setCount: sets.length,
		sessionCount: sessions.length,
		posterThumbnailUrl: files[0]?.thumbnailUrl ?? null,
		posterUrl: files[0]?.url ?? null,
	}));
}

/** The event when it is the account's, else null. */
async function ownEvent(accountId: string, id: string) {
	return (
		(await db.query.event.findFirst({
			where: and(eq(event.accountId, accountId), eq(event.id, id)),
			columns: { id: true },
		})) ?? null
	);
}

/** A set changed: the event moves up in "last updated". */
async function touchEvent(accountId: string, id: string) {
	await db
		.update(event)
		.set({ updatedAt: new Date() })
		.where(and(eq(event.accountId, accountId), eq(event.id, id)));
}

const eventSetWith = {
	setList: {
		columns: { accountId: true, title: true },
		with: { items: { columns: { id: true } } },
	},
} as const;

function eventSetRow(r: {
	id: string;
	setListId: string;
	label: string;
	sortOrder: number;
	setList: { title: string; items: { id: string }[] } | null;
}): EventSetRow {
	return {
		id: r.id,
		setListId: r.setListId,
		label: r.label,
		sortOrder: r.sortOrder,
		title: r.setList?.title ?? "",
		itemCount: r.setList?.items.length ?? 0,
	};
}

/** A set with its event's account, or null when it is not this account's. */
async function ownEventSet(accountId: string, id: string) {
	const r = await db.query.eventSet.findFirst({
		where: eq(eventSet.id, id),
		with: { event: { columns: { id: true, accountId: true } }, ...eventSetWith },
	});
	return r && r.event.accountId === accountId ? r : null;
}

/**
 * A show or practice for its page: every column, its sets in order (each
 * with its set list's title and row count), the sessions that taped it,
 * and the choices for attaching more (the account's set lists by title, its
 * sessions newest first, at most 200, with the event each already points
 * at), its ready poster (the newest) and its ready photos in gallery
 * order, its venue (with this account's notes and contact) and the
 * account's venues to pick from, its practice location and the
 * account's locations to pick from, and the books: its payouts in order,
 * the account's members to pay, its currency and its contacts to pick the
 * promoter from (docs/band-plan.md, "The band directory"). Null when it is
 * not the account's.
 */
export async function eventPage(accountId: string, id: string) {
	const e = await db.query.event.findFirst({
		where: and(eq(event.accountId, accountId), eq(event.id, id)),
	});
	if (!e) return null;
	const [
		sets,
		sessions,
		lists,
		choices,
		files,
		place,
		places,
		location,
		locations,
		payouts,
		members,
		currency,
		contacts,
	] = await Promise.all([
		db.query.eventSet.findMany({
			where: eq(eventSet.eventId, id),
			orderBy: [asc(eventSet.sortOrder), asc(eventSet.createdAt)],
			with: eventSetWith,
		}),
		db.query.recordingSession.findMany({
			where: and(eq(recordingSession.accountId, accountId), eq(recordingSession.eventId, id)),
			orderBy: [asc(recordingSession.startsOn), asc(recordingSession.createdAt)],
			columns: { id: true, name: true, kind: true, place: true, startsOn: true },
			with: {
				recordings: { columns: { id: true }, where: eq(sessionRecording.status, "ready") },
			},
		}),
		db.query.setList.findMany({
			where: eq(setList.accountId, accountId),
			orderBy: [asc(setList.title), asc(setList.createdAt)],
			columns: { id: true, title: true },
			with: { items: { columns: { id: true } } },
		}),
		db.query.recordingSession.findMany({
			where: eq(recordingSession.accountId, accountId),
			orderBy: [desc(recordingSession.startsOn), desc(recordingSession.createdAt)],
			columns: { id: true, name: true, kind: true, place: true, startsOn: true, eventId: true },
			limit: 200,
		}),
		db.query.eventFile.findMany({
			where: and(
				eq(eventFile.accountId, accountId),
				eq(eventFile.eventId, id),
				eq(eventFile.status, "ready"),
			),
			orderBy: [asc(eventFile.sortOrder), asc(eventFile.createdAt)],
			columns: eventFileColumns,
		}),
		e.venueId ? venueRowFor(accountId, e.venueId) : Promise.resolve(null),
		venueChoices(accountId),
		e.locationId ? findPracticeLocation(accountId, e.locationId) : Promise.resolve(null),
		practiceLocationChoices(accountId),
		eventPayoutsOf(accountId, id),
		accountMembersForPayouts(accountId),
		accountCurrency(accountId),
		contactChoices(accountId),
	]);
	const posters = files.filter((f) => f.kind === "poster");
	return {
		event: e,
		sets: sets.filter((s) => s.setList?.accountId === accountId).map(eventSetRow),
		sessions: sessions.map(({ recordings, ...s }) => ({
			...s,
			recordingCount: recordings.length,
		})),
		setListChoices: lists.map((l) => ({ id: l.id, title: l.title, itemCount: l.items.length })),
		sessionChoices: choices,
		/** The newest ready poster; an older one is replaced at ready, so there is one at most but for a race. */
		poster: posters.reduce<EventFileRow | null>(
			(newest, f) => (!newest || f.createdAt > newest.createdAt ? f : newest),
			null,
		),
		photos: files.filter((f) => f.kind === "photo") as EventFileRow[],
		venue: place,
		venueChoices: places,
		location,
		locationChoices: locations,
		payouts,
		members,
		currency,
		contacts,
	};
}

/**
 * A new show or practice; null when the account already holds
 * `MAX_EVENTS_PER_ACCOUNT`. `venueId` ("" or null for none) is kept only
 * when the venue exists, and puts it on the account's list; `locationId`
 * likewise only when it is the account's practice location. A practice
 * never gets a venue and a show never a location. `venue` is the legacy
 * free text.
 */
export async function createEvent(
	accountId: string,
	createdBy: string,
	input: {
		kind: EventKind;
		title: string;
		startsOn: string;
		venue?: string;
		venueId?: string | null;
		locationId?: string | null;
	},
) {
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(event)
		.where(eq(event.accountId, accountId));
	if (n >= MAX_EVENTS_PER_ACCOUNT) return null;
	const venueId =
		input.kind === "practice" ? null : ((await eventVenueId(accountId, input.venueId)) ?? null);
	const locationId =
		input.kind === "show" ? null : ((await eventLocationId(accountId, input.locationId)) ?? null);
	const [row] = await db
		.insert(event)
		.values({
			accountId,
			kind: input.kind,
			title: input.title,
			startsOn: input.startsOn,
			venue: input.venue ?? "",
			venueId,
			locationId,
			createdBy,
		})
		.returning();
	return row!;
}

/**
 * What an event update writes: `venueId`, `locationId` and
 * `promoterContactId` "" or null for none, left out (or unknown) to keep
 * the one it has.
 */
export type EventUpdateFields = Omit<
	EventFields,
	"venueId" | "locationId" | "promoterContactId"
> & {
	venueId?: string | null;
	locationId?: string | null;
	promoterContactId?: string | null;
};

/**
 * The event's own words (when, where, the notes, the books); null when it
 * is not the account's. A practice's venue and a show's location are
 * cleared, whatever was sent. A field left undefined is not written; `take`
 * writes `takeCents`; a promoter contact that is not the account's is
 * ignored (the one there stays).
 */
export async function updateEvent(
	accountId: string,
	id: string,
	{
		venueId: wantedVenue,
		locationId: wantedLocation,
		promoterContactId: wantedContact,
		take,
		...fields
	}: EventUpdateFields,
) {
	if (!(await ownEvent(accountId, id))) return null;
	const venueId = fields.kind === "practice" ? null : await eventVenueId(accountId, wantedVenue);
	const locationId =
		fields.kind === "show" ? null : await eventLocationId(accountId, wantedLocation);
	const promoterContactId = await eventContactId(accountId, wantedContact);
	const [row] = await db
		.update(event)
		.set({
			...fields,
			...(venueId === undefined ? {} : { venueId }),
			...(locationId === undefined ? {} : { locationId }),
			...(promoterContactId === undefined ? {} : { promoterContactId }),
			...(take === undefined ? {} : { takeCents: take }),
			updatedAt: new Date(),
		})
		.where(and(eq(event.accountId, accountId), eq(event.id, id)))
		.returning();
	return row ?? null;
}

/**
 * The venue an event write stores: null for "" or null, undefined (keep
 * what is there) when left out or when no such venue exists; a venue that
 * exists goes on the account's list (unless the list is full).
 */
async function eventVenueId(
	accountId: string,
	venueId: string | null | undefined,
): Promise<string | null | undefined> {
	if (venueId === undefined) return undefined;
	if (!venueId) return null;
	if (!(await venueExists(venueId))) return undefined;
	await ensureVenueLink(accountId, venueId);
	return venueId;
}

/**
 * The practice location an event write stores: null for "" or null,
 * undefined (keep what is there) when left out or when it is not one of the
 * account's locations.
 */
async function eventLocationId(
	accountId: string,
	locationId: string | null | undefined,
): Promise<string | null | undefined> {
	if (locationId === undefined) return undefined;
	if (!locationId) return null;
	return (await ownPracticeLocation(accountId, locationId)) ? locationId : undefined;
}

// ---- the books: an event's payouts (docs/band-plan.md, phase 4) ------------

/** One payout of a show: `name` is the member's when `userId` is set, else the row's own. */
export type EventPayoutRow = {
	id: string;
	userId: string | null;
	name: string;
	amountCents: number;
	note: string;
	sortOrder: number;
};

const eventPayoutQuery = {
	columns: { id: true, userId: true, name: true, amountCents: true, note: true, sortOrder: true },
	with: { user: { columns: { name: true } } },
} as const;

function eventPayoutRow({
	user: member,
	...r
}: EventPayoutRow & { user: { name: string } | null }): EventPayoutRow {
	return { ...r, name: r.userId && member ? member.name : r.name };
}

/** The event's payouts by `sortOrder`, then creation. */
async function eventPayoutsOf(accountId: string, eventId: string): Promise<EventPayoutRow[]> {
	const rows = await db.query.eventPayout.findMany({
		where: and(eq(eventPayout.accountId, accountId), eq(eventPayout.eventId, eventId)),
		orderBy: [asc(eventPayout.sortOrder), asc(eventPayout.createdAt)],
		...eventPayoutQuery,
	});
	return rows.map(eventPayoutRow);
}

/** One payout as an `EventPayoutRow`, or null when it is not the account's. */
async function eventPayoutRowOf(accountId: string, id: string): Promise<EventPayoutRow | null> {
	const row = await db.query.eventPayout.findFirst({
		where: and(eq(eventPayout.accountId, accountId), eq(eventPayout.id, id)),
		...eventPayoutQuery,
	});
	return row ? eventPayoutRow(row) : null;
}

/** The account's members to pay, by name. */
async function accountMembersForPayouts(
	accountId: string,
): Promise<{ userId: string; name: string }[]> {
	const rows = await db.query.accountMember.findMany({
		where: eq(accountMember.accountId, accountId),
		columns: { userId: true },
		with: { user: { columns: { name: true } } },
	});
	return rows
		.map((r) => ({ userId: r.userId, name: r.user.name }))
		.sort((a, b) => a.name.localeCompare(b.name));
}

/** The currency of the account's books (ISO 4217); "USD" when the account is missing. */
export async function accountCurrency(accountId: string): Promise<string> {
	const row = await db.query.account.findFirst({
		where: eq(account.id, accountId),
		columns: { currency: true },
	});
	return row?.currency ?? "USD";
}

/**
 * The payee a payout write stores: `userId` null and the typed name when
 * it is not a member; the member's id, and the typed name or else the
 * member's own (kept for the books should the user be deleted), when it
 * is. "not-member" when `userId` is not a member of the account.
 */
async function payoutPayee(
	accountId: string,
	{ userId, name }: Pick<EventPayoutFields, "userId" | "name">,
): Promise<{ userId: string | null; name: string } | "not-member"> {
	if (!userId) return { userId: null, name };
	const member = await db.query.accountMember.findFirst({
		where: and(eq(accountMember.accountId, accountId), eq(accountMember.userId, userId)),
		columns: { id: true },
		with: { user: { columns: { name: true } } },
	});
	if (!member) return "not-member";
	return { userId, name: name || member.user.name };
}

/**
 * A new payout of the event, after its others; null when the event is not
 * the account's, "full" at `MAX_EVENT_PAYOUTS`, "not-member" when `userId`
 * is not a member of the account.
 */
export async function addEventPayout(
	accountId: string,
	eventId: string,
	fields: EventPayoutFields,
): Promise<EventPayoutRow | "full" | "not-member" | null> {
	if (!(await ownEvent(accountId, eventId))) return null;
	const [stats] = await db
		.select({ n: count(), top: sql<number | null>`max(${eventPayout.sortOrder})` })
		.from(eventPayout)
		.where(and(eq(eventPayout.accountId, accountId), eq(eventPayout.eventId, eventId)));
	if (Number(stats?.n ?? 0) >= MAX_EVENT_PAYOUTS) return "full";
	const payee = await payoutPayee(accountId, fields);
	if (payee === "not-member") return payee;
	const [row] = await db
		.insert(eventPayout)
		.values({
			accountId,
			eventId,
			...payee,
			amountCents: fields.amount,
			note: fields.note,
			sortOrder: stats?.top == null ? 0 : Number(stats.top) + 1,
		})
		.returning({ id: eventPayout.id });
	await touchEvent(accountId, eventId);
	return eventPayoutRowOf(accountId, row!.id);
}

/** A payout's new words; null when it is not the account's, "not-member" when `userId` is not a member of the account. */
export async function updateEventPayout(
	accountId: string,
	id: string,
	fields: EventPayoutFields,
): Promise<EventPayoutRow | "not-member" | null> {
	const own = await db.query.eventPayout.findFirst({
		where: and(eq(eventPayout.accountId, accountId), eq(eventPayout.id, id)),
		columns: { eventId: true },
	});
	if (!own) return null;
	const payee = await payoutPayee(accountId, fields);
	if (payee === "not-member") return payee;
	await db
		.update(eventPayout)
		.set({ ...payee, amountCents: fields.amount, note: fields.note, updatedAt: new Date() })
		.where(and(eq(eventPayout.accountId, accountId), eq(eventPayout.id, id)));
	await touchEvent(accountId, own.eventId);
	return eventPayoutRowOf(accountId, id);
}

/** The payout off the event; false when it is not the account's. */
export async function removeEventPayout(accountId: string, id: string): Promise<boolean> {
	const [row] = await db
		.delete(eventPayout)
		.where(and(eq(eventPayout.accountId, accountId), eq(eventPayout.id, id)))
		.returning({ eventId: eventPayout.eventId });
	if (!row) return false;
	await touchEvent(accountId, row.eventId);
	return true;
}

/** The event, its sets, its poster and photos (rows and blobs), and its sessions untied (cascade.ts); false when it is not the account's. */
export async function deleteEvent(accountId: string, id: string) {
	if (!(await ownEvent(accountId, id))) return false;
	const files = await db
		.select({ url: eventFile.url, thumbnailUrl: eventFile.thumbnailUrl })
		.from(eventFile)
		.where(and(eq(eventFile.accountId, accountId), eq(eventFile.eventId, id)));
	await deleteBlobs(files.flatMap((f) => [f.url, f.thumbnailUrl ?? ""]));
	await deleteEventRows([id]);
	return true;
}

// ---- venues: the shared directory and each account's list (docs/band-plan.md, "Event") ----

/** A venue as an account sees it: the shared facts, with this account's notes, contact and how many of its shows and practices are there. */
export interface VenueRow {
	id: string;
	name: string;
	address: string;
	city: string;
	mapUrl: string;
	websiteUrl: string;
	/** This account's. */
	notes: string;
	/** This account's contact at the venue. */
	contact: string;
	/** This account's events at the venue. */
	eventCount: number;
	createdAt: Date;
	updatedAt: Date;
}

/** A venue in a picker or on a calendar tile. */
export interface VenueChoice {
	id: string;
	name: string;
	city: string;
}

/** The shared columns a `VenueRow` reads. */
const venueColumns = {
	id: true,
	name: true,
	address: true,
	city: true,
	mapUrl: true,
	websiteUrl: true,
	createdAt: true,
	updatedAt: true,
} as const;

/** Name order for venues: case-insensitive, then by city. */
function byVenueName(a: VenueChoice, b: VenueChoice) {
	return (
		a.name.localeCompare(b.name, "en", { sensitivity: "base" }) ||
		a.city.localeCompare(b.city, "en", { sensitivity: "base" })
	);
}

/** The `with` that counts one account's events at a venue. */
const venueEventsOf = (accountId: string) =>
	({ events: { where: eq(event.accountId, accountId), columns: { id: true } } }) as const;

/** The account's venues (the ones on its list), by name, each with the account's notes, contact and events there. */
export async function listVenues(accountId: string): Promise<VenueRow[]> {
	const links = await db.query.accountVenue.findMany({
		where: eq(accountVenue.accountId, accountId),
		columns: { notes: true, contact: true },
		with: { venue: { columns: venueColumns, with: venueEventsOf(accountId) } },
	});
	return links
		.filter((l) => l.venue)
		.map(({ venue: { events, ...v }, notes, contact }) => ({
			...v,
			notes,
			contact,
			eventCount: events.length,
		}))
		.sort(byVenueName);
}

/** The account's venues for a picker, by name. */
export async function venueChoices(accountId: string): Promise<VenueChoice[]> {
	const links = await db.query.accountVenue.findMany({
		where: eq(accountVenue.accountId, accountId),
		columns: { id: true },
		with: { venue: { columns: { id: true, name: true, city: true } } },
	});
	return links.flatMap((l) => (l.venue ? [l.venue] : [])).sort(byVenueName);
}

/** The shared directory searched by name or city (case-insensitive, anywhere in either), by name; "" finds nothing. */
export async function searchVenues(q: string, limit = VENUE_SEARCH_LIMIT): Promise<VenueChoice[]> {
	// `%` and `_` are LIKE's wildcards; a search means the words, so they go.
	const words = q.trim().replace(/[%_\\]/g, "");
	if (!words) return [];
	const pattern = `%${words}%`;
	return db.query.venue.findMany({
		where: or(like(venue.name, pattern), like(venue.city, pattern)),
		orderBy: [asc(venue.name), asc(venue.city)],
		columns: { id: true, name: true, city: true },
		limit,
	});
}

/** One venue as `accountId` sees it, whether or not it is on the account's list (notes and contact "" then); null when no such venue. */
async function venueRowFor(accountId: string, venueId: string): Promise<VenueRow | null> {
	const [v, link] = await Promise.all([
		db.query.venue.findFirst({
			where: eq(venue.id, venueId),
			columns: venueColumns,
			with: venueEventsOf(accountId),
		}),
		venueLink(accountId, venueId),
	]);
	if (!v) return null;
	const { events, ...facts } = v;
	return {
		...facts,
		notes: link?.notes ?? "",
		contact: link?.contact ?? "",
		eventCount: events.length,
	};
}

/** The account's row for the venue (its list entry), or null. */
async function venueLink(accountId: string, venueId: string) {
	return (
		(await db.query.accountVenue.findFirst({
			where: and(eq(accountVenue.accountId, accountId), eq(accountVenue.venueId, venueId)),
			columns: { id: true, notes: true, contact: true },
		})) ?? null
	);
}

async function venueExists(venueId: string) {
	return !!(await db.query.venue.findFirst({
		where: eq(venue.id, venueId),
		columns: { id: true },
	}));
}

/** The venue put on the account's list; "full" at `MAX_ACCOUNT_VENUES`, true when it is there (already or now). */
async function ensureVenueLink(accountId: string, venueId: string): Promise<true | "full"> {
	if (await venueLink(accountId, venueId)) return true;
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(accountVenue)
		.where(eq(accountVenue.accountId, accountId));
	if (n >= MAX_ACCOUNT_VENUES) return "full";
	await db
		.insert(accountVenue)
		.values({ accountId, venueId })
		.onConflictDoNothing({ target: [accountVenue.accountId, accountVenue.venueId] });
	return true;
}

/** A venue of the same name in the same city (case-insensitive), anywhere in the directory, other than `exceptId`. */
async function sameVenue(name: string, city: string, exceptId?: string) {
	return (
		(await db.query.venue.findFirst({
			where: and(
				sql`lower(${venue.name}) = lower(${name.trim()})`,
				sql`lower(${venue.city}) = lower(${city.trim()})`,
				exceptId ? ne(venue.id, exceptId) : undefined,
			),
			columns: { id: true },
		})) ?? null
	);
}

/**
 * A venue for the account's list, page and shows. Null unless the venue is
 * on the account's list; its events are the account's there, every kind,
 * newest day first.
 */
export async function venuePage(
	accountId: string,
	venueId: string,
): Promise<{ venue: VenueRow; events: EventListRow[] } | null> {
	if (!(await venueLink(accountId, venueId))) return null;
	const [row, events] = await Promise.all([
		venueRowFor(accountId, venueId),
		eventListRows(and(eq(event.accountId, accountId), eq(event.venueId, venueId)), [
			desc(event.startsOn),
			desc(event.createdAt),
		]),
	]);
	return row ? { venue: row, events } : null;
}

/**
 * A venue put on the account's list: a new one in the shared directory
 * (`created` true), or the one already there with that name and city
 * (`created` false, its facts unchanged). "full" when the account's list
 * holds `MAX_ACCOUNT_VENUES`.
 */
export async function createVenue(
	accountId: string,
	userId: string,
	input: VenueFields,
): Promise<{ venue: VenueRow; created: boolean } | "full"> {
	const match = await sameVenue(input.name, input.city);
	if (match) {
		if ((await ensureVenueLink(accountId, match.id)) === "full") return "full";
		return { venue: (await venueRowFor(accountId, match.id))!, created: false };
	}
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(accountVenue)
		.where(eq(accountVenue.accountId, accountId));
	if (n >= MAX_ACCOUNT_VENUES) return "full";
	const [row] = await db
		.insert(venue)
		.values({ ...input, createdBy: userId, updatedBy: userId })
		.returning({ id: venue.id });
	await db.insert(accountVenue).values({ accountId, venueId: row!.id });
	return { venue: (await venueRowFor(accountId, row!.id))!, created: true };
}

/** A venue's shared facts corrected by anyone signed in; "duplicate" when another venue has that name in that city, false when no such venue. */
export async function updateVenue(
	userId: string,
	id: string,
	input: VenueFields,
): Promise<"duplicate" | boolean> {
	if (!(await venueExists(id))) return false;
	if (await sameVenue(input.name, input.city, id)) return "duplicate";
	await db
		.update(venue)
		.set({ ...input, updatedBy: userId, updatedAt: new Date() })
		.where(eq(venue.id, id));
	return true;
}

/** An existing venue put on the account's list; null when no such venue, "full" at `MAX_ACCOUNT_VENUES`. */
export async function linkVenue(
	accountId: string,
	venueId: string,
): Promise<VenueRow | "full" | null> {
	if (!(await venueExists(venueId))) return null;
	if ((await ensureVenueLink(accountId, venueId)) === "full") return "full";
	return venueRowFor(accountId, venueId);
}

/** The venue off the account's list (the venue itself stays in the directory); "used" while the account's events are there, false when it was not on the list. */
export async function unlinkVenue(accountId: string, venueId: string): Promise<"used" | boolean> {
	const link = await venueLink(accountId, venueId);
	if (!link) return false;
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(event)
		.where(and(eq(event.accountId, accountId), eq(event.venueId, venueId)));
	if (n > 0) return "used";
	await db.delete(accountVenue).where(eq(accountVenue.id, link.id));
	return true;
}

/** The account's own notes and contact at the venue, putting it on the list when it is not; false when no such venue or the list is full. */
export async function updateVenueNotes(
	accountId: string,
	venueId: string,
	input: { notes: string; contact: string },
): Promise<boolean> {
	if (!(await venueExists(venueId))) return false;
	if ((await ensureVenueLink(accountId, venueId)) === "full") return false;
	await db
		.update(accountVenue)
		.set({ notes: input.notes, contact: input.contact, updatedAt: new Date() })
		.where(and(eq(accountVenue.accountId, accountId), eq(accountVenue.venueId, venueId)));
	return true;
}

// ---- practice locations: the account's own (docs/band-plan.md, "Event") ----

/** A practice location with how many of the account's events are there. */
export interface PracticeLocationRow {
	id: string;
	name: string;
	address: string;
	notes: string;
	eventCount: number;
	createdAt: Date;
	updatedAt: Date;
}

/** A practice location in a picker or on a calendar tile. */
export interface PracticeLocationChoice {
	id: string;
	name: string;
}

/** The columns a `PracticeLocationRow` reads, with the account's events there counted. */
const practiceLocationRead = (accountId: string) =>
	({
		columns: {
			id: true,
			name: true,
			address: true,
			notes: true,
			createdAt: true,
			updatedAt: true,
		},
		with: { events: { where: eq(event.accountId, accountId), columns: { id: true } } },
	}) as const;

function practiceLocationRow({
	events,
	...r
}: Omit<PracticeLocationRow, "eventCount"> & { events: { id: string }[] }): PracticeLocationRow {
	return { ...r, eventCount: events.length };
}

/** Name order for practice locations: case-insensitive. */
function byLocationName(a: PracticeLocationChoice, b: PracticeLocationChoice) {
	return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
}

/** The account's practice location, or null. */
async function ownPracticeLocation(accountId: string, id: string) {
	return (
		(await db.query.practiceLocation.findFirst({
			where: and(eq(practiceLocation.accountId, accountId), eq(practiceLocation.id, id)),
			columns: { id: true },
		})) ?? null
	);
}

/** Another of the account's locations with the name (case-insensitive, trimmed), other than `exceptId`. */
async function samePracticeLocation(accountId: string, name: string, exceptId?: string) {
	return (
		(await db.query.practiceLocation.findFirst({
			where: and(
				eq(practiceLocation.accountId, accountId),
				sql`lower(${practiceLocation.name}) = lower(${name.trim()})`,
				exceptId ? ne(practiceLocation.id, exceptId) : undefined,
			),
			columns: { id: true },
		})) ?? null
	);
}

/** The account's practice locations by name (case-insensitive), each with how many of its events are there. */
export async function listPracticeLocations(accountId: string): Promise<PracticeLocationRow[]> {
	const rows = await db.query.practiceLocation.findMany({
		where: eq(practiceLocation.accountId, accountId),
		...practiceLocationRead(accountId),
	});
	return rows.map(practiceLocationRow).sort(byLocationName);
}

/** The account's practice locations for a picker, by name. */
export async function practiceLocationChoices(
	accountId: string,
): Promise<PracticeLocationChoice[]> {
	const rows = await db.query.practiceLocation.findMany({
		where: eq(practiceLocation.accountId, accountId),
		columns: { id: true, name: true },
	});
	return rows.sort(byLocationName);
}

/** One of the account's practice locations, or null when it is not the account's. */
export async function findPracticeLocation(
	accountId: string,
	id: string,
): Promise<PracticeLocationRow | null> {
	const r = await db.query.practiceLocation.findFirst({
		where: and(eq(practiceLocation.accountId, accountId), eq(practiceLocation.id, id)),
		...practiceLocationRead(accountId),
	});
	return r ? practiceLocationRow(r) : null;
}

/**
 * A new practice location in the account; "full" at
 * `MAX_PRACTICE_LOCATIONS_PER_ACCOUNT`, "duplicate" when the account has
 * one of that name (case-insensitive).
 */
export async function createPracticeLocation(
	accountId: string,
	userId: string,
	fields: PracticeLocationFields,
): Promise<PracticeLocationRow | "full" | "duplicate"> {
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(practiceLocation)
		.where(eq(practiceLocation.accountId, accountId));
	if (n >= MAX_PRACTICE_LOCATIONS_PER_ACCOUNT) return "full";
	if (await samePracticeLocation(accountId, fields.name)) return "duplicate";
	const [row] = await db
		.insert(practiceLocation)
		.values({
			accountId,
			name: fields.name.trim(),
			address: fields.address,
			notes: fields.notes,
			createdBy: userId,
		})
		.returning({ id: practiceLocation.id });
	return (await findPracticeLocation(accountId, row!.id))!;
}

/** A practice location's name, address and notes; "duplicate" when another of the account's has the name, null when it is not the account's. */
export async function updatePracticeLocation(
	accountId: string,
	id: string,
	fields: PracticeLocationFields,
): Promise<PracticeLocationRow | "duplicate" | null> {
	if (!(await ownPracticeLocation(accountId, id))) return null;
	if (await samePracticeLocation(accountId, fields.name, id)) return "duplicate";
	await db
		.update(practiceLocation)
		.set({
			name: fields.name.trim(),
			address: fields.address,
			notes: fields.notes,
			updatedAt: new Date(),
		})
		.where(and(eq(practiceLocation.accountId, accountId), eq(practiceLocation.id, id)));
	return findPracticeLocation(accountId, id);
}

/** The practice location gone; "used" while the account's events are there, false when it is not the account's. */
export async function deletePracticeLocation(
	accountId: string,
	id: string,
): Promise<"used" | boolean> {
	if (!(await ownPracticeLocation(accountId, id))) return false;
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(event)
		.where(and(eq(event.accountId, accountId), eq(event.locationId, id)));
	if (n > 0) return "used";
	await db
		.delete(practiceLocation)
		.where(and(eq(practiceLocation.accountId, accountId), eq(practiceLocation.id, id)));
	return true;
}

// ---- the band directory: contacts and member profiles (docs/band-plan.md, "The band directory") ----

/** A contact with how many of the account's events name them as promoter. */
export interface ContactRow {
	id: string;
	name: string;
	role: string;
	phone: string;
	email: string;
	address: string;
	notes: string;
	eventCount: number;
}

/** A contact in a picker (a show's promoter), with enough to reach them. */
export interface ContactChoice {
	id: string;
	name: string;
	role: string;
	phone: string;
	email: string;
}

/** The columns a `ContactRow` reads, with the account's events naming the contact counted. */
const contactRead = (accountId: string) =>
	({
		columns: {
			id: true,
			name: true,
			role: true,
			phone: true,
			email: true,
			address: true,
			notes: true,
		},
		with: { events: { where: eq(event.accountId, accountId), columns: { id: true } } },
	}) as const;

function contactRow({
	events,
	...r
}: Omit<ContactRow, "eventCount"> & { events: { id: string }[] }): ContactRow {
	return { ...r, eventCount: events.length };
}

/** Name order for contacts: case-insensitive. */
function byContactName(a: { name: string }, b: { name: string }) {
	return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
}

/** The account's contact, or null. */
async function ownContact(accountId: string, id: string) {
	return (
		(await db.query.contact.findFirst({
			where: and(eq(contact.accountId, accountId), eq(contact.id, id)),
			columns: { id: true },
		})) ?? null
	);
}

/** The columns a contact write stores, trimmed by the schema already but for the name. */
function contactValues(fields: ContactFields) {
	return {
		name: fields.name.trim(),
		role: fields.role,
		phone: fields.phone,
		email: fields.email,
		address: fields.address,
		notes: fields.notes,
	};
}

/** The account's contacts by name (case-insensitive), each with how many of its events name them. */
export async function listContacts(accountId: string): Promise<ContactRow[]> {
	const rows = await db.query.contact.findMany({
		where: eq(contact.accountId, accountId),
		...contactRead(accountId),
	});
	return rows.map(contactRow).sort(byContactName);
}

/** The account's contacts for a picker, by name. */
export async function contactChoices(accountId: string): Promise<ContactChoice[]> {
	const rows = await db.query.contact.findMany({
		where: eq(contact.accountId, accountId),
		columns: { id: true, name: true, role: true, phone: true, email: true },
	});
	return rows.sort(byContactName);
}

/** One of the account's contacts, or null when it is not the account's. */
export async function findContact(accountId: string, id: string): Promise<ContactRow | null> {
	const r = await db.query.contact.findFirst({
		where: and(eq(contact.accountId, accountId), eq(contact.id, id)),
		...contactRead(accountId),
	});
	return r ? contactRow(r) : null;
}

/** A new contact in the account; "full" at `MAX_CONTACTS_PER_ACCOUNT`. Two of the same name are fine. */
export async function createContact(
	accountId: string,
	userId: string,
	fields: ContactFields,
): Promise<ContactRow | "full"> {
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)` })
		.from(contact)
		.where(eq(contact.accountId, accountId));
	if (n >= MAX_CONTACTS_PER_ACCOUNT) return "full";
	const [row] = await db
		.insert(contact)
		.values({ accountId, ...contactValues(fields), createdBy: userId })
		.returning({ id: contact.id });
	return (await findContact(accountId, row!.id))!;
}

/** A contact's fields; null when it is not the account's. */
export async function updateContact(
	accountId: string,
	id: string,
	fields: ContactFields,
): Promise<ContactRow | null> {
	if (!(await ownContact(accountId, id))) return null;
	await db
		.update(contact)
		.set({ ...contactValues(fields), updatedAt: new Date() })
		.where(and(eq(contact.accountId, accountId), eq(contact.id, id)));
	return findContact(accountId, id);
}

/**
 * The contact gone, false when it is not the account's. Never refused for
 * use: the account's events that name it as promoter lose the link
 * themselves (Turso enforces no foreign keys) and keep their one-off text.
 */
export async function deleteContact(accountId: string, id: string): Promise<boolean> {
	if (!(await ownContact(accountId, id))) return false;
	await db
		.update(event)
		.set({ promoterContactId: null })
		.where(and(eq(event.accountId, accountId), eq(event.promoterContactId, id)));
	await db.delete(contact).where(and(eq(contact.accountId, accountId), eq(contact.id, id)));
	return true;
}

/**
 * The promoter contact an event write stores: null for "" or null,
 * undefined (keep what is there) when left out or when it is not one of the
 * account's contacts.
 */
async function eventContactId(
	accountId: string,
	contactId: string | null | undefined,
): Promise<string | null | undefined> {
	if (contactId === undefined) return undefined;
	if (!contactId) return null;
	return (await ownContact(accountId, contactId)) ? contactId : undefined;
}

/** A member of the account with their profile there: how to reach them and what they play. */
export interface MemberProfileRow {
	userId: string;
	name: string;
	email: string;
	role: MemberRole;
	phone: string;
	instruments: string;
	notes: string;
}

/** The memberships `where` finds, each with its user's name and email. */
async function memberProfileOf(where: SQL | undefined) {
	return db.query.accountMember.findMany({
		where,
		with: { user: { columns: { name: true, email: true } } },
	});
}

function memberProfileRow(r: {
	userId: string;
	role: MemberRole;
	phone: string;
	instruments: string;
	notes: string;
	user: { name: string; email: string };
}): MemberProfileRow {
	return {
		userId: r.userId,
		name: r.user.name,
		email: r.user.email,
		role: r.role,
		phone: r.phone,
		instruments: r.instruments,
		notes: r.notes,
	};
}

/** Every member of the account with their profile, by name (case-insensitive). */
export async function listMemberProfiles(accountId: string): Promise<MemberProfileRow[]> {
	const rows = await memberProfileOf(eq(accountMember.accountId, accountId));
	return rows.map(memberProfileRow).sort(byContactName);
}

/** A member's phone, instruments and notes in the account; null when the user is not its member. */
export async function updateMemberProfile(
	accountId: string,
	userId: string,
	fields: MemberProfileFields,
): Promise<MemberProfileRow | null> {
	const where = and(eq(accountMember.accountId, accountId), eq(accountMember.userId, userId));
	const [row] = await db
		.update(accountMember)
		.set({
			phone: fields.phone,
			instruments: fields.instruments,
			notes: fields.notes,
			updatedAt: new Date(),
		})
		.where(where)
		.returning({ id: accountMember.id });
	if (!row) return null;
	const [r] = await memberProfileOf(where);
	return r ? memberProfileRow(r) : null;
}

/**
 * A set list of the account attached as the event's last set (the same one
 * may be attached twice). Null when the event or the set list is not the
 * account's; "full" at `MAX_EVENT_SETS`.
 */
export async function addEventSet(
	accountId: string,
	eventId: string,
	setListId: string,
): Promise<EventSetRow | "full" | null> {
	if (!(await ownEvent(accountId, eventId))) return null;
	if (!(await ownSetList(accountId, setListId))) return null;
	const [stats] = await db
		.select({ n: sql<number>`count(*)`, last: sql<number | null>`max(${eventSet.sortOrder})` })
		.from(eventSet)
		.where(eq(eventSet.eventId, eventId));
	if (Number(stats?.n ?? 0) >= MAX_EVENT_SETS) return "full";
	const [row] = await db
		.insert(eventSet)
		.values({ eventId, setListId, sortOrder: (stats?.last ?? -1) + 1 })
		.returning({ id: eventSet.id });
	await touchEvent(accountId, eventId);
	const added = await ownEventSet(accountId, row!.id);
	return added ? eventSetRow(added) : null;
}

/** A set's label ("Set 1", "Encore"); null when it is not the account's. */
export async function updateEventSetLabel(
	accountId: string,
	id: string,
	label: string,
): Promise<EventSetRow | null> {
	const r = await ownEventSet(accountId, id);
	if (!r) return null;
	await db.update(eventSet).set({ label }).where(eq(eventSet.id, id));
	await touchEvent(accountId, r.event.id);
	return eventSetRow({ ...r, label });
}

/** The set off the event (the set list stays); false when it is not the account's. */
export async function removeEventSet(accountId: string, id: string) {
	const r = await ownEventSet(accountId, id);
	if (!r) return false;
	await db.delete(eventSet).where(eq(eventSet.id, id));
	await touchEvent(accountId, r.event.id);
	return true;
}

/** The event's sets in the given order; false unless `ids` names every set of it exactly once. */
export async function reorderEventSets(accountId: string, eventId: string, ids: string[]) {
	if (!(await ownEvent(accountId, eventId))) return false;
	const rows = await db.query.eventSet.findMany({
		where: eq(eventSet.eventId, eventId),
		columns: { id: true, sortOrder: true },
		orderBy: [asc(eventSet.sortOrder), asc(eventSet.createdAt)],
	});
	const moved = sortOrderMoves(rows, ids);
	if (!moved) return false;
	await Promise.all(
		moved.map((m) =>
			db
				.update(eventSet)
				.set({ sortOrder: m.sortOrder })
				.where(and(eq(eventSet.eventId, eventId), eq(eventSet.id, m.id))),
		),
	);
	await touchEvent(accountId, eventId);
	return true;
}

/**
 * A session of the account tied to the event (`linked`: a session belongs
 * to one event, so tying it moves it from any other) or untied (only when
 * it points at this event). False when the event or the session is not the
 * account's.
 */
export async function linkEventSession(
	accountId: string,
	eventId: string,
	sessionId: string,
	linked: boolean,
) {
	if (!(await ownEvent(accountId, eventId))) return false;
	const s = await db.query.recordingSession.findFirst({
		where: and(eq(recordingSession.accountId, accountId), eq(recordingSession.id, sessionId)),
		columns: { id: true },
	});
	if (!s) return false;
	await db
		.update(recordingSession)
		.set({ eventId: linked ? eventId : null })
		.where(
			linked
				? and(eq(recordingSession.accountId, accountId), eq(recordingSession.id, sessionId))
				: and(
						eq(recordingSession.accountId, accountId),
						eq(recordingSession.id, sessionId),
						eq(recordingSession.eventId, eventId),
					),
		);
	return true;
}

// ---- event files: posters and photos (docs/band-plan.md, "Posters, pictures and video") ----

/** Where an event file's blobs are, for the caller to remove them. */
export interface EventFileBlobs {
	url: string;
	pathname: string;
	thumbnailUrl: string | null;
	thumbnailPathname: string | null;
}

/** The columns an `EventFileBlobs` reads, for a delete's `returning` (a function: the schema is read when it runs). */
const eventFileBlobColumns = () => ({
	url: eventFile.url,
	pathname: eventFile.pathname,
	thumbnailUrl: eventFile.thumbnailUrl,
	thumbnailPathname: eventFile.thumbnailPathname,
});

/**
 * Step 1 of a poster's or photo's upload: the row in `uploading` state with
 * its pathname under the event, its content type from the extension and a
 * share code. A photo goes last in the gallery. Null for an event the
 * account lacks; "full" when the event already holds `MAX_EVENT_PHOTOS`
 * photos (a poster replaces the old one at ready, so it is never full).
 */
export async function createEventFile(input: {
	accountId: string;
	userId: string;
	eventId: string;
	kind: EventFileKind;
	filename: string;
	sizeBytes: number;
}) {
	const { accountId, eventId, kind } = input;
	if (!(await ownEvent(accountId, eventId))) return null;
	let sortOrder = 0;
	if (kind === "photo") {
		const [stats] = await db
			.select({ n: sql<number>`count(*)`, last: sql<number | null>`max(${eventFile.sortOrder})` })
			.from(eventFile)
			.where(
				and(
					eq(eventFile.eventId, eventId),
					eq(eventFile.kind, "photo"),
					ne(eventFile.status, "failed"),
				),
			);
		if (Number(stats?.n ?? 0) >= MAX_EVENT_PHOTOS) return "full" as const;
		sortOrder = (stats?.last ?? -1) + 1;
	}
	const id = nanoid();
	const [row] = await db
		.insert(eventFile)
		.values({
			id,
			accountId,
			eventId,
			kind,
			url: "",
			pathname: eventFilePathname(accountId, eventId, id, input.filename),
			filename: input.filename,
			contentType: FILE_CONTENT_TYPE_OF(input.filename),
			sizeBytes: input.sizeBytes,
			sortOrder,
			shareCode: nanoid(16),
			uploadedBy: input.userId,
		})
		.returning();
	return row!;
}

/** The kind of the account's event ("show" or "practice"), or null: the noun in a refusal. */
export async function eventKindOf(accountId: string, id: string): Promise<EventKind | null> {
	const row = await db.query.event.findFirst({
		where: and(eq(event.accountId, accountId), eq(event.id, id)),
		columns: { kind: true },
	});
	return row?.kind ?? null;
}

/** The account's event file, every column, or null. */
export async function findEventFileById(accountId: string, id: string) {
	const row = await db.query.eventFile.findFirst({
		where: and(eq(eventFile.accountId, accountId), eq(eventFile.id, id)),
	});
	return row ?? null;
}

/** The upload token's check (`/api/upload`): the reservation at this pathname, still uploading. */
export async function findUploadingEventFile(accountId: string, pathname: string) {
	const row = await db.query.eventFile.findFirst({
		where: and(
			eq(eventFile.accountId, accountId),
			eq(eventFile.pathname, pathname),
			eq(eventFile.status, "uploading"),
		),
	});
	return row ?? null;
}

/** Vercel's completion webhook (production only): the URL lands even if the browser's own report never does; the bytes are checked when it does. */
export async function recordEventFileUrl(pathname: string, url: string) {
	await db
		.update(eventFile)
		.set({ url })
		.where(and(eq(eventFile.pathname, pathname), eq(eventFile.status, "uploading")));
}

/**
 * Step 3: the file checked, its thumbnail stored, the row ready. A poster
 * replaces the event's earlier ready posters: their rows go here and
 * `replaced` names their blobs for the caller to remove. Null when the
 * file is not the account's.
 */
export async function markEventFileReady(
	accountId: string,
	id: string,
	data: {
		url: string;
		thumbnailUrl: string | null;
		thumbnailPathname: string | null;
		width: number | null;
		height: number | null;
	},
): Promise<{ file: EventFileRow; replaced: EventFileBlobs[] } | null> {
	const [row] = await db
		.update(eventFile)
		.set({ ...data, status: "ready" })
		.where(and(eq(eventFile.accountId, accountId), eq(eventFile.id, id)))
		.returning();
	if (!row) return null;
	const replaced =
		row.kind === "poster" && row.eventId
			? await db
					.delete(eventFile)
					.where(
						and(
							eq(eventFile.accountId, accountId),
							eq(eventFile.eventId, row.eventId),
							eq(eventFile.kind, "poster"),
							eq(eventFile.status, "ready"),
							ne(eventFile.id, id),
						),
					)
					.returning(eventFileBlobColumns())
			: [];
	return { file: eventFileRowOf(row), replaced };
}

/** The upload was not what its name said (or never finished): the row goes, and whatever landed. */
export async function failEventFile(accountId: string, id: string) {
	const [row] = await db
		.delete(eventFile)
		.where(and(eq(eventFile.accountId, accountId), eq(eventFile.id, id)))
		.returning({ url: eventFile.url, thumbnailUrl: eventFile.thumbnailUrl });
	if (row) await deleteBlobs([row.url, row.thumbnailUrl ?? ""]);
}

/** A poster's or photo's caption; null when it is not the account's. */
export async function updateEventFileCaption(accountId: string, id: string, caption: string) {
	const [row] = await db
		.update(eventFile)
		.set({ caption })
		.where(and(eq(eventFile.accountId, accountId), eq(eventFile.id, id)))
		.returning();
	return row ? eventFileRowOf(row) : null;
}

/** The row removed; its blobs for the caller to remove, or null when it is not the account's. */
export async function deleteEventFile(
	accountId: string,
	id: string,
): Promise<EventFileBlobs | null> {
	const [row] = await db
		.delete(eventFile)
		.where(and(eq(eventFile.accountId, accountId), eq(eventFile.id, id)))
		.returning(eventFileBlobColumns());
	return row ?? null;
}

/** The ready event file a permanent link names (`/f/<code>`), with the type stored at reserve time. */
export async function eventFileByShareCode(code: string) {
	const row = await db.query.eventFile.findFirst({
		where: and(eq(eventFile.shareCode, code), eq(eventFile.status, "ready")),
		columns: { url: true, filename: true, contentType: true, kind: true },
	});
	return row ?? null;
}

function eventFileRowOf(r: typeof eventFile.$inferSelect): EventFileRow {
	return {
		id: r.id,
		kind: r.kind,
		status: r.status,
		url: r.url,
		filename: r.filename,
		contentType: r.contentType,
		sizeBytes: r.sizeBytes,
		width: r.width,
		height: r.height,
		caption: r.caption,
		sortOrder: r.sortOrder,
		thumbnailUrl: r.thumbnailUrl,
		shareCode: r.shareCode,
		createdAt: r.createdAt,
	};
}

// ---- chat attachments (docs/chat.md, "Attachments") ----

/** A file on a chat message as the chat and the routes return it (docs/chat.md, "Attachments"). */
export interface ChatAttachmentRow {
	id: string;
	filename: string;
	kind: FileKind;
	contentType: string;
	sizeBytes: number;
	url: string;
	thumbnailUrl: string | null;
	width: number | null;
	height: number | null;
	shareCode: string;
}

function chatAttachmentRowOf(r: typeof chatAttachment.$inferSelect): ChatAttachmentRow {
	return {
		id: r.id,
		filename: r.filename,
		kind: r.kind,
		contentType: r.contentType,
		sizeBytes: r.sizeBytes,
		url: r.url,
		thumbnailUrl: r.thumbnailUrl,
		width: r.width,
		height: r.height,
		shareCode: r.shareCode,
	};
}

/** The blobs (each file and its thumbnail) of the chat attachments `where` selects, for a delete to remove with the rows. */
async function chatAttachmentBlobs(where: SQL | undefined): Promise<string[]> {
	const rows = await db
		.select({ url: chatAttachment.url, thumbnailUrl: chatAttachment.thumbnailUrl })
		.from(chatAttachment)
		.where(where);
	return rows.flatMap((f) => [f.url, f.thumbnailUrl ?? ""]);
}

/** Removes the chat attachments `where` selects, rows and blobs; how many went. */
async function deleteChatAttachmentsWhere(where: SQL | undefined): Promise<number> {
	const gone = await db
		.delete(chatAttachment)
		.where(where)
		.returning({ url: chatAttachment.url, thumbnailUrl: chatAttachment.thumbnailUrl });
	if (gone.length > 0) await deleteBlobs(gone.flatMap((f) => [f.url, f.thumbnailUrl ?? ""]));
	return gone.length;
}

/** Of the user's rows in the account, those not on a message (`and`-ed with `more`). */
const pendingOf = (accountId: string, userId: string, ...more: (SQL | undefined)[]) =>
	and(
		eq(chatAttachment.accountId, accountId),
		eq(chatAttachment.uploadedBy, userId),
		isNull(chatAttachment.messageId),
		isNull(chatAttachment.sessionMessageId),
		...more,
	);

/** The ready files of these messages (either chat's), oldest first, by message id; one query. */
export async function chatAttachmentsOf(
	messageIds: string[],
): Promise<Map<string, ChatAttachmentRow[]>> {
	const out = new Map<string, ChatAttachmentRow[]>();
	if (messageIds.length === 0) return out;
	const rows = await db.query.chatAttachment.findMany({
		where: and(
			eq(chatAttachment.status, "ready"),
			or(
				inArray(chatAttachment.messageId, messageIds),
				inArray(chatAttachment.sessionMessageId, messageIds),
			),
		),
		orderBy: [asc(chatAttachment.createdAt), asc(chatAttachment.id)],
	});
	for (const r of rows) {
		const key = r.messageId ?? r.sessionMessageId;
		if (!key) continue;
		out.set(key, [...(out.get(key) ?? []), chatAttachmentRowOf(r)]);
	}
	return out;
}

/**
 * Step 1 of a chat attachment's upload: the row in `uploading` state under
 * the chat it was dropped into (a song's or a session's), its kind and
 * content type from the extension, its pathname under the account's
 * `chat/` folder and a share code. First the user's pending files in the
 * account older than `CHAT_ATTACHMENT_STALE_MS` go, rows and blobs: the
 * feature cleans up after itself without a cron. Null when the song or
 * session is not the account's.
 */
export async function createChatAttachment(input: {
	accountId: string;
	userId: string;
	songId?: string;
	sessionId?: string;
	filename: string;
	sizeBytes: number;
}) {
	const { accountId, userId, filename } = input;
	const sessionId = input.sessionId || null;
	const songId = sessionId ? null : input.songId || null;
	const owned = sessionId
		? await db.query.recordingSession.findFirst({
				where: and(eq(recordingSession.accountId, accountId), eq(recordingSession.id, sessionId)),
				columns: { id: true },
			})
		: songId
			? await db.query.song.findFirst({
					where: and(eq(song.accountId, accountId), eq(song.id, songId)),
					columns: { id: true },
				})
			: undefined;
	if (!owned) return null;
	await deleteChatAttachmentsWhere(
		pendingOf(
			accountId,
			userId,
			lt(chatAttachment.createdAt, new Date(Date.now() - CHAT_ATTACHMENT_STALE_MS)),
		),
	);
	const id = nanoid();
	const [row] = await db
		.insert(chatAttachment)
		.values({
			id,
			accountId,
			songId,
			sessionId,
			kind: fileKindOf(filename),
			url: "",
			pathname: chatAttachmentPathname(accountId, id, filename),
			filename,
			contentType: FILE_CONTENT_TYPE_OF(filename),
			sizeBytes: input.sizeBytes,
			shareCode: nanoid(16),
			uploadedBy: userId,
		})
		.returning();
	return row!;
}

/** The account's chat attachment, every column, or null. */
export async function findChatAttachmentById(accountId: string, id: string) {
	const row = await db.query.chatAttachment.findFirst({
		where: and(eq(chatAttachment.accountId, accountId), eq(chatAttachment.id, id)),
	});
	return row ?? null;
}

/** The upload token's check (`/api/upload`): the reservation at this pathname, still uploading. */
export async function findUploadingChatAttachment(accountId: string, pathname: string) {
	const row = await db.query.chatAttachment.findFirst({
		where: and(
			eq(chatAttachment.accountId, accountId),
			eq(chatAttachment.pathname, pathname),
			eq(chatAttachment.status, "uploading"),
		),
	});
	return row ?? null;
}

/** Vercel's completion webhook (production only): the URL lands even if the browser's own report never does; the bytes are checked when it does. */
export async function recordChatAttachmentUrl(pathname: string, url: string) {
	await db
		.update(chatAttachment)
		.set({ url })
		.where(and(eq(chatAttachment.pathname, pathname), eq(chatAttachment.status, "uploading")));
}

/** Step 3: the file checked, its thumbnail stored, the row ready to be sent. Null when it is not the account's. */
export async function markChatAttachmentReady(
	accountId: string,
	id: string,
	data: {
		url: string;
		thumbnailUrl: string | null;
		thumbnailPathname: string | null;
		width: number | null;
		height: number | null;
	},
): Promise<ChatAttachmentRow | null> {
	const [row] = await db
		.update(chatAttachment)
		.set({ ...data, status: "ready" })
		.where(and(eq(chatAttachment.accountId, accountId), eq(chatAttachment.id, id)))
		.returning();
	return row ? chatAttachmentRowOf(row) : null;
}

/** The upload was not what its name said (or never finished): the row goes, and whatever landed. */
export async function failChatAttachment(accountId: string, id: string) {
	await deleteChatAttachmentsWhere(
		and(eq(chatAttachment.accountId, accountId), eq(chatAttachment.id, id)),
	);
}

/** The composer's ×: the uploader's own file not yet sent goes, row and blobs; false when there is no such file. */
export async function removePendingChatAttachment(
	accountId: string,
	userId: string,
	id: string,
): Promise<boolean> {
	return (
		(await deleteChatAttachmentsWhere(pendingOf(accountId, userId, eq(chatAttachment.id, id)))) > 0
	);
}

/**
 * A sent message takes its files: of `ids`, the sender's ready, pending
 * rows uploaded to this chat get the message's id (`messageId` in a song's
 * chat, `sessionMessageId` in a session's). Anything else among the ids
 * (another's file, another chat's, one still uploading or already sent) is
 * left alone. How many were attached.
 */
export async function attachChatAttachments(
	accountId: string,
	scope: { songId?: string; sessionId?: string },
	userId: string,
	messageId: string,
	ids: string[],
): Promise<number> {
	const chat = scope.sessionId
		? eq(chatAttachment.sessionId, scope.sessionId)
		: scope.songId
			? eq(chatAttachment.songId, scope.songId)
			: undefined;
	if (ids.length === 0 || !chat) return 0;
	const rows = await db
		.update(chatAttachment)
		.set(scope.sessionId ? { sessionMessageId: messageId } : { messageId })
		.where(
			pendingOf(
				accountId,
				userId,
				chat,
				eq(chatAttachment.status, "ready"),
				inArray(chatAttachment.id, ids),
			),
		)
		.returning({ id: chatAttachment.id });
	return rows.length;
}

/** The ready chat attachment a permanent link names (`/f/<code>`), with the type stored at reserve time. */
export async function chatAttachmentByShareCode(code: string) {
	const row = await db.query.chatAttachment.findFirst({
		where: and(eq(chatAttachment.shareCode, code), eq(chatAttachment.status, "ready")),
		columns: { url: true, filename: true, contentType: true, kind: true },
	});
	return row ?? null;
}
