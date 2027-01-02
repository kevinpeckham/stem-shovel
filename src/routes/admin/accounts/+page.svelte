<script lang="ts">
	import { pageTitle } from "#lib/utils/pageTitle.js";
	import ActivityLine from "#lib/components/ActivityLine.svelte";
	import { ACTIVITY_GROUPS } from "#lib/constants/activity.js";
	import PlanBadge from "#lib/components/PlanBadge.svelte";
	import { manageAccount, setStorageLimit } from "#lib/remote/admin.remote.js";
	import { accountLimits } from "#lib/utils/accountLimits.js";
	import { formatBytes } from "#lib/utils/formatBytes.js";
	import { formatDate } from "#lib/utils/formatDate.js";
	import { activityGroupText } from "#lib/utils/activityGroupText.js";
	import { notify } from "#lib/state/notifications.svelte.js";
	import ListControls from "#lib/components/ListControls.svelte";
	import { createListView } from "#lib/state/listView.svelte.js";
	import { pageQuery } from "#lib/utils/pageQuery.js";
	import type { ListViewConfig } from "#lib/utils/applyListView.js";
	import type { PageData } from "./$types";

	let { data } = $props();

	type Account = PageData["accounts"][number];
	/** The list's search, sorts and filters (components/ListControls.svelte): it opens by name, as the server sends it. */
	const config: ListViewConfig<Account> = {
		text: (a) => [a.name, a.slug, ...a.members.flatMap((m) => [m.name, m.email])],
		sorts: [
			{ id: "name", label: "Name" },
			{ id: "newest", label: "Newest", value: (a) => a.createdAt, dir: "desc" },
			{ id: "oldest", label: "Oldest", value: (a) => a.createdAt },
			{ id: "last-active", label: "Last active", value: (a) => a.lastActiveAt, dir: "desc" },
			{ id: "storage", label: "Most storage", value: (a) => a.bytes, dir: "desc" },
			{ id: "songs", label: "Most songs", value: (a) => a.songs, dir: "desc" },
			{ id: "members", label: "Most members", value: (a) => a.members.length, dir: "desc" },
		],
		filters: [
			{
				id: "activity",
				label: "Activity",
				options: ACTIVITY_GROUPS,
				test: (a, value) => a.activity === value,
			},
			{
				id: "status",
				label: "Access",
				options: [
					{ value: "active", label: "Allowed" },
					{ value: "suspended", label: "Suspended" },
				],
				test: (a, value) => a.status === value,
			},
			{
				id: "founder",
				label: "Founder",
				options: [
					{ value: "yes", label: "Founders" },
					{ value: "no", label: "Others" },
				],
				test: (a, value) => a.isFounder === (value === "yes"),
			},
		],
	};
	const view = createListView(
		() => config,
		() => data.accounts,
		pageQuery(),
	);
</script>

<svelte:head>
	<title>{pageTitle("Accounts · Admin")}</title>
</svelte:head>

