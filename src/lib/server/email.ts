import { SIGN_IN_LINK_MINUTES } from "#lib/constants/signInLink.js";
import { renderEmail } from "#lib/utils/renderEmail.js";
import { Resend } from "resend";
import { ENV } from "varlock/env";

/**
 * Transactional email through Resend, following replicator's
 * email.server.ts. Everything goes out as no-reply@<RESEND_MAIL_DOMAIN>
 * (the domain is verified in Resend); replies, where they make sense, go to
 * the person who triggered the mail.
 */
const from = (name = "Stem Shovel") => `${name} <no-reply@${ENV.RESEND_MAIL_DOMAIN}>`;

/** Header-safe: no line breaks, no angle brackets, bounded length. */
const headerSafe = (s: string) =>
	s
		.replace(/[\r\n<>]/g, " ")
		.trim()
		.slice(0, 120);

async function sendEmail(options: {
	to: string;
	subject: string;
	html: string;
	text: string;
	from?: string;
	replyTo?: string;
}): Promise<{ id: string }> {
	if (!ENV.RESEND_API_KEY) throw new Error("RESEND_API_KEY is not configured");
	const resend = new Resend(ENV.RESEND_API_KEY);
	const { data, error } = await resend.emails.send({
		from: options.from ?? from(),
		to: options.to,
		subject: headerSafe(options.subject),
		html: options.html,
		text: options.text,
		...(options.replyTo ? { replyTo: options.replyTo } : {}),
	});
	if (error) {
		console.error("[email]", error);
		throw new Error(error.message);
	}
	return { id: data?.id ?? "" };
}

const greet = (name?: string) => (name ? `Hi ${name},` : "Hi,");

export async function sendVerificationEmail(to: string, url: string, name?: string) {
	const body = renderEmail({
		greeting: greet(name),
		lines: ["Confirm this is your address and you are in."],
		cta: { label: "Verify email", url },
		footer: "If you did not create a Stem Shovel account, ignore this email.",
	});
	await sendEmail({ to, subject: "Verify your email for Stem Shovel", ...body });
}

export async function sendPasswordResetEmail(to: string, url: string, name?: string) {
	const body = renderEmail({
		greeting: greet(name),
		lines: [
			"Someone asked to reset the password for this account. The link works once and expires in an hour.",
		],
		cta: { label: "Choose a new password", url },
		footer: "If that was not you, ignore this email; your password stays as it is.",
	});
	await sendEmail({ to, subject: "Reset your Stem Shovel password", ...body });
}

/** An emailed sign-in link (docs/auth.md, "Sign-in links"): `url` is the app's landing page for it. */
export async function sendSignInLinkEmail(to: string, url: string, name?: string) {
	const body = renderEmail({
		greeting: greet(name),
		lines: [
			`Here is your sign-in link. It works once and expires in ${SIGN_IN_LINK_MINUTES} minutes.`,
		],
		cta: { label: "Sign in to Stem Shovel", url },
		footer: "If you did not ask for this, ignore this email; nobody can sign in without the link.",
	});
	await sendEmail({ to, subject: "Your Stem Shovel sign-in link", ...body });
}

/** What a user with two-factor authentication gets in place of a sign-in link: the link would skip the second step. */
export async function sendSignInLinkTwoFactorEmail(to: string, signInUrl: string, name?: string) {
	const body = renderEmail({
		greeting: greet(name),
		lines: [
			"Someone asked for a sign-in link for this account. Accounts with two-factor authentication do not get sign-in links, so none was sent: sign in with your password and your code, or with a passkey.",
		],
		cta: { label: "Sign in", url: signInUrl },
		footer: "If that was not you, there is nothing to do.",
	});
	await sendEmail({ to, subject: "About your Stem Shovel sign-in link", ...body });
}

