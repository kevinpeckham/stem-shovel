import { timingSafeEqual } from "node:crypto";

/**
 * True only when `expected` is configured (at least `minLength` characters)
 * and `provided` equals it exactly, compared in constant time; an unset,
 * empty or short `expected` turns the check off (fail closed). The way
 * src/lib/server/previewAuth.ts compares its token. Never logs either value.
 */
export function tokenMatches(
	provided: string | null | undefined,
	expected: string | null | undefined,
	minLength = 32,
): boolean {
	if (typeof expected !== "string" || expected.length < minLength) return false;
	if (typeof provided !== "string" || provided.length === 0) return false;
	const a = Buffer.from(provided, "utf8");
	const b = Buffer.from(expected, "utf8");
	if (a.length !== b.length) return false;
	try {
		return timingSafeEqual(a, b);
	} catch {
		return false;
	}
}
