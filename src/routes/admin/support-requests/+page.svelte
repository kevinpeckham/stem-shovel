<script lang="ts">
	import { pageTitle } from "#lib/utils/pageTitle.js";
	import { deleteSupportRequest, setSupportStatus } from "#lib/remote/support.remote.js";
	import { formatDate } from "#lib/utils/formatDate.js";
	import { notify } from "#lib/state/notifications.svelte.js";
	import ListControls from "#lib/components/ListControls.svelte";
	import { createListView } from "#lib/state/listView.svelte.js";
	import { pageQuery } from "#lib/utils/pageQuery.js";
	import type { ListViewConfig } from "#lib/utils/applyListView.js";
	import type { PageData } from "./$types";

	let { data } = $props();

	type Request = PageData["requests"][number];
	/** The list's search, sorts and filters (components/ListControls.svelte): it opens as the server sends it, open ones first. */
	const config: ListViewConfig<Request> = {
		text: (r) => [
			r.email,
			r.sender?.name,
			r.account?.name,
			r.account?.slug,
			r.message,
			r.ipAddress,
		],
		sorts: [
			{ id: "status", label: "Open first" },
			{ id: "newest", label: "Newest", value: (r) => r.createdAt, dir: "desc" },
			{ id: "oldest", label: "Oldest", value: (r) => r.createdAt },
		],
		filters: [
			{
				id: "status",
				label: "Status",
				options: [
					{ value: "open", label: "Open" },
					{ value: "closed", label: "Closed" },
				],
				test: (r, value) => r.status === value,
			},
			{
				id: "from",
				label: "From",
				options: [
					{ value: "signed-in", label: "Members" },
					{ value: "challenge", label: "Visitors" },
				],
				test: (r, value) => r.verifiedBy === value,
			},
		],
	};
	const view = createListView(
		() => config,
		() => data.requests,
		pageQuery(),
	);
</script>

<svelte:head>
	<title>{pageTitle("Support requests · Admin")}</title>
</svelte:head>

<section>
	<h1 class="app-page-heading">Support requests</h1>
	<p class="mt-2 mb-8 text-sm opacity-90">
		What people sent from /support, newest first, open ones before closed. "challenge" means a
		visitor proved the email by picking their account out of the line-up; "signed-in" means a
		member.
	</p>
	{#if data.requests.length === 0}
		<p class="text-dim">None yet.</p>
	{:else}
		<ListControls
			{view}
			label="Search support requests"
			placeholder="Search by email, account or message"
			noun={["request", "requests"]}
		/>
		<ul class="surface divide-y divide-white/10 text-15px {view.rows.length === 0 ? 'hidden' : ''}">
			{#each view.rows as r (r.id)}
				{@const toggle = setSupportStatus.for(r.id)}
				{@const remove = deleteSupportRequest.for(r.id)}
				<li class="px-5 py-3 {r.status === 'closed' ? 'opacity-50' : ''}">
					<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
						<span class="font-600">
							<a class="link-dim" href="mailto:{r.email}">{r.email}</a>
							{#if r.sender?.name}<span class="text-dim">· {r.sender.name}</span>{/if}
						</span>
						<span class="text-13px text-dim">
							{#if r.account}
								<a class="link-dim" href="/{r.account.slug}/projects">{r.account.name}</a> ·
							{/if}
							{r.verifiedBy} · {formatDate(r.createdAt)}
							{#if r.status === "closed"}
								· <span class="uppercase tracking-wider">closed</span>
							{/if}
						</span>
					</div>
					<p class="mt-1 whitespace-pre-wrap text-sm">{r.message}</p>
					<div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-13px text-dim">
						{#if r.userAgent}
							<span class="truncate max-w-full" title={r.userAgent}>{r.userAgent}</span>
						{/if}
						{#if r.ipAddress}<span>{r.ipAddress}</span>{/if}
						<form
							{...toggle.enhance(async ({ submit }) => {
								await submit();
								if (toggle.result?.status) notify(`Request ${toggle.result.status}`);
							})}
						>
							<input {...toggle.fields.id.as("hidden", r.id)} />
							<input
								{...toggle.fields.status.as("hidden", r.status === "open" ? "closed" : "open")}
							/>
							<button class="link-dim" disabled={!!toggle.pending}>
								{r.status === "open" ? "Close" : "Reopen"}
							</button>
						</form>
						<form
							{...remove.enhance(async ({ submit }) => {
								if (!confirm(`Delete the request from ${r.email}?`)) return;
								await submit();
								if (remove.result?.deleted) notify("Request deleted");
							})}
						>
							<input {...remove.fields.id.as("hidden", r.id)} />
							<button class="text-red-400 hover:underline" disabled={!!remove.pending}
								>Delete</button
							>
						</form>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>
