<script lang="ts">
	import DashboardAccount from "#lib/components/DashboardAccount.svelte";
	import DashboardConversations from "#lib/components/DashboardConversations.svelte";
	import DashboardIdeas from "#lib/components/DashboardIdeas.svelte";
	import DashboardInvitations from "#lib/components/DashboardInvitations.svelte";
	import DashboardNew from "#lib/components/DashboardNew.svelte";
	import DashboardNudges from "#lib/components/DashboardNudges.svelte";
	import DashboardPending from "#lib/components/DashboardPending.svelte";
	import DashboardStart from "#lib/components/DashboardStart.svelte";
	import DashboardUpcoming from "#lib/components/DashboardUpcoming.svelte";
	import DashboardViewing from "#lib/components/DashboardViewing.svelte";
	import DashboardWidget from "#lib/components/DashboardWidget.svelte";
	import InfoTip from "#lib/components/InfoTip.svelte";
	import { DASHBOARD_INSTRUMENTS } from "#lib/constants/dashboardLinks.js";
	import { dashboardMore } from "#lib/utils/dashboardMore.js";
	import { dashboardTools } from "#lib/utils/dashboardTools.js";
	import { onboardingSteps, showOnboarding } from "#lib/utils/onboardingSteps.js";
	import { pageTitle } from "#lib/utils/pageTitle.js";
	import { removeActivityItem, setPin } from "#lib/remote/dashboard.remote.js";
	import { invalidateAll } from "$app/navigation";
	import { notify } from "#lib/state/notifications.svelte.js";
	import { errorMessage } from "#lib/utils/errorMessage.js";
	import type { DashboardEntry } from "#lib/constants/dashboardLinks.js";
	import { SvelteSet } from "svelte/reactivity";

	let { data } = $props();

	/** Each account with its checklist, shown in place of its lists while it holds nothing. */
	let accounts = $derived(
		data.accounts.map((a) => {
			const counts = { ...a.counts, ideas: data.ideas.length + data.loops.length };
			const steps = onboardingSteps(counts, a.slug);
			return { ...a, steps, onboarding: showOnboarding(steps, counts) };
		}),
	);
	/** The Session Recorder, Account settings and the sections' calls to action go to the current account (the root layout's), when there is one; to the one account shown when the dashboard is narrowed to it; to the viewed user's first account when a super admin views their dashboard. */
	let current = $derived(
		accounts.length === 0
			? null
			: data.viewing?.kind === "account"
				? data.viewing.slug
				: data.viewing?.kind === "user"
					? accounts[0].slug
					: data.currentSlug,
	);
	/** A path inside the current account, or the accounts page when there is none to go to. */
	const at = (path: string) => (current ? `/${current}${path}` : "/accounts");
	let tools = $derived(dashboardTools(current));
	let more = $derived(dashboardMore(current));

	// svelte-ignore state_referenced_locally
	/** The Pinned section as it stands: the loader's pins, then each toggle moves an entry in or out without a reload. */
	let pinned = $state<DashboardEntry[]>(data.pinned);
	let pins = $derived(new SvelteSet(pinned.map((p) => `${p.pin!.kind}:${p.pin!.id}`)));
	/** Viewing another user's dashboard: the pins are theirs, so no pin buttons (the Pinned section still lists them). */
	/** The Record and All links of the ideas, loops and multitracks open the viewer's own tools: none on another user's dashboard. */
	const TOOL_LINKS = {
		ideas: {
			action: { label: "Record an idea", href: "/idea-recorder" },
			all: { label: "All ideas", href: "/idea-recorder" },
		},
		multitracks: {
			action: { label: "Record a multitrack", href: "/multitrack-recorder" },
			all: { label: "All multitracks", href: "/multitrack-recorder" },
		},
		loops: {
			action: { label: "Record a loop", href: "/looper" },
			all: { label: "All loops", href: "/looper" },
		},
	};
	let toolLinks = $derived(
		data.viewing?.kind === "user" ? { ideas: {}, multitracks: {}, loops: {} } : TOOL_LINKS,
	);
	let pinProps = $derived(data.viewing?.kind === "user" ? {} : { pins, onpin: togglePin });
	async function togglePin(entry: DashboardEntry, on: boolean) {
		if (!entry.pin) return;
		const { kind, id } = entry.pin;
		try {
			await setPin({ kind, id, pinned: on });
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
			return;
		}
		pinned = on
			? [
					{ ...entry, id: `pin:${kind}:${id}`, meta: pinMeta(entry) },
					...pinned.filter((p) => p.pin!.id !== id || p.pin!.kind !== kind),
				]
			: pinned.filter((p) => p.pin!.id !== id || p.pin!.kind !== kind);
		notify(on ? "Pinned to your dashboard" : "Unpinned");
	}
	/** A super admin removes their acting work from the band's account (the Activity row's Remove), once confirmed. */
	async function removeActing(entry: DashboardEntry) {
		if (!entry.acting) return;
		if (!confirm(`Remove this ${entry.acting.noun} from the band's account? This deletes it.`))
			return;
		try {
			await removeActivityItem({ id: entry.acting.id });
		} catch (e) {
			notify(errorMessage(e), { kind: "error" });
			return;
		}
		await invalidateAll();
		notify("Removed");
	}
	const PIN_KIND_LABEL = {
		song: "Song",
		project: "Project",
		session: "Session",
		setList: "Set list",
	} as const;
	/** A freshly pinned entry's line: its kind and, with several accounts, its account. */
	const pinMeta = (entry: DashboardEntry) =>
		[
			PIN_KIND_LABEL[entry.pin!.kind],
			accounts.length > 1 ? accounts.find((a) => a.slug === entry.account)?.name : "",
		]
			.filter(Boolean)
			.join(" · ");
