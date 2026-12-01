import { updated } from "$app/state";

/**
 * The new-version notice's state (NewVersionNotice.svelte, docs/environment.md
 * "A new release reaches every tab"), shared by the notice, the stack that
 * raises it (Notifications.svelte) and the client hook, which marks an
 * in-page import a deploy retired (hooks.client.ts, STEM-SHOVEL-1C). It shows
 * once SvelteKit knows a newer release is out and the member has not
 * dismissed it; a dismissed notice comes back when the tab is come back to,
 * and when part of the page fails to load for want of the new release, since
 * the member then has a control that did nothing and needs to know why.
 */
export class VersionNotice {
	dismissed = $state(false);
	/** Part of the page could not load because its chunk went with the old release. */
	failedImport = $state(false);

	get showing(): boolean {
		return updated.current && !this.dismissed;
	}

	importFailed() {
		this.failedImport = true;
		this.dismissed = false;
	}

	dismiss() {
		this.dismissed = true;
	}

	tabReturned() {
		this.dismissed = false;
	}
}

export const versionNotice = new VersionNotice();
