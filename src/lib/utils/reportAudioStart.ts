/**
 * Tells Sentry that an audio engine could not start (the multitrack
 * recorder, the looper): a worklet's file refused or unreachable, most
 * often (FINDINGS.md, 2026-12-16: the firewall answered 429 for one).
 * The engines catch the failure to put themselves back and to show their
 * own message, so without this nothing would reach Sentry and a firewall
 * that keeps refusing the files would go unseen. One issue for all of them
 * (the fingerprint), a warning, tagged with the engine. The error's text
 * names a static file at most, never an account or a song. The import is
 * lazy so tests and SSR never load Sentry.
 */
export async function reportAudioStart(error: unknown, engine: "studio" | "looper"): Promise<void> {
	try {
		const Sentry = await import("#lib/utils/sentryBrowser.js");
		Sentry.captureMessage("An audio engine could not start", {
			level: "warning",
			fingerprint: ["audio-start-failed"],
			tags: { "audio.engine": engine },
			extra: { error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) },
		});
	} catch {
		// no Sentry here
	}
}
