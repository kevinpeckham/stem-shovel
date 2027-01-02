<script lang="ts">
	import MonthBars from "#lib/components/MonthBars.svelte";
	import { ACTIVE_DAYS, NEW_DAYS } from "#lib/constants/activity.js";
	import { pageTitle } from "#lib/utils/pageTitle.js";

	let { data } = $props();

	const sections = $derived([
		{
			title: "Accounts",
			href: "/admin/accounts",
			chart: "New accounts per month",
			...data.accounts,
		},
		{ title: "Users", href: "/admin/users", chart: "New users per month", ...data.users },
	]);
	/** The line beside the total: "3 new in the last 30 days · 60% activated". */
	const facts = (s: (typeof sections)[number]) =>
		[
			`${s.added} new in the last 30 days`,
			s.activationRate !== null && `${percent(s.activationRate)} activated`,
			s.suspended > 0 && `${s.suspended} suspended`,
		]
			.filter(Boolean)
			.join(" · ");
	const percent = (share: number) => `${Math.round(share * 100)}%`;
</script>

<svelte:head>
	<title>{pageTitle("Analytics · Admin")}</title>
</svelte:head>

<h1 class="app-page-heading mb-8">Analytics</h1>

<div class="grid gap-10">
	{#each sections as s (s.title)}
		<section aria-label={s.title}>
			<h2 class="heading-2">{s.title}</h2>
			<div class="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
				<a class="text-40px font-700 leading-none hover:text-accent" href={s.href}>{s.total}</a>
				<span class="text-15px text-dim">{facts(s)}</span>
			</div>
			<ul class="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
				{#each s.groups as g (g.value)}
					<li>
						<a
							class="surface block px-4 py-3 hover:border-accent"
							href="{s.href}?activity={g.value}"
						>
							<span class="block text-13px text-dim">{g.label}</span>
							<span class="text-24px font-700">{g.count}</span>
							{#if s.total}
								<span class="ml-1 text-13px text-dim">{percent(g.count / s.total)}</span>
							{/if}
						</a>
					</li>
				{/each}
			</ul>
			<div class="surface p-4">
				<MonthBars months={s.signUps} label={s.chart} />
			</div>
		</section>
	{/each}

	<section aria-label="What the groups mean" class="text-15px">
		<h2 class="heading-2">What the groups mean</h2>
		<dl class="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
			<dt class="font-700">Active</dt>
			<dd class="text-dim">
				Activated, and used in the last {ACTIVE_DAYS} days. An account is used when any member is.
			</dd>
			<dt class="font-700">New</dt>
			<dd class="text-dim">Signed up in the last {NEW_DAYS} days and not activated yet.</dd>
			<dt class="font-700">Dormant</dt>
			<dd class="text-dim">Activated, but not used for {ACTIVE_DAYS} days or more.</dd>
			<dt class="font-700">Never activated</dt>
			<dd class="text-dim">Signed up more than {NEW_DAYS} days ago and never activated.</dd>
			<dt class="font-700">Activated</dt>
			<dd class="text-dim">
				An account with any saved work: a project, song, recording, idea, beat, show, set list and
				so on. A user who made something, or came back a day or more after signing up. The
				percentage leaves out sign-ups from the last {NEW_DAYS} days.
			</dd>
		</dl>
	</section>
</div>
