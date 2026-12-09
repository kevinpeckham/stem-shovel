import { command, getRequestEvent } from "$app/server";
import {
	accountOfProject,
	accountOfRecording,
	accountOfSong,
	requireEditor,
	requireUser,
} from "#lib/server/access.js";
import {
	copyIdeaChartIntoSong,
	copyRecordingStemsToSong,
	copyRecordingToSong,
	createSong,
	deleteIdeaIfEmpty,
	mergeIdeaNotesIntoSong,
	deleteRecording as removeRecording,
	projectSlugs,
	renameRecording as rename,
	setRecordingFavorite,
	songSlugs,
	userOwnsRecording,
} from "#lib/server/data.js";
import { MAX_DEMOS_PER_SONG } from "#lib/constants/demoFormats.js";
import { MAX_STEMS_PER_SONG } from "#lib/constants/stemFormats.js";
import { schedulePlayback } from "#lib/server/jobs.js";
import { IdSchema } from "#lib/val/SongSchema.js";
import {
	RecordingStemsToSongSchema,
	RecordingToNewSongSchema,
	RecordingToSongSchema,
} from "#lib/val/RecordingSchema.js";
import { TakeFavoriteSchema, TakeNameSchema } from "#lib/val/IdeaSchema.js";
import { error } from "@sveltejs/kit";

/** Takes of an idea (docs/demo-recording.md): name, favorite, delete, and add to a song as a demo. Each is the caller's own. */

/** The caller's own take (its idea is theirs), else 404: ideas are the user's own, whichever account holds their files. */
async function ownTake(id: string) {
	const { locals } = getRequestEvent();
	const user = requireUser(locals);
	const accountId = await accountOfRecording(id);
	if (!accountId || !(await userOwnsRecording(accountId, user.id, id)))
		error(404, "Recording not found");
	return { accountId, user, locals };
}

/** The idea's notes merged into the song's notes, and its chart carried when the song has none. */
async function carryIdeaDocs(accountId: string, userId: string, songId: string, takeId: string) {
	await mergeIdeaNotesIntoSong(accountId, userId, songId, takeId);
	await copyIdeaChartIntoSong(accountId, userId, songId, takeId);
}

/** A take's own name (may be empty: it then shows as "Take N"). */
export const setTakeName = command(TakeNameSchema, async ({ id, title }) => {
	const { accountId } = await ownTake(id);
	if (!(await rename(accountId, id, title))) error(404, "Recording not found");
	return { title };
});

/** A take's star: the maker marks the takes worth coming back to. */
export const setTakeFavorite = command(TakeFavoriteSchema, async ({ id, favorite }) => {
	const { accountId } = await ownTake(id);
	if (!(await setRecordingFavorite(accountId, id, favorite))) error(404, "Recording not found");
	return { favorite };
});

/** Delete a take from the recorder's menu. */
/** Removes the take; the idea too when that leaves it with neither takes nor notes. */
export const deleteTake = command(IdSchema, async ({ id }) => {
	const { accountId } = await ownTake(id);
	const gone = await removeRecording(accountId, id);
	if (!gone) error(404, "Recording not found");
	const ideaDeleted = gone.ideaId ? await deleteIdeaIfEmpty(accountId, gone.ideaId) : false;
	return { deleted: true, ideaDeleted };
});

/** Copies the recording into the song as a demo (a song in any account the user edits); answers with the song's page. */
export const addRecordingToSong = command(
	RecordingToSongSchema,
	async ({ id, songId, mergeNotes }) => {
		const { accountId, user, locals } = await ownTake(id);
		const songAccount = await accountOfSong(songId);
		if (!songAccount) error(404, "Song not found");
		requireEditor(locals, songAccount);
		const result = await copyRecordingToSong(accountId, user.id, id, songId);
		if (!result) error(404, "Recording or song not found");
		if (result === "full")
			error(409, `A song can have at most ${MAX_DEMOS_PER_SONG} demo recordings`);
		if (mergeNotes) await carryIdeaDocs(accountId, user.id, songId, id);
		const slugs = await songSlugs(songAccount, songId);
		if (!slugs) error(404, "Song not found");
		return { href: `/${slugs.account}/projects/${slugs.project}/${slugs.song}` };
	},
);

/** A take's sources onto a song as stems (docs/demo-recording.md, "Takes with sources"); answers with the song's page. */
export const addRecordingStemsToSong = command(
	RecordingStemsToSongSchema,
	async ({ id, songId }) => {
		const { accountId, user, locals } = await ownTake(id);
		const songAccount = await accountOfSong(songId);
		if (!songAccount) error(404, "Song not found");
		requireEditor(locals, songAccount);
		const result = await copyRecordingStemsToSong(accountId, user.id, id, songId);
		if (!result) error(404, "Recording or song not found");
		if (result === "none")
			error(400, "This take was recorded as a stereo mix, not as separate tracks");
		if (result === "full") error(409, `A song can have at most ${MAX_STEMS_PER_SONG} stems`);
		// The playback renditions of the new stems render in the jobs function.
		schedulePlayback(result);
		const slugs = await songSlugs(songAccount, songId);
		if (!slugs) error(404, "Song not found");
		return {
			href: `/${slugs.account}/projects/${slugs.project}/${slugs.song}`,
			stems: result.length,
		};
	},
);

/** A new song in the project with the recording as its first demo; answers with the song's page. */
export const newSongFromRecording = command(
	RecordingToNewSongSchema,
	async ({ id, projectId, title, mergeNotes }) => {
		const { accountId, user, locals } = await ownTake(id);
		const projectAccount = await accountOfProject(projectId);
		if (!projectAccount) error(404, "Project not found");
		requireEditor(locals, projectAccount);
		const slugs = await projectSlugs(projectAccount, projectId);
		if (!slugs) error(404, "Project not found");
		const song = await createSong(projectAccount, user.id, projectId, title);
		const result = await copyRecordingToSong(accountId, user.id, id, song.id);
		if (!result || result === "full") error(404, "Recording not found");
		if (mergeNotes) await carryIdeaDocs(accountId, user.id, song.id, id);
		return { href: `/${slugs.account}/projects/${slugs.project}/${song.slug}` };
	},
);
