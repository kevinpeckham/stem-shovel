/**
 * A stem's instrument and player as one line beside its name ("Bass guitar
 * · Kevin"), either alone when only one is given, empty when neither is
 * (or the stem has no row).
 */
export function stemDetailsLine(
	stem: { instrument?: string | null; player?: string | null } | null | undefined,
): string {
	return [stem?.instrument, stem?.player]
		.map((part) => part?.trim() ?? "")
		.filter(Boolean)
		.join(" · ");
}
