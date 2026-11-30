import {
	DASHBOARD_ACTIVE_DAYS,
	DASHBOARD_ACTIVITY_CAP,
	DASHBOARD_ACTIVITY_DAYS,
	DASHBOARD_LIST_CAP,
	DASHBOARD_NUDGE_CAP,
	DASHBOARD_STALE_DAYS,
	type Conversation,
	type DashboardEntry,
} from "#lib/constants/dashboardLinks.js";
import { SESSION_KIND_LABELS } from "#lib/constants/sessionRecordings.js";
import { STAGE_LABEL } from "#lib/constants/songStages.js";
import type { Nudge } from "#lib/constants/dashboardActivity.js";
import type { DashboardPinRow, EventListRow } from "#lib/server/data.js";
import { EVENT_STATUS_LABELS } from "#lib/val/EventSchema.js";
import { error } from "@sveltejs/kit";
import { requireMember, requireSignedIn } from "#lib/server/access.js";
import { background } from "#lib/server/background.js";
import {
	accountActivity,
	accountBand,
	accountCounts,
	accountNudges,
	accountPendingWork,
	accountQuota,
	dashboardSeenAtOf,
	invitationsForUser,
	listDashboardPins,
	listEvents,
	listInviteCodes,
	logAudit,
	membershipsOfUser,
	pendingInvitations,
	projectRolesOf,
	recentProjects,
	recentRecordingSessions,
	recentSetLists,
	recentSongs,
	recentUserIdeas,
	touchDashboardSeen,
	unreadSessionChats,
	unreadSongChats,
	userById,
	userIdeaNudges,
} from "#lib/server/data.js";
import { upcomingEvents } from "#lib/server/calendar.js";
import { listInbox } from "#lib/server/notifications.js";
import { canViewProject, canViewSong, type Viewer } from "#lib/server/viewAccess.js";
import { realMemberships, type Membership } from "#lib/utils/actingMemberships.js";
import { activityNoun } from "#lib/utils/activityNoun.js";
import { activityText } from "#lib/utils/activityText.js";
import { countdownText } from "#lib/utils/countdownText.js";
import { formatWhen } from "#lib/utils/formatWhen.js";
import { inboxDigest } from "#lib/utils/inboxDigest.js";
import { nudgeText } from "#lib/utils/nudgeText.js";
import { pendingText } from "#lib/utils/pendingText.js";
import { plural } from "#lib/utils/plural.js";
import { dayText, sessionDisplayName } from "#lib/utils/sessionName.js";
import { songStage } from "#lib/utils/songStage.js";
import type { PageServerLoad } from "./$types";

