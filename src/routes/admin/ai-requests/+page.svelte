<script lang="ts">
	import { pageTitle } from "#lib/utils/pageTitle.js";
	import { formatDate } from "#lib/utils/formatDate.js";
	import ListControls from "#lib/components/ListControls.svelte";
	import { createListView } from "#lib/state/listView.svelte.js";
	import { pageQuery } from "#lib/utils/pageQuery.js";
	import type { ListViewConfig } from "#lib/utils/applyListView.js";
	import type { PageData } from "./$types";

	let { data } = $props();

	type AiRequest = PageData["aiRequests"][number];
	/** The kinds of call among the ones loaded, for the Kind filter. */
	const kinds = $derived([...new Set(data.aiRequests.map((r) => r.kind))].sort());
	/** The list's search, sorts and filters (components/ListControls.svelte): it opens newest first, as the server sends it. */
	const config = $derived<ListViewConfig<AiRequest>>({
		text: (r) => [r.kind, r.model, r.song?.title, r.user?.name, r.error, r.prompt, r.response],
		sorts: [
			{ id: "newest", label: "Newest" },
			{ id: "oldest", label: "Oldest", value: (r) => r.createdAt },
			{ id: "slowest", label: "Slowest", value: (r) => r.durationMs, dir: "desc" },
			{
				id: "tokens",
				label: "Most tokens",
				value: (r) => (r.inputTokens === null ? null : r.inputTokens + (r.outputTokens ?? 0)),
				dir: "desc",
			},
		],
		filters: [
			{
				id: "kind",
				label: "Kind",
				options: kinds.map((kind) => ({ value: kind, label: kind })),
				test: (r, value) => r.kind === value,
			},
			{
				id: "result",
				label: "Result",
				options: [
					{ value: "ok", label: "Answered" },
					{ value: "failed", label: "Failed" },
				],
				test: (r, value) => !r.error === (value === "ok"),
			},
		],
	});
	const view = createListView(
		() => config,
		() => data.aiRequests,
		pageQuery(),
	);
</script>

<svelte:head>
	<title>{pageTitle("AI requests · Admin")}</title>
</svelte:head>

<section>
	<h1 class="app-page-heading">AI requests</h1>
	<p class="mt-2 mb-8 text-sm opacity-90">
		The last 50 calls to the model (the text sent, the reply, whether it parsed, time and tokens).
		The audio itself is not kept. The search and the filters look through these 50.
	</p>
	{#if data.aiRequests.length === 0}
		<p class="mt-2 text-dim">None yet.</p>
	{:else}
		<ListControls
			{view}
			label="Search AI requests"
			placeholder="Search by kind, song, person or text"
			noun={["call", "calls"]}
		/>
		<ul class="surface divide-y divide-white/10 text-15px {view.rows.length === 0 ? 'hidden' : ''}">
			{#each view.rows as r (r.id)}
				<li class="px-5 py-3">
					<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
						<span>
							<span class="font-600">{r.kind}</span>
							<span class="text-dim">· {r.model}</span>
							{#if r.song}
								·
								<a
									class="link-dim"
									href="/{r.song.project.account.slug}/projects/{r.song.project.slug}/{r.song.slug}"
								>
									{r.song.title}
								</a>
							{/if}
						</span>
						<span class="text-13px text-dim">
							{r.user?.name ?? "someone"} · {formatDate(r.createdAt)} ·
							{(r.durationMs / 1000).toFixed(1)} s{#if r.inputTokens !== null}
								· {r.inputTokens} in / {r.outputTokens ?? 0} out
							{/if}
							{#if r.error}
								· <span class="text-red-400">{r.error}</span>
							{/if}
						</span>
					</div>
					{#if r.parsed}
						<p class="mt-1 font-mono text-12px opacity-90">{JSON.stringify(r.parsed)}</p>
					{/if}
					<details class="mt-1 text-12px">
						<summary class="cursor-pointer text-dim">Prompt and reply</summary>
						<pre class="mt-1 whitespace-pre-wrap rounded bg-black/20 p-2 opacity-90">{
							r.prompt
						}</pre>
						<pre class="mt-1 whitespace-pre-wrap rounded bg-black/20 p-2 opacity-90">{
							r.response || "(no reply)"
						}</pre>
					</details>
				</li>
			{/each}
		</ul>
	{/if}
</section>
