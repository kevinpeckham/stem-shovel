import { beforeEach, expect, test } from "vite-plus/test";
import { callsTo, fake, reset } from "../../../tests/helpers/fakeDataLayer";

const { noteActivity } = await import("./noteActivity");

const at = (minute: number) => new Date(Date.UTC(2027, 0, 2, 12, minute));
const settle = () => new Promise((r) => setTimeout(r));
beforeEach(() => reset());

test("writes the stamp, then not again within the hour", async () => {
	reset({ user: [{ id: "u1", lastActiveAt: null }] });
	noteActivity("u1", at(0));
	noteActivity("u1", at(59));
	await settle();
	expect(callsTo("update", "user")).toHaveLength(1);
	noteActivity("u1", at(61));
	await settle();
	expect(fake.rows("user")[0].lastActiveAt).toEqual(at(61));
});

test("leaves a stamp another instance wrote within the hour", async () => {
	reset({ user: [{ id: "u2", lastActiveAt: at(10) }] });
	noteActivity("u2", at(20));
	await settle();
	expect(fake.rows("user")[0].lastActiveAt).toEqual(at(10));
});