export async function sendInvitationEmail(opts: {
	to: string;
	url: string;
	accountName: string;
	inviterName: string;
	inviterEmail: string;
	role: string;
	/** Set: an invitation to view one project, not to join the account. */
	projectName?: string;
}) {
	const body = renderEmail({
		greeting: "Hi,",
		lines: opts.projectName
			? [
					`${opts.inviterName} invited you to listen in on "${opts.projectName}", a project of "${opts.accountName}" on Stem Shovel.`,
					"You will be able to play its songs and stems, read its charts, lyrics and notes, and leave comments. Accept the invitation with the address this email reached, signing up first if you are new.",
				]
			: [
					`${opts.inviterName} invited you to join "${opts.accountName}" on Stem Shovel as ${opts.role === "admin" ? "an admin" : `a ${opts.role}`}.`,
					"Stem Shovel is where the band's projects, songs and stems live. Accept the invitation with the address this email reached, signing up first if you are new.",
				],
		cta: {
			label: opts.projectName ? `Open ${opts.projectName}` : `Join ${opts.accountName}`,
			url: opts.url,
		},
		footer: "The invitation expires in 14 days. If you were not expecting it, ignore this email.",
	});
	await sendEmail({
		to: opts.to,
		subject: opts.projectName
			? `${opts.inviterName} invited you to listen to ${opts.projectName} on Stem Shovel`
			: `${opts.inviterName} invited you to ${opts.accountName} on Stem Shovel`,
		from: from(`${headerSafe(opts.inviterName)} via Stem Shovel`),
		replyTo: opts.inviterEmail,
		...body,
	});
}

/** What a share email names, says and offers: a mix (docs/mixes.md), a demo recording, or the song. */
function sharedThing(opts: {
	songTitle: string;
	mix?: { version: number; label: string } | null;
	demo?: { label: string } | null;
}) {
	if (opts.mix)
		return {
			what: `mix v${opts.mix.version} "${opts.mix.label}" of "${opts.songTitle}"`,
			offer: "Anyone with the link can listen to the mix and leave comments on it.",
			cta: `Listen to mix v${opts.mix.version}`,
		};
	if (opts.demo)
		return {
			what: `the demo "${opts.demo.label}" of "${opts.songTitle}"`,
			offer: "Anyone with the link can listen to the demo and download it.",
			cta: "Listen to the demo",
		};
	return {
		what: `"${opts.songTitle}"`,
		offer:
			"Anyone with the link can listen to the stems, read the chart and lyrics, and download the mixes.",
		cta: `Open ${opts.songTitle}`,
	};
}

export async function sendShareEmail(opts: {
	to: string;
	url: string;
	songTitle: string;
	projectName: string;
	senderName: string;
	senderEmail: string;
	message: string;
	/** A mix the share is aimed at (docs/mixes.md): the email says so and the link lands on it. */
	mix?: { version: number; label: string } | null;
	/** A demo recording the share is aimed at: the email says so and the link lands on its page. */
	demo?: { label: string } | null;
}) {
	const { what, offer, cta } = sharedThing(opts);
	const body = renderEmail({
		greeting: "Hi,",
		lines: [
			`${opts.senderName} shared ${what} (from ${opts.projectName}) with you on Stem Shovel.`,
			...(opts.message ? [opts.message] : []),
			offer,
		],
		cta: { label: cta, url: opts.url },
	});
	await sendEmail({
		to: opts.to,
		subject: `${opts.senderName} shared ${what} with you`,
		from: from(`${headerSafe(opts.senderName)} via Stem Shovel`),
		replyTo: opts.senderEmail,
		...body,
	});
}

/** The waitlist's double opt-in: nothing is kept as confirmed until this link is opened. */
export async function sendWaitlistConfirmEmail(opts: {
	to: string;
	name: string;
	confirmUrl: string;
	manageUrl: string;
	updatesOk: boolean;
}) {
	const body = renderEmail({
		greeting: greet(opts.name),
		lines: [
			"You asked to join the Stem Shovel beta waitlist. Confirm your address and you are on it; invite codes go out to the list as we open more seats.",
			opts.updatesOk
				? "You also said yes to project updates (a note now and then about what is new). Change your mind any time from the link at the end of this email."
				: "You will only hear from us about the waitlist itself — your confirmation and your invite. If you would like project updates too, the link at the end of this email turns them on.",
		],
		cta: { label: "Confirm my address", url: opts.confirmUrl },
		footer: `Not you? Ignore this email and nothing happens. Manage your waitlist entry or leave the list: ${opts.manageUrl}`,
	});
	await sendEmail({ to: opts.to, subject: "Confirm your Stem Shovel waitlist address", ...body });
}

