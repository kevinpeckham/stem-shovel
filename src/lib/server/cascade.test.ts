import { getTableColumns, getTableName, is, Table } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { matches, type Row } from "../../../tests/helpers/fakeDb";

// Turso enforces no foreign keys, so cascade.ts is the only thing that
// removes a parent's children. The fake database logs every delete and
// update; the tests check the set and the order against the schema's own
// foreign keys, so a child table added without joining the cascade fails here.
const fake = await vi.hoisted(async () => (await import("../../../tests/helpers/fakeDb")).fakeDb());
vi.mock("#lib/server/db/index.js", async () => ({
	db: fake,
	schema: await import("#lib/server/db/schema/index.js"),
}));

const schema = await import("#lib/server/db/schema/index.js");
const {
	deleteAccountRows,
	deleteArtistRows,
	deleteBugReportRows,
	deleteEventRows,
	deleteIdeaRows,
	deleteProjectRows,
	deleteSessionReviewRows,
	deleteSetListRows,
	deleteSongRows,
	deleteUserDocRows,
	deleteUserRows,
} = await import("./cascade");

const tables = (Object.values(schema) as unknown[]).filter((v): v is Table => is(v, Table));

/** Every foreign key pointing at `parent`: the child table's SQL name, the JS key of the column and the declared rule. */
function foreignKeysTo(parent: Table) {
	const out: { table: string; key: string; onDelete: string }[] = [];
	for (const t of tables) {
		const columns = Object.entries(getTableColumns(t));
		for (const fk of getTableConfig(t).foreignKeys) {
			const ref = fk.reference();
			if (getTableName(ref.foreignTable) !== getTableName(parent)) continue;
			const key = columns.find(([, c]) => c === ref.columns[0])?.[0] ?? ref.columns[0].name;
			out.push({ table: getTableName(t), key, onDelete: fk.onDelete ?? "no action" });
		}
	}
	return out;
}

const deletes = () => fake.calls.filter((c) => c.op === "delete").map((c) => c.table);
const updates = () => fake.calls.filter((c) => c.op === "update");
const firstDelete = (table: string) =>
	fake.calls.find((c) => c.op === "delete" && c.table === table);
const position = (table: string) => deletes().indexOf(table);

/**
 * What the cascade owes a parent's children and did not do: a cascade child
 * never deleted; a set-null child neither updated with that column nulled
 * nor deleted (the cascade may remove rows the schema would only detach,
 * like a user's private-note revisions).
 */
function missingFor(parent: Table) {
	const nulled = (table: string, key: string) =>
		updates().some((u) => u.table === table && (u.values as Row | undefined)?.[key] === null);
	return foreignKeysTo(parent)
		.filter(({ table, key, onDelete }) =>
			onDelete === "cascade"
				? !deletes().includes(table)
				: !nulled(table, key) && !deletes().includes(table),
		)
		.map(({ table, key }) => `${table}.${key}`);
}

beforeEach(() => fake.reset());