</script>

<svelte:head>
	<title>{pageTitle("User Dashboard")}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="page">
	<h1 class="app-page-heading">User Dashboard</h1>
	{#if data.viewing}
		<DashboardViewing viewing={data.viewing} />
	{/if}
	<!-- Above the grid: an invitation is waiting on the person, so it comes before everything on a phone and on a wide screen alike. -->
	<DashboardInvitations invitations={data.invitations} />

	<!-- Three grid children: Latest, the content, the widgets. One column on a phone in that order, so what is new comes first; from lg the content takes the left column over two rows and Latest sits above the widgets on the right. The rows are auto then 1fr: the content's height goes to the second row alone, so the widgets sit right under Latest instead of halfway down (the spanning column would otherwise be shared into both rows). -->
	<div
		class="grid gap-8 lg-gap-x-12 xl-gap-x-16 2xl-gap-x-20 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] lg:gap-y-6 lg:items-start"
	>
		<aside aria-label="Latest" class="grid gap-6 lg:col-start-2 lg:row-start-1">
			<!-- Upcoming first (Kevin, 2026-10-28): what is on the calendar beats the digest, which can run long. -->
			<DashboardUpcoming
				events={data.upcoming}
				accounts={data.accounts}
				today={data.today}
				feed={data.viewing?.kind !== "user"}
			/>
			<DashboardNew digest={data.digest} />
			<DashboardConversations chats={data.chats} comments={data.comments} />
			<DashboardPending items={data.pending} />
			<DashboardNudges items={data.nudges} />
		</aside>
		<div class="grid min-w-0 gap-8 lg:col-start-1 lg:row-start-1 lg:row-span-2">
			{#if accounts.length === 0}
				<DashboardStart />
			{:else}
				<section class="grid gap-3" aria-labelledby="dashboard-accounts">
					<h2 class="marketing-topic-heading mb-0 flex items-center gap-2" id="dashboard-accounts">
						Your Accounts
						<InfoTip
							text="An account is a band or a group with its own projects, songs, sessions and members. You can belong to several, and the tile shows your role in each."
							label="About Your Accounts"
							class="text-16px"
						/>
					</h2>
					<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
						{#each accounts as account (account.slug)}
							<DashboardAccount {account} />
						{/each}
					</div>
				</section>
				{#if pinned.length > 0}
					<DashboardIdeas
						id="dashboard-pinned"
						heading="Pinned"
						accounts={data.accounts}
						tip="What you pinned to your dashboard with the pin button on a project, song, session or set list row. Pins are yours alone."
						ideas={pinned}
						empty="Nothing pinned."
						search="Search pinned"
						{...pinProps}
					/>
				{/if}
				<DashboardIdeas
					id="dashboard-activity"
					heading="Activity"
					accounts={data.accounts}
					tip="What happened in your accounts over the last seven days: stems, demos, mixes and recordings added, charts and lyrics edited, chat messages and comments posted, songs and projects created."
					ideas={data.activity}
					empty="Nothing in the last seven days."
					search="Search activity"
					since={data.seenAt}
					onremove={removeActing}
				/>
				<DashboardIdeas
					id="dashboard-projects"
					heading="Your Projects"
					accounts={data.accounts}
					tip="A project is a collection of songs: an album, a set, or a batch of works in progress. Every song lives in one project."
					ideas={data.projects}
					empty="No projects yet."
					action={{ label: "Create a project", href: at("/projects") }}
					all={{ label: "All projects", href: "/projects" }}
					search="Search projects"
					since={data.seenAt}
					{...pinProps}
				/>
				<DashboardIdeas
					id="dashboard-songs"
					heading="Your Songs"
					accounts={data.accounts}
					tip="A song holds its stems (the separate tracks), demos, lyrics, charts and notes, and moves through the writing, arranging, mixing and finished stages."
					ideas={data.songs}
					empty="No songs yet."
					action={{ label: "Your projects", href: at("/projects") }}
					all={{ label: "All songs", href: "/songs" }}
					search="Search songs"
					since={data.seenAt}
					{...pinProps}
				/>
				<DashboardIdeas
					id="dashboard-sessions"
					heading="Your Sessions"
					accounts={data.accounts}
					tip="Sessions are live recordings of shows or practices, captured with the Session Recorder."
					ideas={data.sessions}
					empty="No sessions yet."
					action={{ label: "Record a session", href: at("/sessions/record") }}
					all={{ label: "All sessions", href: "/sessions" }}
					search="Search sessions"
					since={data.seenAt}
					{...pinProps}
				/>
				<DashboardIdeas
					id="dashboard-shows"
					heading="Your Shows"
					accounts={data.accounts}
					tip="Your shows, the next one first, then the ones played: each with its day, time and place, and the set lists attached. Add and edit them on the account's Shows page."
					ideas={data.shows}
					empty="No shows yet."
					action={{ label: "Add a show", href: at("/shows") }}
					all={{ label: "All shows", href: at("/shows") }}
					search="Search shows"
				/>
				<DashboardIdeas
					id="dashboard-set-lists"
					heading="Your Set Lists"
					accounts={data.accounts}
					tip="A set list is what you are going to play, in order: songs from your catalog or lines of your own, with a note per row and a show view for the stage."
					ideas={data.setLists}
					empty="No set lists yet."
					action={{ label: "Write a set list", href: at("/set-lists") }}
					all={{ label: "All set lists", href: at("/set-lists") }}
					search="Search set lists"
					since={data.seenAt}
					{...pinProps}
				/>
			{/if}
			<!-- A person's own, not an account's: left out on a super admin's acting view of an account, where the person would be the admin. -->
			{#if data.personal}
				<DashboardIdeas
					id="dashboard-ideas"
					{...toolLinks.ideas}
					heading="Your Ideas"
					tip="Ideas are quick recordings from the Lark Idea Recorder: a riff, a melody or a verse caught before it is a song. They are yours, not an account's."
					ideas={data.ideas}
					empty="No ideas yet."
					search="Search ideas"
				/>
				<DashboardIdeas
					id="dashboard-multitracks"
					{...toolLinks.multitracks}
					heading="Your Multitrack Recordings"
					tip="Multitrack recordings are made in the Dawn Multitrack Studio, each instrument on its own track, ready to mix."
					ideas={data.multitracks}
					empty="No multitrack recordings yet."
					search="Search multitracks"
				/>
				<DashboardIdeas
					id="dashboard-loops"
					{...toolLinks.loops}
					heading="Your Loops"
					tip="Loops are recordings from the Whirl Looper: layers played over a repeating stretch of bars."
					ideas={data.loops}
					empty="No loops yet."
					search="Search loops"
				/>
			{/if}
		</div>

		<aside aria-label="Dashboard sidebar" class="grid gap-6 lg:col-start-2 lg:row-start-2">
			<DashboardWidget heading="Tools" items={tools} />
			<DashboardWidget heading="Instruments" items={DASHBOARD_INSTRUMENTS} />
			<DashboardWidget heading="More" items={more} />
		</aside>
	</div>
</main>