/** The invite: a code that opens sign-up, single-use, with its expiry. */
export async function sendWaitlistInviteEmail(opts: {
	to: string;
	name: string;
	code: string;
	signUpUrl: string;
	manageUrl: string;
	expiresDays: number;
}) {
	const body = renderEmail({
		greeting: greet(opts.name),
		lines: [
			"Your Stem Shovel invite is here. The code below opens sign-up; it works once.",
			`Invite code: ${opts.code}`,
			`It expires in ${opts.expiresDays} days. Sign up with the address this email reached and you get a workspace of your own.`,
		],
		cta: { label: "Sign up with this code", url: opts.signUpUrl },
		footer: `Manage your waitlist entry: ${opts.manageUrl}`,
	});
	await sendEmail({ to: opts.to, subject: "Your Stem Shovel invite code", ...body });
}

/** The first step of changing the sign-in address, sent to the current one: a link that approves the change; the new address then gets its verification link. */
export async function sendChangeEmailConfirmEmail(
	to: string,
	name: string,
	newEmail: string,
	url: string,
) {
	const body = renderEmail({
		greeting: greet(name),
		lines: [
			`Someone asked to change the sign-in email for your Stem Shovel account from ${to} to ${newEmail}. Confirm it with the link below; we then send a verification link to ${newEmail}, and the change takes effect once that one is opened too. The link works once and expires in an hour.`,
		],
		cta: { label: "Confirm the change", url },
		footer: "If that was not you, ignore this email; your address stays as it is.",
	});
	await sendEmail({ to, subject: "Confirm your new Stem Shovel email", ...body });
}

/** Two-factor switched on or off: the user hears, in case it was not them. */
export async function sendTwoFactorChangedEmail(to: string, name: string, enabled: boolean) {
	const body = renderEmail({
		greeting: `Hi ${name || "there"},`,
		lines: enabled
			? [
					"Two-factor authentication is now on for your Stem Shovel account. From now on, signing in asks for a code from your authenticator app (or one of your backup codes).",
					"If this was not you, reset your password right away.",
				]
			: [
					"Two-factor authentication has been switched off for your Stem Shovel account. Signing in now needs your password alone.",
					"If this was not you, reset your password right away and turn two-factor back on from Security in the account menu.",
				],
		cta: { label: "Security settings", url: "https://www.stemshovel.com/settings/security" },
	});
	await sendEmail({
		to,
		subject: enabled ? "Two-factor authentication is on" : "Two-factor authentication is off",
		...body,
	});
}

/** A passkey was added to or removed from the user's sign-in (the Security page). */
export async function sendPasskeyChangedEmail(
	to: string,
	name: string,
	added: boolean,
	passkeyName: string,
) {
	const which = passkeyName ? `the passkey "${passkeyName}"` : "a passkey";
	const body = renderEmail({
		greeting: `Hi ${name || "there"},`,
		lines: added
			? [
					`${which[0].toUpperCase()}${which.slice(1)} was just added to your Stem Shovel sign-in. It can sign you in on its own, without your password or a two-factor code.`,
					"If this was not you, remove it from Security in the account menu and reset your password right away.",
				]
			: [
					`${which[0].toUpperCase()}${which.slice(1)} was just removed from your Stem Shovel sign-in.`,
					"If this was not you, reset your password right away.",
				],
		cta: { label: "Security settings", url: "https://www.stemshovel.com/settings/security" },
	});
	await sendEmail({
		to,
		subject: added ? "A passkey was added" : "A passkey was removed",
		...body,
	});
}

const SITE = "https://www.stemshovel.com";

/** One inbox item, sent at once (a high-priority warning, or an opt-in with no digest). */
export async function sendNotificationEmail(opts: {
	to: string;
	name: string;
	title: string;
	body: string;
	href: string;
}) {
	const body = renderEmail({
		greeting: greet(opts.name),
		lines: [opts.title, opts.body],
		cta: { label: "Open in Stem Shovel", url: `${SITE}${opts.href}` },
		footer: `You chose to hear about this by email; change that at ${SITE}/settings/notifications. Storage and seat warnings always reach the account's owners and admins.`,
	});
	await sendEmail({ to: opts.to, subject: opts.title, ...body });
}