/** One account: its tile's counts and the person's role; the newest projects, songs, sessions and set lists they may open, for the Your Projects, Your Songs, Your Sessions and Your Set Lists sections; its chats with messages they have not seen; what happened in it lately and what is still in progress. */
async function dashboardAccount(m: Membership, userId: string, since: Date) {
	const admin = m.role === "owner" || m.role === "admin";
	// The person as viewAccess.ts sees them, first: the counts and the lists both go by what they may open.
	const projectRoles = await projectRolesOf(m.accountId, userId);
	const who: Viewer = { accountRole: m.role, projectRoles };
	const [
		counts,
		sessions,
		setLists,
		shows,
		projectRows,
		songRows,
		songChats,
		sessionChats,
		quota,
		activity,
		pending,
		band,
		invites,
		nudges,
	] = await Promise.all([
		accountCounts(m.accountId, who),
		recentRecordingSessions(m.accountId, DASHBOARD_LIST_CAP),
		// Every member may open a set list (a viewer gets its show view), so there is nothing to filter.
		recentSetLists(m.accountId, DASHBOARD_LIST_CAP),
		// Every member may open a show too; the list is the account's whole calendar of shows, capped per account once ordered (`showEntries`).
		listEvents(m.accountId, "show"),
		recentProjects(m.accountId, DASHBOARD_LIST_CAP),
		recentSongs(m.accountId, DASHBOARD_LIST_CAP),
		unreadSongChats(m.accountId, m.slug, userId),
		unreadSessionChats(m.accountId, m.slug, userId),
		// The plan's storage and seats are an owner's or admin's concern (docs/billing.md); a member's tile goes without.
		admin ? accountQuota(m.accountId) : null,
		accountActivity(m.accountId, m.slug, since, DASHBOARD_ACTIVITY_CAP),
		accountPendingWork(m.accountId, m.slug),
		accountBand(m.accountId, new Date(Date.now() - DASHBOARD_ACTIVE_DAYS * DAY)),
		// Pending invitations and open invite links are an owner's or admin's to see (the settings page shows them).
		admin ? openInvites(m.accountId) : null,
		accountNudges(m.accountId, m.slug, new Date(Date.now() - DASHBOARD_STALE_DAYS * DAY)),
	]);
	const projects = projectRows.filter((p) => canViewProject(p, who, []));
	const songs = songRows.filter((s) => s.project.status === "active" && canViewSong(s, who, []));
	return {
		slug: m.slug,
		name: m.name,
		accountId: m.accountId,
		role: m.role,
		projectRoles,
		counts,
		quota,
		band,
		invites,
		projects,
		songs,
		sessions,
		setLists,
		shows,
		songChats: songChats.filter((c) => canViewSong(c, who, [])),
		sessionChats,
		// A song's event or job shows only when the person may open the song; a session's shows to every member.
		// A super admin's acting work shows only to them, on that account's acting view; never to its members.
		activity: activity.filter(
			(e) => (!e.song || canViewSong(e.song, who, [])) && (!e.acting || !!m.actingAs),
		),
		pending: pending.filter((p) => !p.song || canViewSong(p.song, who, [])),
		nudges: nudges.filter((n) => !n.song || canViewSong(n.song, who, [])),
	};
}

const DAY = 24 * 60 * 60 * 1000;

/** What an admin's tile says about invitations: email invitations still pending (not accepted, revoked or expired) and invite links still open. */
async function openInvites(accountId: string) {
	const [invitations, codes] = await Promise.all([
		pendingInvitations(accountId),
		listInviteCodes(accountId),
	]);
	const now = Date.now();
	return {
		invitations: invitations.filter((i) => i.expiresAt.getTime() > now).length,
		codes: codes.filter((c) => c.state === "open").length,
	};
}

type Tile = Awaited<ReturnType<typeof dashboardAccount>>;

const newestFirst = (a: DashboardEntry, b: DashboardEntry) => b.when.getTime() - a.when.getTime();
/** The line under an entry's title: its facts joined with a middle dot, the account among them only when the person belongs to several. */
const line = (facts: string[]) => facts.filter(Boolean).join(" · ");

/** Your Projects: every project the person may open across their accounts, last changed first, with its song count. */
function projectEntries(tiles: Tile[]): DashboardEntry[] {
	const several = tiles.length > 1;
	return tiles
		.flatMap((t) =>
			t.projects.map((p) => ({
				id: p.id,
				title: p.name,
				href: `/${t.slug}/projects/${p.slug}`,
				when: p.updatedAt,
				account: t.slug,
				pin: { kind: "project" as const, id: p.id },
				meta: line([plural(p.songCount, "song"), several ? t.name : ""]),
			})),
		)
		.sort(newestFirst);
}

/** Your Songs: every song the person may open across their accounts, last changed first, under its project, stage and counts of stems and demos. */
function songEntries(tiles: Tile[]): DashboardEntry[] {
	const several = tiles.length > 1;
	return tiles
		.flatMap((t) =>
			t.songs.map((s) => ({
				id: s.id,
				title: s.title,
				href: `/${t.slug}/projects/${s.project.slug}/${s.slug}`,
				when: s.updatedAt,
				account: t.slug,
				pin: { kind: "song" as const, id: s.id },
				meta: line([
					s.project.name,
					STAGE_LABEL[songStage(s)],
					plural(s.stemCount, "stem"),
					plural(s.demoCount, "demo"),
					several ? t.name : "",
				]),
			})),
		)
		.sort(newestFirst);
}

