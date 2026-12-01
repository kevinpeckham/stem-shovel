import { describe, expect, test, vi } from "vite-plus/test";
import { closeTriageReport } from "./closeTriageReport";

const TOKEN = "t".repeat(40);
const answer = (status: number) => new Response(status === 200 ? "{}" : "", { status });
const call = (fetched: typeof fetch, over: Record<string, unknown> = {}) =>
	closeTriageReport({
		base: "https://www.stemshovel.com/some/page",
		id: "bugAAAA001",
		status: "complete",
		token: TOKEN,
		headers: { "x-smoketest-token": "s" },
		fetch: fetched,
		...over,
	});

describe("closeTriageReport", () => {
	test("posts the id and the status to the stage's own origin with the token, and never follows a redirect", async () => {
		const fetched = vi.fn<typeof fetch>(async () => answer(200));
		expect(await call(fetched)).toEqual({ ok: true });
		const [url, init] = fetched.mock.calls[0]!;
		expect((url as URL).href).toBe("https://www.stemshovel.com/api/triage/reports");
		expect(init).toMatchObject({
			method: "POST",
			redirect: "manual",
			body: JSON.stringify({ id: "bugAAAA001", status: "complete" }),
		});
		expect(init?.headers).toMatchObject({
			"x-triage-token": TOKEN,
			"content-type": "application/json",
			"x-smoketest-token": "s",
		});
	});
	test("a refusal says what it means, and never the token", async () => {
		const said = async (status: number) => {
			const r = await call(vi.fn<typeof fetch>(async () => answer(status)));
			return r.ok ? "" : r.error;
		};
		expect(await said(409)).toMatch(/not an open bug report/);
		expect(await said(404)).toMatch(/TRIAGE_WRITE_TOKEN/);
		expect(await said(400)).toMatch(/400/);
		expect(await said(302)).toMatch(/302/);
		for (const status of [409, 404, 400, 302]) expect(await said(status)).not.toContain(TOKEN);
	});
	test("a failed request, a missing token, a bad base or a bad id is an error, with nothing sent for the last three", async () => {
		const down = vi.fn<typeof fetch>(async () => {
			throw new Error("getaddrinfo ENOTFOUND");
		});
		expect(await call(down)).toEqual({ ok: false, error: expect.stringMatching(/ENOTFOUND/) });
		const fetched = vi.fn<typeof fetch>(async () => answer(200));
		expect(await call(fetched, { token: "" })).toEqual({
			ok: false,
			error: expect.stringMatching(/TRIAGE_WRITE_TOKEN is not set/),
		});
		expect((await call(fetched, { base: "not a url" })).ok).toBe(false);
		expect((await call(fetched, { id: "--force" })).ok).toBe(false);
		expect(fetched).not.toHaveBeenCalled();
	});
});