describe("deleteIdeaRows", () => {
	beforeEach(() =>
		fake.reset({
			idea: [
				{ id: "i1", accountId: "a1" },
				{ id: "i2", accountId: "a1" },
				{ id: "i3", accountId: "a1" },
			],
			recording: [
				{ id: "r1", ideaId: "i1", accountId: "a1" },
				{ id: "r2", ideaId: "i1", accountId: "a1" },
				{ id: "r9", ideaId: "i2", accountId: "a1" },
			],
			recordingStem: [
				{ id: "rs1", recordingId: "r1", accountId: "a1" },
				{ id: "rs9", recordingId: "r9", accountId: "a1" },
			],
			studioRevision: [{ id: "v1", ideaId: "i1", accountId: "a1" }],
			studioSource: [{ id: "src1", ideaId: "i1", accountId: "a1" }],
		}),
	);
	test("the Studio rows and the takes' stems go before the takes, the takes before the idea", async () => {
		await deleteIdeaRows(["i1"]);
		expect(deletes()).toEqual([
			"studio_comment",
			"studio_revision",
			"studio_source",
			"recording_stem",
			"recording",
			"idea",
		]);
		const stems = firstDelete("recording_stem")?.where;
		expect(matches(stems, { recordingId: "r1" })).toBe(true);
		expect(matches(stems, { recordingId: "r2" })).toBe(true);
		expect(matches(stems, { recordingId: "r9" })).toBe(false);
		expect(fake.rows("idea").map((i) => i.id)).toEqual(["i2", "i3"]);
		expect(fake.rows("recording").map((r) => r.id)).toEqual(["r9"]);
		expect(fake.rows("recordingStem").map((r) => r.id)).toEqual(["rs9"]);
		expect(fake.rows("studioRevision")).toEqual([]);
		expect(fake.rows("studioSource")).toEqual([]);
	});
	test("an idea without takes skips the stems' delete; no ids means no queries", async () => {
		await deleteIdeaRows(["i3"]);
		expect(deletes()).toEqual([
			"studio_comment",
			"studio_revision",
			"studio_source",
			"recording",
			"idea",
		]);
		await deleteIdeaRows([]);
		expect(fake.calls.filter((c) => c.op !== "select").length).toBe(5);
		expect(fake.rows("recording").map((r) => r.id)).toEqual(["r1", "r2", "r9"]);
		expect(fake.rows("idea").map((i) => i.id)).toEqual(["i1", "i2"]);
	});
	test("covers every table with a foreign key to idea", async () => {
		await deleteIdeaRows(["i1"]);
		expect(missingFor(schema.idea)).toEqual([]);
	});
});

describe("deleteSongRows", () => {
	beforeEach(() =>
		fake.reset({
			song: [
				{ id: "s1", accountId: "a1", projectId: "p1", title: "One" },
				{ id: "s2", accountId: "a1", projectId: "p1", title: "Two" },
			],
			comment: [
				{ id: "c1", songId: "s1", accountId: "a1", userId: "u1" },
				{ id: "c2", songId: "s2", accountId: "a1", userId: "u1" },
			],
			commentVersion: [
				{ id: "cv1", commentId: "c1" },
				{ id: "cv2", commentId: "c2" },
			],
			aiRequest: [
				{ id: "ai1", songId: "s1" },
				{ id: "ai2", songId: "s2" },
			],
			beat: [{ id: "b1", songId: "s1", accountId: "a1" }],
			slugAlias: [{ id: "al1", targetId: "s1", kind: "song" }],
		}),
	);
	test("children deepest first, the song last; AI requests and beats lose the song rather than going", async () => {
		await deleteSongRows(["s1"]);
		expect(deletes()).toEqual([
			"song_credit",
			"song_doc_version",
			"song_user_note",
			"comment_version",
			"comment",
			"chat_attachment",
			"chat_reaction",
			"chat_message",
			"chat_read",
			"song_mix",
			"share_link",
			"demo",
			"song_pdf",
			"song_notation",
			"stem",
			"song_arrangement",
			"dashboard_pin",
			"slug_alias",
			"song",
		]);
		expect(updates().map((u) => [u.table, u.values])).toEqual([
			["set_list_item", { title: "One" }],
			["set_list_item", { songId: null }],
			["ai_request", { songId: null }],
			["session_recording", { songId: null }],
			["beat", { songId: null }],
		]);
		expect(fake.rows("aiRequest")).toEqual([
			{ id: "ai1", songId: null },
			{ id: "ai2", songId: "s2" },
		]);
		expect(fake.rows("commentVersion")).toEqual([{ id: "cv2", commentId: "c2" }]);
		expect(fake.rows("comment").map((c) => c.id)).toEqual(["c2"]);
		expect(fake.rows("slugAlias")).toEqual([]);
		expect(fake.rows("song").map((s) => s.id)).toEqual(["s2"]);
	});
	test("a set list keeps its row for the song as free text: its custom title, else the song's", async () => {
		fake.reset({
			song: [
				{ id: "s1", accountId: "a1", title: "Song One" },
				{ id: "s3", accountId: "a1", title: "Song Three" },
			],
			setListItem: [
				{ id: "li1", setListId: "l1", songId: "s1", title: "Old Title (acoustic)" },
				{ id: "li2", setListId: "l1", songId: "s2", title: "" },
				{ id: "li3", setListId: "l1", songId: "s1", title: "" },
				{ id: "li4", setListId: "l1", songId: "s3", title: "" },
			],
		});
		await deleteSongRows(["s1", "s3"]);
		expect(fake.rows("setListItem")).toEqual([
			{ id: "li1", setListId: "l1", songId: null, title: "Old Title (acoustic)" },
			{ id: "li2", setListId: "l1", songId: "s2", title: "" },
			{ id: "li3", setListId: "l1", songId: null, title: "Song One" },
			{ id: "li4", setListId: "l1", songId: null, title: "Song Three" },
		]);
		expect(deletes()).not.toContain("set_list_item");
	});
	test("without comments the versions' delete is skipped", async () => {
		fake.reset({ song: [{ id: "s1", accountId: "a1", title: "One" }] });
		await deleteSongRows(["s1"]);
		expect(deletes()).not.toContain("comment_version");
		expect(deletes()).toContain("comment");
	});
	test("the song's dashboard pins go, not a project's or a session's with the same id", async () => {
		fake.reset({
			song: [{ id: "s1", accountId: "a1", title: "One" }],
			dashboardPin: [
				{ userId: "u1", kind: "song", targetId: "s1", accountId: "a1" },
				{ userId: "u2", kind: "song", targetId: "s2", accountId: "a1" },
				{ userId: "u1", kind: "project", targetId: "s1", accountId: "a1" },
				{ userId: "u1", kind: "session", targetId: "s1", accountId: "a1" },
			],
		});
		await deleteSongRows(["s1"]);
		expect(fake.rows("dashboardPin").map((p) => [p.kind, p.targetId].join(":"))).toEqual([
			"song:s2",
			"project:s1",
			"session:s1",
		]);
	});
	test("covers every table with a foreign key to song", async () => {
		await deleteSongRows(["s1"]);
		expect(missingFor(schema.song)).toEqual([]);
	});
});

