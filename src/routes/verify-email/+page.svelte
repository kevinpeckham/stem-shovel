<script lang="ts">
	import { pageTitle } from "#lib/utils/pageTitle.js";
	import { page } from "$app/state";

	let { data } = $props();
	let verified = $derived(page.url.searchParams.get("verified") === "1");
	let problem = $derived(page.url.searchParams.get("error"));
</script>

<svelte:head>
	<title>{pageTitle("Verify email")}</title>
</svelte:head>

<main class="page-x-padding main-y-padding min-h-screen">
	<header class="max-w-article mb-8">
		<h1 class="app-page-heading mb-5">
			{problem ? "That link did not work" : verified ? "Email verified" : "Verify your email"}
		</h1>
	</header>
	<section class="max-w-sm surface px-5 py-4 text-15px">
		{#if problem}
			<p>
				{problem === "token_expired" || problem === "invalid_token"
					? "The verification link has expired or was already used."
					: "Something went wrong verifying the address."}
				Sign in to get a fresh link.
			</p>
			<a class="mt-3 inline-block button-accent" href="/sign-in">Sign in</a>
		{:else if verified}
			<p>
				Your address is confirmed{data.user ? ` and you are signed in as ${data.user.name}` : ""}.
			</p>
			<a class="mt-3 inline-block button-accent" href={data.home}>Continue</a>
		{:else}
			<p>
				Open the link we emailed you to confirm your address. Signing in sends a new one if it has
				expired.
			</p>
			<a class="mt-3 inline-block button-accent" href="/sign-in">Sign in</a>
		{/if}
	</section>
</main>
