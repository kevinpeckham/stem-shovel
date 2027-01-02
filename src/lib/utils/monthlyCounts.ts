/** One month of a count: its first day as "YYYY-MM", and how many fell in it. */
export interface MonthCount {
	month: string;
	count: number;
}

/** How many of `dates` fell in each of the last `months` calendar months (UTC), oldest first, the current month last; empty months are 0. */
export function monthlyCounts(dates: readonly Date[], now: Date, months = 12): MonthCount[] {
	const counts = new Map<string, number>();
	for (const d of dates) {
		const key = d.toISOString().slice(0, 7);
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	return Array.from({ length: months }, (_, i) => {
		const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1 - i), 1));
		const month = first.toISOString().slice(0, 7);
		return { month, count: counts.get(month) ?? 0 };
	});
}