describe("deleteProjectRows", () => {
	beforeEach(() =>
		fake.reset({
			project: [
				{ id: "p1", accountId: "a1" },
				{ id: "p2", accountId: "a1" },
			],
			song: [
				{ id: "s1", projectId: "p1", accountId: "a1", title: "One" },
				{ id: "s2", projectId: "p2", accountId: "a1", title: "Two" },
			],
		}),
	);
	test("finds the project's songs, cascades them, then the project's own children and the project", async () => {
		await deleteProjectRows(["p1"]);
		expect(fake.calls[0]).toMatchObject({ op: "select", table: "song" });
		expect(matches(fake.calls[0].where, { projectId: "p1" })).toBe(true);
		expect(matches(fake.calls[0].where, { projectId: "p2" })).toBe(false);
		const songDelete = firstDelete("song")?.where;
		expect(matches(songDelete, { id: "s1" })).toBe(true);
		expect(matches(songDelete, { id: "s2" })).toBe(false);
		expect(deletes().slice(position("song") + 1)).toEqual([
			"song_pdf",
			"share_link",
			"project_member",
			"invitation",
			"dashboard_pin",
			"slug_alias",
			"project",
		]);
		expect(fake.rows("project").map((p) => p.id)).toEqual(["p2"]);
		expect(fake.rows("song").map((s) => s.id)).toEqual(["s2"]);
	});
	test("the project's dashboard pins go with it", async () => {
		fake.reset({
			project: [{ id: "p1", accountId: "a1" }],
			dashboardPin: [
				{ userId: "u1", kind: "project", targetId: "p1", accountId: "a1" },
				{ userId: "u1", kind: "project", targetId: "p2", accountId: "a1" },
				{ userId: "u1", kind: "song", targetId: "p1", accountId: "a1" },
			],
		});
		await deleteProjectRows(["p1"]);
		expect(fake.rows("dashboardPin").map((p) => [p.kind, p.targetId].join(":"))).toEqual([
			"project:p2",
			"song:p1",
		]);
	});
	test("covers every table with a foreign key to project", async () => {
		await deleteProjectRows(["p1"]);
		expect(missingFor(schema.project)).toEqual([]);
	});
});

