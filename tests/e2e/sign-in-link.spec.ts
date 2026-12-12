import { expect, test } from "./fixtures";

/**
 * Emailed sign-in links (docs/auth.md, "Sign-in links"), as far as a
 * browser can go without an inbox: asking for one, and what a link that
 * cannot sign anyone in does. The address asked for belongs to nobody, so
 * no mail is sent. Each test opens its own signed-out browser.
 */
const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYzAbCdEf";

test("the sign-in page emails a sign-in link, and says the same whoever asks", async ({
	browser,
}) => {
	const context = await browser.newContext({ ignoreHTTPSErrors: true });
	const guest = await context.newPage();
	const base = test.info().project.use.baseURL;
	// Idle first, as `open` waits: a click before the page hydrates does nothing.
	await guest.goto(`${base}/sign-in?next=%2Fsongs`, { waitUntil: "networkidle" });
	const ask = guest.getByRole("button", { name: "Email me a sign-in link" });
	await expect(ask).toBeVisible();
	// No password needed, only the address.
	const address = `nobody-${Date.now()}@example.com`;
	await guest.getByLabel("Email").fill(address);
	const sent = guest.waitForRequest((r) => r.url().includes("/api/auth/sign-in/magic-link"));
	await ask.click();
	expect(JSON.parse((await sent).postData() ?? "{}")).toMatchObject({
		email: address,
		callbackURL: "/songs",
	});
	await expect(
		guest.getByText(`If ${address} has an account, a sign-in link is on its way.`),
	).toBeVisible();
	await expect(guest.getByText("It works once and expires in 15 minutes.")).toBeVisible();
	await expect(guest.getByLabel("Password")).toHaveCount(0);
	// And back to the form.
	await guest.getByRole("button", { name: "Back to sign in" }).click();
	await expect(guest.getByLabel("Password")).toBeVisible();
	await context.close();
});

test("asking with no address asks for one and sends nothing", async ({ browser }) => {
	const context = await browser.newContext({ ignoreHTTPSErrors: true });
	const guest = await context.newPage();
	const base = test.info().project.use.baseURL;
	let asked = false;
	guest.on("request", (r) => {
		if (r.url().includes("/api/auth/sign-in/magic-link")) asked = true;
	});
	await guest.goto(`${base}/sign-in`, { waitUntil: "networkidle" });
	await guest.getByRole("button", { name: "Email me a sign-in link" }).click();
	await expect(guest.getByText("Enter your email address first.")).toBeVisible();
	expect(asked).toBe(false);
	await context.close();
});

test("a link's landing page keeps the token out of the address, and a spent link says so on the sign-in page", async ({
	browser,
}) => {
	const context = await browser.newContext({ ignoreHTTPSErrors: true });
	const guest = await context.newPage();
	const base = test.info().project.use.baseURL;
	// A token nobody was sent: the landing takes it all the same, and only the button finds out.
	await guest.goto(`${base}/sign-in/link?token=${TOKEN}&next=%2Fsongs`, {
		waitUntil: "networkidle",
	});
	await expect(guest).toHaveURL(`${base}/sign-in/link`);
	const cookie = (await context.cookies()).find((c) => c.name === "sign_in_link");
	expect(cookie?.httpOnly).toBe(true);
	await guest.getByRole("button", { name: "Sign in to Stem Shovel" }).click();
	// Better Auth adds its own reason to the address it sends a refused link back to.
	await expect(guest).toHaveURL(`${base}/sign-in?link=expired&error=INVALID_TOKEN`);
	await expect(
		guest.getByText("That sign-in link has expired or was already used. Ask for a new one below."),
	).toBeVisible();
	expect((await context.cookies()).some((c) => c.name === "sign_in_link")).toBe(false);
	// With no link in hand, the landing page is the sign-in page.
	await guest.goto(`${base}/sign-in/link`);
	await expect(guest).toHaveURL(`${base}/sign-in?link=expired`);
	await context.close();
});
