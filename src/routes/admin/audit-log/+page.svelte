<script lang="ts">
	import { pageTitle } from "#lib/utils/pageTitle.js";
	import { formatDate } from "#lib/utils/formatDate.js";
	import { auditActorName } from "#lib/utils/auditActorName.js";

	let { data } = $props();
</script>

<svelte:head>
	<title>{pageTitle("Audit log · Admin")}</title>
</svelte:head>

<section>
	<h1 class="app-page-heading">Audit log</h1>
	<p class="mt-2 mb-8 text-sm opacity-90">
		Every request a super admin made inside an account they do not belong to, every view of another
		user's dashboard, and every bug report the report triage closed (latest 50). Super admins are
		made with
		<code>bun run db:super-admin</code>.
	</p>
	{#if data.auditLog.length === 0}
		<p class="mt-2 text-dim">Nothing yet.</p>
	{:else}
		<ul class="mt-3 surface divide-y divide-white/10 text-13px">
			{#each data.auditLog as a (a.id)}
				<li class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-2">
					<span>
						<span class="font-600">{auditActorName(a)}</span>
						{#if a.account}
							in <a class="link-dim" href="/{a.account.slug}/projects">{a.account.name}</a>
						{:else if a.accountId}
							in a deleted account
						{/if}
						<span class="ml-2 font-mono opacity-80">{a.action}</span>
					</span>
					<span class="text-dim">{formatDate(a.createdAt)}</span>
				</li>
			{/each}
		</ul>
	{/if}
</section>