describe("deleteSessionReviewRows", () => {
	test("the sessions' dashboard pins go with their review", async () => {
		fake.reset({
			dashboardPin: [
				{ userId: "u1", kind: "session", targetId: "rs1", accountId: "a1" },
				{ userId: "u1", kind: "session", targetId: "rs2", accountId: "a1" },
				{ userId: "u1", kind: "song", targetId: "rs1", accountId: "a1" },
			],
		});
		await deleteSessionReviewRows(["rs1"], []);
		expect(fake.rows("dashboardPin").map((p) => [p.kind, p.targetId].join(":"))).toEqual([
			"session:rs2",
			"song:rs1",
		]);
	});
	test("the sessions' chat files go before their messages", async () => {
		fake.reset({
			chatAttachment: [
				{ id: "f1", sessionId: "rs1" },
				{ id: "f2", sessionId: "rs2" },
			],
		});
		await deleteSessionReviewRows(["rs1"], []);
		expect(fake.rows("chatAttachment").map((r) => r.id)).toEqual(["f2"]);
		expect(position("chat_attachment")).toBeLessThan(position("session_chat_message"));
	});
	test("a recording alone leaves the session's pins", async () => {
		fake.reset({
			dashboardPin: [{ userId: "u1", kind: "session", targetId: "rs1", accountId: "a1" }],
		});
		await deleteSessionReviewRows([], ["r1"]);
		expect(deletes()).not.toContain("dashboard_pin");
		expect(fake.rows("dashboardPin")).toHaveLength(1);
	});
});

describe("deleteSetListRows", () => {
	beforeEach(() =>
		fake.reset({
			setList: [
				{ id: "l1", accountId: "a1" },
				{ id: "l2", accountId: "a1" },
			],
			setListItem: [
				{ id: "li1", setListId: "l1" },
				{ id: "li2", setListId: "l2" },
			],
			shareLink: [
				{ id: "sh1", setListId: "l1", code: "c1" },
				{ id: "sh2", setListId: "l2", code: "c2" },
				{ id: "sh3", songId: "s1", code: "c3" },
			],
			dashboardPin: [
				{ userId: "u1", kind: "setList", targetId: "l1", accountId: "a1" },
				{ userId: "u1", kind: "setList", targetId: "l2", accountId: "a1" },
				{ userId: "u1", kind: "song", targetId: "l1", accountId: "a1" },
			],
		}),
	);
	test("the rows, the links and the pins go before the set list; other set lists stay", async () => {
		await deleteSetListRows(["l1"]);
		expect(deletes()).toEqual([
			"event_set",
			"set_list_item",
			"share_link",
			"dashboard_pin",
			"set_list",
		]);
		expect(fake.rows("dashboardPin").map((p) => [p.kind, p.targetId].join(":"))).toEqual([
			"setList:l2",
			"song:l1",
		]);
		expect(fake.rows("setList").map((l) => l.id)).toEqual(["l2"]);
		expect(fake.rows("setListItem").map((i) => i.id)).toEqual(["li2"]);
		expect(fake.rows("shareLink").map((l) => l.id)).toEqual(["sh2", "sh3"]);
	});
	test("nothing to delete, no queries", async () => {
		await deleteSetListRows([]);
		expect(fake.calls).toEqual([]);
	});
	test("covers every table with a foreign key to set_list", async () => {
		await deleteSetListRows(["l1"]);
		expect(missingFor(schema.setList)).toEqual([]);
	});
});

describe("deleteSetListRows and events", () => {
	test("the set list's sets on events go; the events and their other sets stay", async () => {
		fake.reset({
			setList: [
				{ id: "l1", accountId: "a1" },
				{ id: "l2", accountId: "a1" },
			],
			event: [{ id: "e1", accountId: "a1" }],
			eventSet: [
				{ id: "es1", eventId: "e1", setListId: "l1" },
				{ id: "es2", eventId: "e1", setListId: "l2" },
				{ id: "es3", eventId: "e1", setListId: "l1" },
			],
		});
		await deleteSetListRows(["l1"]);
		expect(fake.rows("eventSet").map((r) => r.id)).toEqual(["es2"]);
		expect(fake.rows("event").map((r) => r.id)).toEqual(["e1"]);
	});
});

