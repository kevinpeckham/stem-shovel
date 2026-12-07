/**
 * What to tell someone whose browser refused to play a demo, or null when
 * there is nothing to say. A demo plays as it was uploaded until the jobs
 * function has made its MP3 copy (docs/uploads-and-blob.md, "Demo
 * recordings"), and a browser may not read that file: Chrome and Firefox
 * an ALAC Voice Memo, any of them an AIFF or a CAF. `play()` then rejects
 * with a `NotSupportedError`, which is the only rejection worth a word: an
 * `AbortError` is another demo or a pause taking over, a `NotAllowedError`
 * the browser's own autoplay rule. Without a copy the refusal is expected
 * and passes (the song page refreshes itself until the copy is there); a
 * copy that will not play is an error.
 */
export function demoPlayRefusal(
	error: unknown,
	hasCopy: boolean,
): { message: string; kind: "info" | "error" } | null {
	if ((error as { name?: unknown } | null | undefined)?.name !== "NotSupportedError") return null;
	return hasCopy
		? { message: "This browser could not play this demo.", kind: "error" }
		: {
				message:
					"This browser can't play this demo as it was uploaded. Its MP3 copy plays everywhere and is usually ready within a minute: try again then.",
				kind: "info",
			};
}
