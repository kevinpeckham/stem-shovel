/** The latest of some dates, skipping the missing ones; null when there is none. */
export function latestDate(...dates: (Date | null | undefined)[]): Date | null {
	return dates.reduce<Date | null>((max, d) => (d && (!max || d > max) ? d : max), null);
}