describe("deleteEventRows", () => {
	beforeEach(() =>
		fake.reset({
			event: [
				{ id: "e1", accountId: "a1" },
				{ id: "e2", accountId: "a1" },
			],
			eventSet: [
				{ id: "es1", eventId: "e1", setListId: "l1" },
				{ id: "es2", eventId: "e2", setListId: "l1" },
			],
			setList: [{ id: "l1", accountId: "a1" }],
			recordingSession: [
				{ id: "rs1", accountId: "a1", eventId: "e1" },
				{ id: "rs2", accountId: "a1", eventId: "e2" },
				{ id: "rs3", accountId: "a1", eventId: null },
			],
			eventFile: [
				{ id: "ef1", accountId: "a1", eventId: "e1", kind: "poster" },
				{ id: "ef2", accountId: "a1", eventId: "e2", kind: "photo" },
			],
			eventPayout: [
				{ id: "ep1", accountId: "a1", eventId: "e1", userId: null },
				{ id: "ep2", accountId: "a1", eventId: "e2", userId: null },
			],
		}),
	);
	test("the sets, poster, photos and payouts go and the sessions are untied before the event; the set lists and sessions stay", async () => {
		await deleteEventRows(["e1"]);
		expect(deletes()).toEqual(["event_set", "event_file", "event_payout", "event"]);
		expect(fake.rows("eventFile").map((r) => r.id)).toEqual(["ef2"]);
		expect(fake.rows("eventPayout").map((r) => r.id)).toEqual(["ep2"]);
		expect(updates().map((u) => u.table)).toEqual(["recording_session"]);
		expect(fake.rows("event").map((r) => r.id)).toEqual(["e2"]);
		expect(fake.rows("eventSet").map((r) => r.id)).toEqual(["es2"]);
		expect(fake.rows("setList").map((r) => r.id)).toEqual(["l1"]);
		expect(fake.rows("recordingSession").map((r) => [r.id, r.eventId])).toEqual([
			["rs1", null],
			["rs2", "e2"],
			["rs3", null],
		]);
	});
	test("nothing to delete, no queries", async () => {
		await deleteEventRows([]);
		expect(fake.calls).toEqual([]);
	});
	test("covers every table with a foreign key to event", async () => {
		await deleteEventRows(["e1"]);
		expect(missingFor(schema.event)).toEqual([]);
	});
});

describe("deleteArtistRows, deleteBugReportRows, deleteUserDocRows", () => {
	test("credits and members go before the artist", async () => {
		await deleteArtistRows(["ar1"]);
		expect(deletes()).toEqual(["song_credit", "artist_member", "artist"]);
		expect(missingFor(schema.artist)).toEqual([]);
	});
	test("votes go before the report, versions before the doc", async () => {
		await deleteBugReportRows(["b1"]);
		expect(deletes()).toEqual(["bug_report_vote", "bug_report"]);
		expect(missingFor(schema.bugReport)).toEqual([]);
		fake.reset();
		await deleteUserDocRows(["d1"]);
		expect(deletes()).toEqual(["user_doc_version", "user_doc"]);
		expect(missingFor(schema.userDoc)).toEqual([]);
	});
	test("nothing to delete is no query", async () => {
		await deleteArtistRows([]);
		await deleteBugReportRows([]);
		await deleteUserDocRows([]);
		await deleteProjectRows([]);
		await deleteSongRows([]);
		expect(fake.calls).toEqual([]);
	});
});