/** The daily or weekly summary of the opt-in items. */
export async function sendDigestEmail(opts: {
	to: string;
	name: string;
	period: "daily" | "weekly";
	items: { title: string; body: string; href: string }[];
}) {
	const body = renderEmail({
		greeting: greet(opts.name),
		lines: [
			`Here is what happened in your projects ${opts.period === "daily" ? "since yesterday" : "this week"}:`,
			...opts.items.map((i) => `${i.title}: ${i.body} ${SITE}${i.href}`),
		],
		cta: { label: "Open your inbox", url: `${SITE}/inbox` },
		footer: `This is your ${opts.period} summary; change what it holds, or switch it off, at ${SITE}/settings/notifications.`,
	});
	await sendEmail({
		to: opts.to,
		subject: `Your ${opts.period} Stem Shovel summary: ${opts.items.length} ${opts.items.length === 1 ? "update" : "updates"}`,
		...body,
	});
}

/** A new bug report or feature request, to each system admin; replies go to the reporter. */
export async function sendSupportRequestEmail(opts: {
	to: string;
	email: string;
	senderName: string | null;
	accountName: string | null;
	message: string;
	verifiedBy: string;
	adminUrl: string;
}) {
	const who = opts.senderName ? `${opts.senderName} (${opts.email})` : opts.email;
	const body = renderEmail({
		greeting: "Hi,",
		lines: [
			`${who} asked for help on Stem Shovel${opts.accountName ? ` (account: ${opts.accountName})` : ""}, verified by ${opts.verifiedBy}.`,
			opts.message,
		],
		cta: { label: "Open the support requests", url: opts.adminUrl },
	});
	await sendEmail({
		to: opts.to,
		subject: `Support request from ${opts.email}`,
		replyTo: opts.email,
		...body,
	});
}

/** The admin's response to a bug report or feature request, to the person who sent it. */
export async function sendReportResponseEmail(opts: {
	to: string;
	name: string | null;
	kind: "bug" | "feature";
	title: string;
	response: string;
	pageUrl: string;
}) {
	const body = renderEmail({
		greeting: opts.name ? `Hi ${opts.name},` : "Hi,",
		lines: [
			`About your ${opts.kind === "feature" ? "feature request" : "bug report"} "${opts.title}":`,
			opts.response,
		],
		cta: {
			label: opts.kind === "feature" ? "See the feature requests" : "Open Stem Shovel",
			url: opts.pageUrl,
		},
	});
	await sendEmail({
		to: opts.to,
		subject: `Re: ${opts.kind === "feature" ? "feature request" : "bug report"} "${opts.title}"`,
		...body,
	});
}

/** A feature request marked complete: to the address its requester offered for the news. */
export async function sendFeatureShippedEmail(opts: {
	to: string;
	title: string;
	pageUrl: string;
}) {
	const body = renderEmail({
		greeting: "Hi,",
		lines: [
			`Good news: the feature you asked for on Stem Shovel, "${opts.title}", has shipped.`,
			"Thanks for asking for it. The feature requests page has the details, and the Releases page what else is new.",
		],
		cta: { label: "See the feature requests", url: opts.pageUrl },
	});
	await sendEmail({ to: opts.to, subject: `Shipped: "${opts.title}"`, ...body });
}

export async function sendBugReportEmail(opts: {
	to: string;
	kind: "bug" | "feature";
	title: string;
	body: string;
	pageUrl: string;
	reporterName: string;
	reporterEmail: string;
	/** Where the requester said we may write about it, when they offered one. */
	contactEmail?: string | null;
	/** Words the profanity check found; the subject says so. */
	flags?: string[];
	adminUrl: string;
}) {
	const body = renderEmail({
		greeting: "Hi,",
		lines: [
			`${opts.reporterName} (${opts.reporterEmail}) ${opts.kind === "feature" ? "requested a feature on" : "reported a bug on"} Stem Shovel: "${opts.title}".`,
			opts.body,
			...(opts.pageUrl ? [`Page: ${opts.pageUrl}`] : []),
			...(opts.contactEmail
				? [`They are happy to be emailed about it at ${opts.contactEmail}.`]
				: []),
			...(opts.flags?.length
				? [`The profanity check flagged: ${opts.flags.join(", ")}. It waits for your approval.`]
				: []),
			...(opts.kind === "feature"
				? ["Feature requests show on the public page once approved."]
				: []),
		],
		cta: {
			label: opts.kind === "feature" ? "Open the feature requests" : "Open the bug reports",
			url: opts.adminUrl,
		},
	});
	await sendEmail({
		to: opts.to,
		subject: `${opts.flags?.length ? "[flagged] " : ""}${opts.kind === "feature" ? "Feature request" : "Bug report"}: ${opts.title}`,
		replyTo: opts.reporterEmail,
		...body,
	});
}