/** Your Sessions: every session across the person's accounts, latest day first, under its kind, place and recording count. */
function sessionEntries(tiles: Tile[]): DashboardEntry[] {
	const several = tiles.length > 1;
	return tiles
		.flatMap((t) =>
			t.sessions.map((s) => ({
				id: s.id,
				title: sessionDisplayName(s),
				href: `/${t.slug}/sessions/s/${s.id}`,
				when: new Date(s.startsOn),
				account: t.slug,
				pin: { kind: "session" as const, id: s.id },
				whenText: dayText(s.startsOn),
				meta: line([
					SESSION_KIND_LABELS[s.kind],
					s.place.trim(),
					plural(s.recordingCount, "recording"),
					several ? t.name : "",
				]),
			})),
		)
		.sort(newestFirst);
}

/** Your Set Lists: every set list across the person's accounts, last changed first, under its row count and who wrote it. */
function setListEntries(tiles: Tile[]): DashboardEntry[] {
	const several = tiles.length > 1;
	return tiles
		.flatMap((t) =>
			t.setLists.map((s) => ({
				id: s.id,
				title: s.title,
				href: `/${t.slug}/set-lists/${s.id}`,
				when: s.updatedAt,
				account: t.slug,
				pin: { kind: "setList" as const, id: s.id },
				meta: line([
					plural(s.itemCount, "row"),
					s.creator ? `by ${s.creator.name}` : "",
					several ? t.name : "",
				]),
			})),
		)
		.sort(newestFirst);
}

/** A show's place: its venue and city, or the legacy free text. */
const showPlace = (s: EventListRow) =>
	line(s.venue ? [s.venue.name, s.venue.city] : [s.venueText, s.cityText]);

/**
 * Your Shows: the person's shows across their accounts, the next one first
 * (soonest, with how far off it is), then the past ones newest first,
 * DASHBOARD_LIST_CAP an account; the title is the billing, else the venue;
 * under it (the day sits at the row's end) the time, the place, the status when it is not merely
 * planned, the sets attached and the account (with several). Canceled
 * shows stay in the list under their label, since the calendar still says
 * so. Not pinnable yet (the pin kinds are song, project, session, set list).
 */
function showEntries(tiles: Tile[], today: string): DashboardEntry[] {
	const several = tiles.length > 1;
	const upcoming = (s: EventListRow) => s.startsOn >= today;
	return tiles.flatMap((t) => {
		const byDay = (a: EventListRow, b: EventListRow) => a.startsOn.localeCompare(b.startsOn);
		const next = t.shows.filter(upcoming).toSorted(byDay);
		const past = t.shows
			.filter((s) => !upcoming(s))
			.toSorted(byDay)
			.toReversed();
		return [...next, ...past].slice(0, DASHBOARD_LIST_CAP).map((s) => ({
			id: s.id,
			title: s.title || s.venue?.name || s.venueText || "Show",
			href: `/${t.slug}/events/${s.id}`,
			when: new Date(`${s.startsOn}T12:00:00Z`),
			account: t.slug,
			meta: line([
				upcoming(s) ? countdownText(s.startsOn, today) : "",
				s.startsAt,
				showPlace(s),
				s.status === "planned" ? "" : EVENT_STATUS_LABELS[s.status],
				s.setCount ? plural(s.setCount, "set") : "",
				several ? t.name : "",
			]),
		}));
	});
}