describe("deleteAccountRows", () => {
	beforeEach(() =>
		fake.reset({
			account: [{ id: "a1" }, { id: "a2" }],
			project: [
				{ id: "p1", accountId: "a1" },
				{ id: "p2", accountId: "a2" },
			],
			song: [
				{ id: "s1", accountId: "a1", projectId: "p1", title: "One" },
				{ id: "s0", accountId: "a1", projectId: null, title: "Loose" },
			],
			artist: [{ id: "ar1", accountId: "a1" }],
			idea: [{ id: "i1", accountId: "a1" }],
			recording: [
				{ id: "r1", accountId: "a1", ideaId: "i1" },
				{ id: "r0", accountId: "a1", ideaId: null },
			],
			comment: [{ id: "c1", accountId: "a1", songId: "s1" }],
			shortLink: [
				{ id: "sl1", accountId: "a1" },
				{ id: "sl2", accountId: "a2" },
			],
			auditLog: [{ id: "au1", accountId: "a1" }],
			supportRequest: [{ id: "sr1", accountId: "a1" }],
			setList: [
				{ id: "l1", accountId: "a1" },
				{ id: "l2", accountId: "a2" },
			],
			setListItem: [
				{ id: "li1", setListId: "l1" },
				{ id: "li2", setListId: "l2" },
			],
			event: [
				{ id: "e1", accountId: "a1" },
				{ id: "e2", accountId: "a2" },
			],
			eventSet: [
				{ id: "es1", eventId: "e1", setListId: "l1" },
				{ id: "es2", eventId: "e2", setListId: "l2" },
			],
		}),
	);
	test("the account's events go with their sets, before the set lists; another account's stay", async () => {
		await deleteAccountRows("a1");
		expect(fake.rows("event").map((r) => r.id)).toEqual(["e2"]);
		expect(fake.rows("eventSet").map((r) => r.id)).toEqual(["es2"]);
		expect(position("event")).toBeLessThan(position("set_list"));
		expect(position("event")).toBeGreaterThan(position("event_set"));
	});
	test("the account's venue list goes; the shared venues and another account's list stay", async () => {
		fake.reset({
			venue: [{ id: "v1" }],
			accountVenue: [
				{ id: "av1", accountId: "a1", venueId: "v1" },
				{ id: "av2", accountId: "a2", venueId: "v1" },
			],
		});
		await deleteAccountRows("a1");
		expect(fake.rows("accountVenue").map((r) => r.id)).toEqual(["av2"]);
		expect(fake.rows("venue")).toEqual([{ id: "v1" }]);
	});
	test("the account's practice locations go, after its events; another account's stay", async () => {
		fake.reset({
			event: [{ id: "e1", accountId: "a1", locationId: "p1" }],
			practiceLocation: [
				{ id: "p1", accountId: "a1" },
				{ id: "p2", accountId: "a2" },
			],
		});
		await deleteAccountRows("a1");
		expect(fake.rows("practiceLocation").map((r) => r.id)).toEqual(["p2"]);
		expect(position("practice_location")).toBeGreaterThan(position("event"));
	});
	test("the account's contacts go, after its events; another account's stay", async () => {
		fake.reset({
			event: [{ id: "e1", accountId: "a1", promoterContactId: "c1" }],
			contact: [
				{ id: "c1", accountId: "a1" },
				{ id: "c2", accountId: "a2" },
			],
		});
		await deleteAccountRows("a1");
		expect(fake.rows("contact").map((r) => r.id)).toEqual(["c2"]);
		expect(position("contact")).toBeGreaterThan(position("event"));
	});
	test("the account's set lists go with their rows; another account's stay", async () => {
		await deleteAccountRows("a1");
		expect(fake.rows("setList").map((l) => l.id)).toEqual(["l2"]);
		expect(fake.rows("setListItem").map((i) => i.id)).toEqual(["li2"]);
		expect(position("set_list")).toBeGreaterThan(position("set_list_item"));
	});
	test("the account goes last, after its projects, artists, ideas and the songs and takes filed outside them", async () => {
		await deleteAccountRows("a1");
		const d = deletes();
		expect(d.at(-1)).toBe("account");
		expect(d.filter((t) => t === "account")).toHaveLength(1);
		// Projects, artists and ideas cascade before the backstop sweeps; parents after their children.
		expect(position("project")).toBeGreaterThan(position("song"));
		expect(position("idea")).toBeGreaterThan(position("studio_revision"));
		expect(position("idea")).toBeGreaterThan(position("recording"));
		expect(position("recording")).toBeGreaterThan(position("recording_stem"));
		expect(position("artist")).toBeGreaterThan(position("song_credit"));
		expect(position("account_member")).toBeLessThan(position("account"));
		// The song without a project and the take without an idea are swept too.
		expect(fake.rows("song")).toEqual([]);
		expect(fake.rows("recording")).toEqual([]);
		expect(fake.rows("project").map((p) => p.id)).toEqual(["p2"]);
		expect(fake.rows("account").map((a) => a.id)).toEqual(["a2"]);
	});
	test("audit lines, support requests and short links keep their text and lose the account", async () => {
		await deleteAccountRows("a1");
		expect(fake.rows("auditLog")).toEqual([{ id: "au1", accountId: null }]);
		expect(fake.rows("supportRequest")).toEqual([{ id: "sr1", accountId: null }]);
		expect(fake.rows("shortLink")).toEqual([
			{ id: "sl1", accountId: null },
			{ id: "sl2", accountId: "a2" },
		]);
		expect(deletes()).not.toContain("audit_log");
		expect(deletes()).not.toContain("support_request");
		expect(deletes()).not.toContain("short_link");
	});
	test("every pin into the account goes, whoever made it", async () => {
		fake.reset({
			account: [{ id: "a1" }, { id: "a2" }],
			dashboardPin: [
				{ userId: "u1", kind: "session", targetId: "rs1", accountId: "a1" },
				{ userId: "u2", kind: "song", targetId: "s9", accountId: "a2" },
			],
		});
		await deleteAccountRows("a1");
		expect(fake.rows("dashboardPin").map((p) => p.targetId)).toEqual(["s9"]);
	});
	test("the account's chat files go, sent or pending, before its messages; another account's stay", async () => {
		fake.reset({
			account: [{ id: "a1" }, { id: "a2" }],
			chatAttachment: [
				{ id: "f1", accountId: "a1", songId: null, sessionId: null },
				{ id: "f2", accountId: "a2", songId: null, sessionId: null },
			],
		});
		await deleteAccountRows("a1");
		expect(fake.rows("chatAttachment").map((r) => r.id)).toEqual(["f2"]);
		expect(position("chat_attachment")).toBeLessThan(position("session_chat_message"));
	});
	test("covers every table with a foreign key to account", async () => {
		await deleteAccountRows("a1");
		expect(missingFor(schema.account)).toEqual([]);
	});
});

