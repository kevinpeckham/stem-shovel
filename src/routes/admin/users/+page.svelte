<script lang="ts">
	import { pageTitle } from "#lib/utils/pageTitle.js";
	import ActivityLine from "#lib/components/ActivityLine.svelte";
	import { ACTIVITY_GROUPS } from "#lib/constants/activity.js";
	import { manageUser } from "#lib/remote/admin.remote.js";
	import { notify } from "#lib/state/notifications.svelte.js";
	import { formatDate } from "#lib/utils/formatDate.js";
	import { activityGroupText } from "#lib/utils/activityGroupText.js";
	import ListControls from "#lib/components/ListControls.svelte";
	import { createListView } from "#lib/state/listView.svelte.js";
	import { pageQuery } from "#lib/utils/pageQuery.js";
	import type { ListViewConfig } from "#lib/utils/applyListView.js";
	import type { PageData } from "./$types";

	let { data } = $props();

	type User = PageData["users"][number];
	/** The list's search, sorts and filters (components/ListControls.svelte): it opens by name, as the server sends it. */
	const config: ListViewConfig<User> = {
		text: (u) => [u.name, u.email, ...u.memberships.flatMap((m) => [m.account, m.slug])],
		sorts: [
			{ id: "name", label: "Name" },
			{ id: "newest", label: "Newest", value: (u) => u.createdAt, dir: "desc" },
			{ id: "oldest", label: "Oldest", value: (u) => u.createdAt },
			{ id: "last-active", label: "Last active", value: (u) => u.lastActiveAt, dir: "desc" },
			{ id: "sign-in", label: "Last sign-in", value: (u) => u.lastSignInAt, dir: "desc" },
		],
		filters: [
			{
				id: "activity",
				label: "Activity",
				options: ACTIVITY_GROUPS,
				test: (u, value) => u.activity === value,
			},
			{
				id: "status",
				label: "Access",
				options: [
					{ value: "active", label: "Allowed" },
					{ value: "suspended", label: "Suspended" },
				],
				test: (u, value) => u.isActive === (value === "active"),
			},
			{
				id: "email",
				label: "Email",
				options: [
					{ value: "verified", label: "Verified" },
					{ value: "unverified", label: "Unverified" },
				],
				test: (u, value) => u.emailVerified === (value === "verified"),
			},
			{
				id: "role",
				label: "Role",
				options: [
					{ value: "admin", label: "Admins" },
					{ value: "owner", label: "Owners" },
					{ value: "none", label: "No account" },
				],
				test: (u, value) =>
					value === "admin"
						? u.isSystemAdmin || u.isSuperAdmin === true
						: value === "owner"
							? u.memberships.some((m) => m.role === "owner")
							: u.memberships.length === 0,
			},
		],
	};
	const view = createListView(
		() => config,
		() => data.users,
		pageQuery(),
	);
</script>

<svelte:head>
	<title>{pageTitle("Users · Admin")}</title>
</svelte:head>

<section>
	<h1 class="app-page-heading mb-3">Users</h1>
	<ActivityLine rows={data.users} noun={["user", "users"]} />
	<ListControls
		{view}
		label="Search users"
		placeholder="Search by name, email or account"
		noun={["user", "users"]}
	/>
	<ul class="surface divide-y divide-white/10 text-15px {view.rows.length === 0 ? 'hidden' : ''}">
		{#each view.rows as u (u.id)}
			{@const act = manageUser.for(u.id)}
			{@const founderAct = manageUser.for(`founder:${u.id}`)}
			{@const owned = u.memberships.filter((m) => m.role === "owner")}
			{@const founder = owned.length > 0 && owned.every((m) => m.isFounder)}
			<li
				class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3 {u.isActive
					? ''
					: 'opacity-60'}"
			>
				<span>
					<a class="link-dim" href="/admin/users/{u.id}">{u.name}</a>
					<span class="text-dim">· {u.email}</span>
					<span class="block text-13px text-dim">
						{#if u.memberships.length === 0}
							no accounts
						{:else}
							{#each u.memberships as m, i (m.slug)}
								{i > 0 ? " · " : ""}{m.role} of
								<a class="link-dim" href="/{m.slug}/projects">{m.account}</a>
							{/each}
						{/if}
					</span>
				</span>
				<span class="flex flex-wrap items-center gap-x-4 gap-y-1">
					<span class="text-13px uppercase tracking-wider text-dim">
						{founder ? "founder · " : ""}{u.isSuperAdmin ? "super admin · " : ""}{u.isSystemAdmin
							? "system admin · "
							: ""}{u.emailVerified ? "verified" : "unverified"}{u.isActive ? "" : " · suspended"} ·
						2FA {u.twoFactorEnabled ? "on" : "off"} ·
						{u.lastSignInAt ? `signed in ${formatDate(u.lastSignInAt)}` : "never signed in"} ·
						{activityGroupText(u)}
					</span>
					{#if data.superAdmin && owned.length > 0}
						<!-- Founder is an account flag; this sets it on every account the user owns. -->
						<form
							class="flex items-center text-13px"
							{...founderAct.enhance(async ({ submit }) => {
								await submit();
								if (founderAct.result?.action) {
									const n = founderAct.result.accounts ?? 0;
									notify(
										`${u.name}: ${founderAct.result.action === "founder" ? "founder" : "no longer founder"} on ${n} ${n === 1 ? "account" : "accounts"}`,
									);
								}
							})}
						>
							<input {...founderAct.fields.id.as("hidden", u.id)} />
							<button
								class="link-dim"
								disabled={!!founderAct.pending}
								title={
									founder
										? "Revoke founder status on every account this user owns"
										: "Founder on every account this user owns: never charged, unlimited data, every feature"
								}
								{...founderAct.fields.action.as("submit", founder ? "unfounder" : "founder")}
							>
								{founder ? "Revoke founder" : "Make founder"}
							</button>
						</form>
					{/if}
					{#if u.id !== data.me}
						<form
							class="flex items-center gap-3 text-13px"
							{...act.enhance(async ({ submit }) => {
								const action = act.fields.action.value();
								if (
									action === "delete" &&
									!confirm(
										`Delete ${u.name} (${u.email})? Their sign-in, memberships and comments go too. Accounts they alone belonged to are removed only when empty.`,
									)
								)
									return;
								await submit();
								if (act.result?.action) {
									const n = act.result.accountsRemoved;
									notify(
										act.result.action === "delete"
											? `${u.name} deleted${n ? ` with ${n} empty ${n === 1 ? "account" : "accounts"}` : ""}`
											: act.result.action === "suspend"
												? `${u.name} suspended`
												: `${u.name} reactivated`,
									);
								}
							})}
						>
							<input {...act.fields.id.as("hidden", u.id)} />
							<button
								class="link-dim"
								disabled={!!act.pending}
								{...act.fields.action.as("submit", u.isActive ? "suspend" : "reactivate")}
							>
								{u.isActive ? "Suspend" : "Reactivate"}
							</button>
							<button
								class="text-red-400 hover:underline"
								disabled={!!act.pending}
								{...act.fields.action.as("submit", "delete")}
							>
								Delete
							</button>
						</form>
					{/if}
				</span>
			</li>
		{/each}
	</ul>
</section>