/** Activity: what happened across the person's accounts in the last DASHBOARD_ACTIVITY_DAYS, newest first; the title is the song or session, the line under it who did what (and the account, with several); a super admin's acting event carries `acting` for its tag and its Remove. */
function activityEntries(tiles: Tile[]): DashboardEntry[] {
	const several = tiles.length > 1;
	return tiles
		.flatMap((t) =>
			t.activity.map((e) => ({
				id: `${t.slug}:${e.id}`,
				title: e.title,
				href: e.href,
				when: e.at,
				whenText: formatWhen(e.at),
				account: t.slug,
				meta: line([activityText(e), several ? t.name : ""]),
				...(e.acting ? { acting: { id: e.id, noun: activityNoun(e) } } : {}),
			})),
		)
		.sort(newestFirst);
}

/** In progress: what the server has not finished across the person's accounts, oldest first, each under its state and since when. */
function pendingEntries(tiles: Tile[]): DashboardEntry[] {
	const several = tiles.length > 1;
	return tiles
		.flatMap((t) =>
			t.pending.map((p) => ({
				id: `${t.slug}:${p.id}`,
				title: p.title,
				href: p.href,
				when: p.since,
				whenText: formatWhen(p.since),
				account: t.slug,
				meta: line([pendingText(p), several ? t.name : ""]),
			})),
		)
		.sort((a, b) => a.when.getTime() - b.when.getTime());
}

const PIN_KIND_LABEL = {
	song: "Song",
	project: "Project",
	session: "Session",
	setList: "Set list",
} as const;

/** Pinned: what the person pinned, newest pin first, dropping what they may no longer open (a pin outlives a membership or a project role only as a row). */
function pinnedEntries(tiles: Tile[], pins: DashboardPinRow[]): DashboardEntry[] {
	const several = tiles.length > 1;
	const byAccount = new Map(tiles.map((t) => [t.accountId, t]));
	return pins.flatMap((p) => {
		const t = byAccount.get(p.accountId);
		if (!t) return [];
		const who: Viewer = { accountRole: t.role, projectRoles: t.projectRoles };
		if (p.song && !canViewSong(p.song, who, [])) return [];
		if (p.project && !canViewProject(p.project, who, [])) return [];
		return [
			{
				id: `pin:${p.kind}:${p.targetId}`,
				title: p.title,
				href: p.href,
				when: p.at,
				account: t.slug,
				meta: line([PIN_KIND_LABEL[p.kind], several ? t.name : ""]),
				pin: { kind: p.kind, id: p.targetId },
			},
		];
	});
}

/** Worth a look: the nudges across the person's accounts and their own ideas, oldest first, at most DASHBOARD_NUDGE_CAP. */
function nudgeEntries(tiles: Tile[], ideas: Nudge[]): DashboardEntry[] {
	const several = tiles.length > 1;
	return [
		...tiles.flatMap((t) =>
			t.nudges.map((n) => ({
				id: `${t.slug}:${n.id}`,
				title: n.title,
				href: n.href,
				when: n.at,
				account: t.slug,
				meta: line([nudgeText(n), several ? t.name : ""]),
			})),
		),
		...ideas.map((n) => ({
			id: n.id,
			title: n.title,
			href: n.href,
			when: n.at,
			meta: nudgeText(n),
		})),
	]
		.sort((a, b) => a.when.getTime() - b.when.getTime())
		.slice(0, DASHBOARD_NUDGE_CAP);
}

/** Conversations: every song and session chat with messages the person has not seen, across their accounts, newest message first. */
function conversations(tiles: Tile[]): Conversation[] {
	const several = tiles.length > 1;
	return tiles
		.flatMap((t) => [
			...t.songChats.map((c) => ({
				id: c.songId,
				title: c.title,
				meta: line([c.project.name, several ? t.name : ""]),
				href: c.href,
				unread: c.unread,
				latest: c.latest,
			})),
			...t.sessionChats.map((c) => ({
				id: c.sessionId,
				title: sessionDisplayName(c),
				meta: line([dayText(c.startsOn), several ? t.name : ""]),
				href: c.href,
				unread: c.unread,
				latest: c.latest,
			})),
		])
		.sort((a, b) => b.latest.getTime() - a.latest.getTime());
}

