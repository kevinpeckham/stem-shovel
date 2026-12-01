import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { callRoute, jsonPost } from "../../../../../tests/helpers/fakeApiEvent";
import { asSignedOut, httpError } from "../../../../../tests/helpers/fakeRequestEvent";

/**
 * The report triage's read endpoint (docs/security.md "Report
 * triage"): only the configured token opens it, a short or unset one keeps
 * it closed, every refusal is the plain not-found, and the answer carries
 * the reports without anyone's name or address.
 */
const TOKEN = "k".repeat(40);
/** The write half's own token: another secret, so the read token cannot write. */
const WRITE_TOKEN = "w".repeat(40);
const h = vi.hoisted(() => ({
	env: {} as Record<string, string | undefined>,
	listTriageReports: vi.fn(),
	closeBugReportByTriage: vi.fn(),
}));
vi.mock("varlock/env", () => ({ ENV: h.env, initVarlockEnv: () => {} }));
vi.mock("#lib/server/data.js", () => ({
	listTriageReports: h.listTriageReports,
	closeBugReportByTriage: h.closeBugReportByTriage,
}));

const { GET, POST } = await import("./+server");

const report = (id: string, kind: "bug" | "feature") => ({
	id,
	kind,
	status: "open",
	priority: null,
	title: "Playback stops",
	body: "After a minute.",
	pageUrl: "https://www.stemshovel.com/x",
	userAgent: "Mozilla/5.0",
	flags: "",
	response: "",
	score: 0,
	createdAt: 1,
	approvedAt: kind === "feature" ? 2 : null,
});

const get = (token?: string) =>
	callRoute(
		GET,
		asSignedOut(),
		new Request("http://localhost/api/triage/reports", {
			headers: token === undefined ? {} : { "x-triage-token": token },
		}),
	);

beforeEach(() => {
	vi.resetAllMocks();
	for (const k of Object.keys(h.env)) delete h.env[k];
	h.env.TRIAGE_READ_TOKEN = TOKEN;
	h.env.TRIAGE_WRITE_TOKEN = WRITE_TOKEN;
	h.listTriageReports.mockResolvedValue({
		generatedAt: 5,
		bugs: [report("bugAAAA001", "bug")],
		features: [report("featAAAA01", "feature")],
	});
});

describe("GET /api/triage/reports", () => {
	it("the right token gets the scan, uncached", async () => {
		const res = await get(TOKEN);
		expect(res.status).toBe(200);
		expect(res.headers.get("cache-control")).toBe("no-store");
		const body = await res.json();
		expect(body.generatedAt).toBe(5);
		expect(body.bugs.map((r: { id: string }) => r.id)).toEqual(["bugAAAA001"]);
		expect(body.features.map((r: { id: string }) => r.id)).toEqual(["featAAAA01"]);
		expect(h.listTriageReports).toHaveBeenCalledTimes(1);
	});
	it("no name, email or user id appears in the body, even if the data layer slipped one in", async () => {
		h.listTriageReports.mockResolvedValue({
			generatedAt: 5,
			bugs: [
				{
					...report("bugAAAA001", "bug"),
					userId: "u1",
					contactEmail: "a@example.com",
					reporter: { name: "A", email: "a@example.com" },
				},
			],
			features: [],
		});
		const text = await (await get(TOKEN)).text();
		expect(text).not.toMatch(/email|"name"|userId|reporter|example\.com/i);
	});
	it("a wrong token is the plain not-found, and the data is never read", async () => {
		await expect(get(`${TOKEN.slice(1)}x`)).rejects.toMatchObject(httpError(404));
		await expect(get("nope")).rejects.toMatchObject(httpError(404));
		expect(h.listTriageReports).not.toHaveBeenCalled();
	});
	it("a missing token is the plain not-found", async () => {
		await expect(get()).rejects.toMatchObject(httpError(404));
		await expect(get("")).rejects.toMatchObject(httpError(404));
		expect(h.listTriageReports).not.toHaveBeenCalled();
	});
	it("a short configured token keeps the route closed, even to that token", async () => {
		h.env.TRIAGE_READ_TOKEN = "short-token";
		await expect(get("short-token")).rejects.toMatchObject(httpError(404));
		h.env.TRIAGE_READ_TOKEN = "x".repeat(31);
		await expect(get("x".repeat(31))).rejects.toMatchObject(httpError(404));
		expect(h.listTriageReports).not.toHaveBeenCalled();
	});
	it("an unset or empty configured token keeps the route closed", async () => {
		delete h.env.TRIAGE_READ_TOKEN;
		await expect(get(TOKEN)).rejects.toMatchObject(httpError(404));
		h.env.TRIAGE_READ_TOKEN = "";
		await expect(get("")).rejects.toMatchObject(httpError(404));
		expect(h.listTriageReports).not.toHaveBeenCalled();
	});
});