<section>
	<h1 class="app-page-heading mb-3">Accounts</h1>
	<ActivityLine rows={data.accounts} noun={["account", "accounts"]} />
	<ListControls
		{view}
		label="Search accounts"
		placeholder="Search by name or member"
		noun={["account", "accounts"]}
	/>
	<ul class="surface divide-y divide-white/10 text-15px {view.rows.length === 0 ? 'hidden' : ''}">
		{#each view.rows as a (a.id)}
			{@const act = manageAccount.for(a.id)}
			{@const storage = setStorageLimit.for(a.id)}
			{@const limits = accountLimits(a)}
			<li class="px-5 py-3 {a.status === 'active' ? '' : 'opacity-60'}">
				<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
					<span class="flex items-center gap-2">
						<a class="link-dim" href="/{a.slug}/projects">{a.name}</a>
						<PlanBadge plan={a.plan} lifetimeFree={a.lifetimeFree} isFounder={a.isFounder} />
						{#if a.canViewDashboard}
							<a
								class="link text-13px"
								href="/dashboard?account={a.slug}"
								title="This account's dashboard, as its acting owner"
							>
								Dashboard
							</a>
						{/if}
					</span>
					<span class="flex flex-wrap items-center gap-x-4 gap-y-1">
						<span class="text-13px text-dim">
							{a.songs}
							{a.songs === 1 ? "song" : "songs"} · {formatBytes(a.bytes)}{limits.storageBytes ===
							null
								? " of no limit"
								: ` of ${formatBytes(limits.storageBytes)}`}
							· {a.members.length}{limits.members === null ? "" : ` of ${limits.members}`} seats ·
							since {formatDate(a.createdAt)} · {activityGroupText(a)}{#if a.status !== "active"}
								· <span class="uppercase tracking-wider">{a.status}</span>
							{/if}
						</span>
						<form
							class="flex items-center gap-3 text-13px"
							{...act.enhance(async ({ submit }) => {
								const action = act.fields.action.value();
								if (
									action === "delete" &&
									!confirm(
										`Delete the account ${a.name} with its ${a.songs} ${a.songs === 1 ? "song" : "songs"} and every file (${formatBytes(a.bytes)})? Members keep their users. This cannot be undone.`,
									)
								)
									return;
								await submit();
								if (act.result?.action) {
									notify(
										act.result.action === "delete"
											? `${a.name} deleted`
											: act.result.action === "suspend"
												? `${a.name} suspended`
												: act.result.action === "founder"
													? `${a.name} is a founder account`
													: act.result.action === "unfounder"
														? `${a.name} is no longer a founder account`
														: `${a.name} reactivated`,
									);
								}
							})}
						>
							<input {...act.fields.id.as("hidden", a.id)} />
							{#if data.superAdmin}
								<button
									class="link-dim"
									disabled={!!act.pending}
									title={
										a.isFounder
											? "Revoke founder status"
											: "Founder: never charged, unlimited data, every feature"
									}
									{...act.fields.action.as("submit", a.isFounder ? "unfounder" : "founder")}
								>
									{a.isFounder ? "Revoke founder" : "Make founder"}
								</button>
							{/if}
							<button
								class="link-dim"
								disabled={!!act.pending}
								{...act.fields.action.as(
									"submit",
									a.status === "active" ? "suspend" : "reactivate",
								)}
							>
								{a.status === "active" ? "Suspend" : "Reactivate"}
							</button>
							<button
								class="text-red-400 hover:underline"
								disabled={!!act.pending}
								{...act.fields.action.as("submit", "delete")}
							>
								Delete
							</button>
						</form>
					</span>
				</div>
				<p class="mt-1 text-13px text-dim">
					{#each a.members as m, i (m.email)}
						{i > 0 ? " · " : ""}{m.name} ({m.role})
					{/each}
				</p>
				{#if !a.isFounder}
					<form
						class="mt-1 flex flex-wrap items-center gap-2 text-13px"
						{...storage.enhance(async ({ submit }) => {
							await submit();
							const issue = storage.fields.allIssues()?.[0];
							if (issue) notify(issue.message, { kind: "error" });
							else if (storage.result)
								notify(
									storage.result.gigabytes === null
										? `${a.name}: storage limit back to the plan's`
										: `${a.name}: storage limit ${storage.result.gigabytes} GB`,
								);
						})}
					>
						<input {...storage.fields.id.as("hidden", a.id)} />
						<label class="flex items-center gap-2">
							<span class="text-dim">Storage limit (GB, blank = plan)</span>
							<input
								class="field w-24 py-0.5 text-13px tabular-nums"
								type="number"
								min="0"
								step="1"
								{...storage.fields.gigabytes.as(
									"text",
									a.storageLimitBytes === null
										? ""
										: String(Math.round(a.storageLimitBytes / 1024 ** 3)),
								)}
							/>
						</label>
						<button class="link-dim" disabled={!!storage.pending}>Save</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
</section>