/** The kinds of notification that are a comment or a mention waiting for the person. */
const COMMENT_KINDS = new Set(["comment", "mention"]);

/** The person's ideas of one kind as dashboard entries, each linking into the tool that made it. */
function ideaEntries(
	rows: { id: string; title: string; createdAt: Date }[],
	href: (id: string) => string,
): DashboardEntry[] {
	return rows.map((r) => ({ id: r.id, title: r.title, href: href(r.id), when: r.createdAt }));
}

/** The user a super admin views the dashboard of (`?user=<id>`), with the view logged; a 404 for anyone else or an unknown id. */
async function viewedUser(locals: App.Locals, url: URL, userId: string) {
	const admin = locals.user;
	if (!admin?.isSuperAdmin) error(404, "Not found");
	const target = await userById(userId);
	if (!target) error(404, "Not found");
	const action = `view-as-user ${target.id} GET ${url.pathname}${url.search}`;
	background(() => logAudit({ userId: admin.id, accountId: null, action }));
	return target;
}

/**
 * Whose dashboard a request asks for: the person's own, an account narrowed
 * to (`?account=`, real or acting), or the user a super admin views as
 * (`?user=`); with the memberships whose tiles it shows and the `viewing`
 * notice the page carries.
 */
async function whoseDashboard(locals: App.Locals, url: URL) {
	const user = requireSignedIn(locals, url);
	const userParam = url.searchParams.get("user");
	if (userParam) {
		const target = await viewedUser(locals, url, userParam);
		return {
			user,
			target,
			acting: false,
			/** Whose dashboard this is: the user a super admin is viewing as. */
			id: target.id,
			memberships: await membershipsOfUser(target.id),
			viewing: { kind: "user" as const, id: target.id, name: target.name },
		};
	}
	const chosen = chosenAccount(locals, url.searchParams.get("account"));
	const acting = !!chosen?.actingAs;
	return {
		user,
		target: null,
		acting,
		id: user.id,
		memberships: chosen ? [chosen] : realMemberships(locals.memberships),
		viewing: chosen
			? { kind: "account" as const, slug: chosen.slug, name: chosen.name, actingAs: acting }
			: null,
	};
}

/** The account `?account=<slug>` narrows the dashboard to, real or acting (requireMember logs an acting view); a 404 for one the person cannot reach. */
function chosenAccount(locals: App.Locals, slug: string | null) {
	if (!slug) return undefined;
	const chosen = locals.memberships.find((m) => m.slug === slug);
	if (!chosen) error(404, "Not found");
	requireMember(locals, chosen.accountId);
	return chosen;
}

/**
 * The invitations waiting for the person whose dashboard this is, each with
 * the token its Join button sends. One account's dashboard (`?account=`)
 * leaves them out: they are not that account's. A super admin viewing a
 * user sees that user's without the tokens, which are the invitee's alone.
 */
async function invitationsFor({
	user,
	target,
	viewing,
}: Awaited<ReturnType<typeof whoseDashboard>>) {
	if (viewing?.kind === "account") return [];
	if (!target) return invitationsForUser({ id: user.id, email: user.email });
	const rows = await invitationsForUser({ id: target.id, email: target.email });
	return rows.map((r) => ({ ...r, token: null }));
}

/**
 * The visit before this one is what "since your last visit" means; this one
 * is recorded now. Someone else's account (acting) neither moves the marker
 * nor uses it; someone else's dashboard (?user) reads theirs and leaves it.
 */
function seenAtFor({
	target,
	acting,
	user,
}: {
	target: { id: string } | null;
	acting: boolean;
	user: { id: string };
}) {
	if (target) return dashboardSeenAtOf(target.id);
	return acting ? null : touchDashboardSeen(user.id);
}

