<script lang="ts">
	import type { MonthCount } from "#lib/utils/monthlyCounts.js";

	/** A count per month as bars from one baseline, each with its number above it and its month below (the admin's sign-ups). The current month, still filling, is outlined. */
	interface Props {
		months: readonly MonthCount[];
		/** What the bars count ("New accounts per month"). */
		label: string;
	}
	let { months, label }: Props = $props();

	const max = $derived(Math.max(1, ...months.map((m) => m.count)));
	const name = (month: string, style: "short" | "long") =>
		new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
			month: style,
			timeZone: "UTC",
			...(style === "long" ? { year: "numeric" } : {}),
		});
</script>

<figure>
	<figcaption class="mb-3 text-13px text-dim">{label}</figcaption>
	<ol class="flex">
		{#each months as m, i (m.month)}
			{@const current = i === months.length - 1}
			<li
				class="flex min-w-0 flex-1 flex-col items-center"
				title="{name(m.month, 'long')}{current ? ' so far' : ''}: {m.count}"
			>
				<div
					class="flex h-32 w-full flex-col items-center justify-end border-b border-white/20 px-1"
				>
					<span class="text-12px tabular-nums {m.count ? '' : 'text-dim'}">{m.count}</span>
					{#if m.count}
						<div
							class="w-full max-w-6 rounded-t {current
								? 'border border-b-0 border-accent bg-accent/25'
								: 'bg-accent'}"
							style:height="{(m.count / max) * 80}%"
						></div>
					{/if}
				</div>
				<span class="mt-1 text-11px text-dim">{name(m.month, "short")}</span>
			</li>
		{/each}
	</ol>
</figure>
