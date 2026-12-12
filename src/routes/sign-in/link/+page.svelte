<script lang="ts">
	import { useSignInLink } from "#lib/remote/auth.remote.js";
	import { pageTitle } from "#lib/utils/pageTitle.js";
</script>

<svelte:head>
	<title>{pageTitle("Sign in")}</title>
</svelte:head>

<!-- Where an emailed sign-in link lands (docs/auth.md, "Sign-in links"): the button spends the link, so a mail scanner
     that opens it first does not. -->
<main class="page-x-padding main-y-padding min-h-screen">
	<header class="max-w-article">
		<h1 class="app-page-heading mb-5">Sign in</h1>
		<p class="app-page-subheading">One more step: press the button to finish signing in.</p>
	</header>
	<form class="max-w-sm mt-8" {...useSignInLink}>
		<button class="button-accent">Sign in to Stem Shovel</button>
	</form>
</main>