/**
 * Where a signed-in person lands (docs/dashboard-plan.md): a tile per
 * account they really belong to (not a super admin's acting ones) with its
 * counts and their role; their projects, songs, sessions and set lists
 * across those accounts; their own ideas, loops and multitrack recordings, newest
 * first; what is new in their inbox; the chats, comments and mentions
 * waiting for them; what happened in their accounts this week; what the
 * server has not finished; the invitations waiting for them to accept;
 * and, on each tile, who has been active lately and (for an admin) the
 * invitations still open.
 *
 * `?account=<slug>` narrows the account parts to that one account, real or
 * acting: a super admin opens an account's dashboard from /admin/accounts
 * that way. An acting view goes through requireMember (which logs it) and
 * leaves the person's "since your last visit" marker where it was.
 *
 * `?user=<id>` (a super admin only, from /admin/users/[id]; anyone else gets
 * a 404) is that user's dashboard as they see it: their real memberships,
 * their ideas, inbox, nudges and pins, and their "since your last visit"
 * marker read but never moved. Every such view writes an audit line. It
 * wins over `?account=`.
 */
export const load: PageServerLoad = async ({ locals, url }) => {
	const who = await whoseDashboard(locals, url);
	const { id, memberships, viewing } = who;
	// Ideas, loops and multitracks are a person's, not an account's. On a super admin's acting view of an account that person is the admin, so theirs are left out.
	const personal = !who.acting;
	const ideasOf = (kind: "idea" | "loop" | "song") =>
		personal ? recentUserIdeas(id, kind, DASHBOARD_LIST_CAP) : [];
	// A viewed user's are listed without links: the tools they would open are the admin's own.
	const linked = !who.target;
	const toolHref = (href: (id: string) => string) => (linked ? href : () => "");
	const since = new Date(Date.now() - DASHBOARD_ACTIVITY_DAYS * DAY);
	// Today by UTC (the server knows no viewer's zone): in an evening in the Americas the date has already turned, so that day's events leave the list a few hours early.
	const today = new Date().toISOString().slice(0, 10);
	const [
		inbox,
		ideaRows,
		loopRows,
		multitrackRows,
		tiles,
		ideaNudges,
		pins,
		seenAt,
		upcoming,
		invitations,
	] = await Promise.all([
		listInbox(id),
		ideasOf("idea"),
		ideasOf("loop"),
		ideasOf("song"),
		Promise.all(memberships.map((m) => dashboardAccount(m, id, since))),
		userIdeaNudges(id),
		listDashboardPins(id),
		seenAtFor(who),
		upcomingEvents(
			memberships.map((m) => m.accountId),
			today,
		),
		invitationsFor(who),
	]);
	return {
		accounts: tiles.map(({ accountId, slug, name, role, counts, quota, band, invites }) => ({
			accountId,
			slug,
			name,
			role,
			counts,
			quota,
			band,
			invites,
		})),
		digest: inboxDigest(inbox),
		chats: conversations(tiles),
		activity: activityEntries(tiles),
		pending: pendingEntries(tiles),
		nudges: nudgeEntries(tiles, ideaNudges),
		pinned: pinnedEntries(tiles, pins),
		seenAt,
		viewing,
		invitations,
		upcoming,
		today,
		comments: inbox
			.filter((i) => !i.readAt && COMMENT_KINDS.has(i.kind))
			.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
		projects: projectEntries(tiles),
		songs: songEntries(tiles),
		sessions: sessionEntries(tiles),
		setLists: setListEntries(tiles),
		shows: showEntries(tiles, today),
		personal,
		ideas: ideaEntries(
			ideaRows,
			toolHref(() => "/idea-recorder"),
		),
		loops: ideaEntries(
			loopRows,
			toolHref(() => "/looper"),
		),
		multitracks: ideaEntries(
			multitrackRows,
			toolHref((id) => `/multitrack-recorder?song=${encodeURIComponent(id)}`),
		),
	};
};