/**
 * A token of its own, TRIAGE_WRITE_TOKEN, closes an open bug report
 * (Kevin, 2026-12-01), and that is all it writes: one report by id to
 * `complete` or `closed`. It cannot reopen, answer, delete or touch a
 * feature request (the data layer's rule), and a refusal for the token is
 * the same plain not-found. The read token does not write and the write
 * token does not read.
 */
const ID = "bugAAAA001";
const post = (body: unknown, token: string | null = WRITE_TOKEN) => {
	const request = jsonPost("/api/triage/reports", body);
	if (token !== null) request.headers.set("x-triage-token", token);
	return callRoute(POST, asSignedOut(), request);
};

describe("POST /api/triage/reports", () => {
	beforeEach(() => h.closeBugReportByTriage.mockResolvedValue(true));

	it("the right token closes an open bug report as complete or closed, and says so uncached", async () => {
		const res = await post({ id: ID, status: "complete" });
		expect(res.status).toBe(200);
		expect(res.headers.get("cache-control")).toBe("no-store");
		expect(await res.json()).toEqual({ id: ID, status: "complete" });
		expect(h.closeBugReportByTriage).toHaveBeenCalledWith(ID, "complete");
		await post({ id: ID, status: "closed" });
		expect(h.closeBugReportByTriage).toHaveBeenLastCalledWith(ID, "closed");
	});
	it("a report that is not an open bug report is a conflict, said plainly to the token's holder", async () => {
		h.closeBugReportByTriage.mockResolvedValue(false);
		await expect(post({ id: ID, status: "complete" })).rejects.toMatchObject(httpError(409));
	});
	it("it cannot reopen, and anything but an id and one of the two statuses is refused before the data is touched", async () => {
		for (const body of [
			{ id: ID, status: "open" },
			{ id: ID },
			{ id: "-rf", status: "closed" },
			{ id: `${ID}'; drop`, status: "closed" },
			{ status: "closed" },
			"not json",
			[],
		])
			await expect(post(body)).rejects.toMatchObject(httpError(400));
		expect(h.closeBugReportByTriage).not.toHaveBeenCalled();
	});
	it("a wrong, missing or short-configured token is the plain not-found, and nothing is written", async () => {
		await expect(post({ id: ID, status: "closed" }, "nope")).rejects.toMatchObject(httpError(404));
		await expect(post({ id: ID, status: "closed" }, null)).rejects.toMatchObject(httpError(404));
		h.env.TRIAGE_WRITE_TOKEN = "short-token";
		await expect(post({ id: ID, status: "closed" }, "short-token")).rejects.toMatchObject(
			httpError(404),
		);
		delete h.env.TRIAGE_WRITE_TOKEN;
		await expect(post({ id: ID, status: "closed" })).rejects.toMatchObject(httpError(404));
		expect(h.closeBugReportByTriage).not.toHaveBeenCalled();
	});
	it("the read token does not write, the write token does not read, and a stage with only the read token cannot be written to", async () => {
		await expect(post({ id: ID, status: "closed" }, TOKEN)).rejects.toMatchObject(httpError(404));
		await expect(get(WRITE_TOKEN)).rejects.toMatchObject(httpError(404));
		delete h.env.TRIAGE_WRITE_TOKEN;
		await expect(post({ id: ID, status: "closed" }, TOKEN)).rejects.toMatchObject(httpError(404));
		expect(h.closeBugReportByTriage).not.toHaveBeenCalled();
		expect(h.listTriageReports).not.toHaveBeenCalled();
	});
});
