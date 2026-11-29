import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { callRoute } from "../../../../../tests/helpers/fakeApiEvent";
import { asSignedOut, httpError } from "../../../../../tests/helpers/fakeRequestEvent";

/**
 * The report triage's read-only endpoint (docs/security.md "Report
 * triage"): only the configured token opens it, a short or unset one keeps
 * it closed, every refusal is the plain not-found, and the answer carries
 * the reports without anyone's name or address.
 */
const TOKEN = "k".repeat(40);
const h = vi.hoisted(() => ({
	env: {} as Record<string, string | undefined>,
	listTriageReports: vi.fn(),
}));
vi.mock("varlock/env", () => ({ ENV: h.env, initVarlockEnv: () => {} }));
vi.mock("#lib/server/data.js", () => ({ listTriageReports: h.listTriageReports }));

const { GET } = await import("./+server");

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