describe("deleteUserRows", () => {
	test("the user's own rows go; what they made for others stays without an author", async () => {
		fake.reset({
			user: [{ id: "u1" }, { id: "u2" }],
			accountMember: [
				{ id: "m1", userId: "u1", accountId: "a1" },
				{ id: "m2", userId: "u2", accountId: "a1" },
			],
			comment: [{ id: "c1", userId: "u1", songId: "s1", accountId: "a1" }],
			commentVersion: [
				{ id: "cv1", commentId: "c1", editedBy: "u1" },
				{ id: "cv2", commentId: "c2", editedBy: "u1" },
			],
			song: [
				{ id: "s1", createdBy: "u1" },
				{ id: "s2", createdBy: "u2" },
			],
			studioRevision: [{ id: "v1", savedBy: "u1" }],
			event: [
				{ id: "e1", createdBy: "u1" },
				{ id: "e2", createdBy: "u2" },
			],
			songDocVersion: [
				{ id: "dv1", userId: "u1", createdBy: "u1" },
				{ id: "dv2", userId: null, createdBy: "u1" },
			],
		});
		await deleteUserRows("u1");
		expect(deletes().at(-1)).toBe("user");
		expect(fake.rows("user")).toEqual([{ id: "u2" }]);
		expect(fake.rows("accountMember")).toEqual([{ id: "m2", userId: "u2", accountId: "a1" }]);
		expect(fake.rows("comment")).toEqual([]);
		// Their comment's revisions went with it; a revision they edited on someone else's comment stays, unattributed.
		expect(fake.rows("commentVersion")).toEqual([{ id: "cv2", commentId: "c2", editedBy: null }]);
		expect(fake.rows("song")).toEqual([
			{ id: "s1", createdBy: null },
			{ id: "s2", createdBy: "u2" },
		]);
		expect(fake.rows("studioRevision")).toEqual([{ id: "v1", savedBy: null }]);
		expect(fake.rows("event")).toEqual([
			{ id: "e1", createdBy: null },
			{ id: "e2", createdBy: "u2" },
		]);
		// Private-note revisions go; shared-document revisions keep the text and lose the author.
		expect(fake.rows("songDocVersion")).toEqual([{ id: "dv2", userId: null, createdBy: null }]);
	});
	test("the venues they added or corrected stay without an author", async () => {
		fake.reset({
			user: [{ id: "u1" }, { id: "u2" }],
			venue: [
				{ id: "v1", createdBy: "u1", updatedBy: "u2" },
				{ id: "v2", createdBy: "u2", updatedBy: "u1" },
			],
		});
		await deleteUserRows("u1");
		expect(fake.rows("venue")).toEqual([
			{ id: "v1", createdBy: null, updatedBy: "u2" },
			{ id: "v2", createdBy: "u2", updatedBy: null },
		]);
	});
	test("the practice locations they added stay without an author", async () => {
		fake.reset({
			user: [{ id: "u1" }, { id: "u2" }],
			practiceLocation: [
				{ id: "p1", createdBy: "u1" },
				{ id: "p2", createdBy: "u2" },
			],
		});
		await deleteUserRows("u1");
		expect(fake.rows("practiceLocation")).toEqual([
			{ id: "p1", createdBy: null },
			{ id: "p2", createdBy: "u2" },
		]);
	});
	test("the contacts they added stay without an author", async () => {
		fake.reset({
			user: [{ id: "u1" }, { id: "u2" }],
			contact: [
				{ id: "c1", createdBy: "u1" },
				{ id: "c2", createdBy: "u2" },
			],
		});
		await deleteUserRows("u1");
		expect(fake.rows("contact")).toEqual([
			{ id: "c1", createdBy: null },
			{ id: "c2", createdBy: "u2" },
		]);
	});
	test("the user's dashboard pins go, nobody else's", async () => {
		fake.reset({
			user: [{ id: "u1" }, { id: "u2" }],
			dashboardPin: [
				{ userId: "u1", kind: "song", targetId: "s1", accountId: "a1" },
				{ userId: "u2", kind: "song", targetId: "s1", accountId: "a1" },
			],
		});
		await deleteUserRows("u1");
		expect(fake.rows("dashboardPin").map((p) => p.userId)).toEqual(["u2"]);
	});
	test('the files on their messages and their unsent ones go; a file on another\'s message stays (docs/chat.md, "Attachments")', async () => {
		fake.reset({
			user: [{ id: "u1" }, { id: "u2" }],
			chatMessage: [
				{ id: "m1", userId: "u1", songId: "s1" },
				{ id: "m2", userId: "u2", songId: "s1" },
			],
			sessionChatMessage: [{ id: "sm1", userId: "u1", sessionId: "x1" }],
			chatAttachment: [
				{ id: "f1", messageId: "m1", sessionMessageId: null, uploadedBy: "u1" },
				{ id: "f2", messageId: null, sessionMessageId: "sm1", uploadedBy: "u1" },
				{ id: "f3", messageId: null, sessionMessageId: null, uploadedBy: "u1" },
				{ id: "f4", messageId: "m2", sessionMessageId: null, uploadedBy: "u2" },
			],
		});
		await deleteUserRows("u1");
		expect(fake.rows("chatAttachment").map((r) => r.id)).toEqual(["f4"]);
		expect(position("chat_attachment")).toBeLessThan(position("chat_message"));
		expect(position("chat_attachment")).toBeLessThan(position("session_chat_message"));
	});
	test("every cascade foreign key to user is deleted and every set-null one is nulled", async () => {
		await deleteUserRows("u1");
		// Derived from the schema: a new column referencing user that the cascade forgets lands here.
		expect(missingFor(schema.user)).toEqual([]);
	});
});
