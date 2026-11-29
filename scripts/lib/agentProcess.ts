/**
 * What the two triage scripts share (scripts/sentry-diagnose.ts and
 * scripts/report-triage.ts): running a process without a shell, the minimal
 * environment a child that may run agent-written code gets, the headless
 * Claude Code call with a JSON schema, and reading what a worktree changed.
 * Moved here from sentry-diagnose unchanged (2026-11-29).
 */
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The checkout these scripts live in. */
export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** Wait this long for one headless Claude session before giving up on it. */
export const AGENT_TIMEOUT_MS = 60 * 60 * 1000;

export interface Run {
	ok: boolean;
	status: number | null;
	stdout: string;
	stderr: string;
}
/** A process run with its arguments as an array (never through a shell), output captured. */
export function run(
	cmd: string,
	args: string[],
	opts: { cwd?: string; env?: NodeJS.ProcessEnv; timeout?: number } = {},
): Run {
	const r = spawnSync(cmd, args, {
		cwd: opts.cwd ?? repoRoot,
		env: opts.env ?? process.env,
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
		timeout: opts.timeout,
		stdio: ["ignore", "pipe", "pipe"],
	});
	const stderr = (r.stderr ?? "") + (r.error ? `\n${r.error.message}` : "");
	return { ok: r.status === 0 && !r.error, status: r.status, stdout: r.stdout ?? "", stderr };
}
/** run(), throwing with the output when it fails. */
export function must(cmd: string, args: string[], opts: Parameters<typeof run>[2] = {}) {
	const r = run(cmd, args, opts);
	if (!r.ok)
		throw new Error(
			`${cmd} ${args.join(" ")} exited ${r.status}:\n${(r.stderr || r.stdout).trim().slice(-2000)}`,
		);
	return r.stdout;
}
export const tail = (s: string, n = 4000) => (s.length > n ? `…${s.slice(-n)}` : s);

/**
 * The only variables the agent and the gates inherit (plus SKIP_VARLOCK=1). Both can run code
 * the agent wrote, steered by Sentry text anyone can shape, so a run under `bunx varlock run`
 * must not hand them the resolved secrets (FINDINGS.md, "sentry:diagnose hands untrusted error
 * text to an agent that can write and run code with the caller's env"). This cuts the
 * environment payload only: the children still run as this Unix user with the filesystem in
 * reach (the main checkout's .env.local, ~/.claude, ~/.config/gh); a sandbox is the stronger
 * fix and out of scope here. NODE_OPTIONS is left out on purpose (it can preload code).
 */
const CHILD_ENV_ALLOWLIST = [
	"PATH",
	"HOME",
	"USER",
	"LOGNAME",
	"SHELL",
	"TERM",
	"LANG",
	"LC_ALL",
	"TZ",
	"TMPDIR",
	"XDG_CONFIG_HOME",
	"XDG_CACHE_HOME",
	"XDG_DATA_HOME",
	"XDG_RUNTIME_DIR",
	"CI",
	// Which Claude Code configuration folder, so which sign-in and plan: a path, not a secret.
	// Unset means ~/.claude; lj-bench keeps this project's sign-in in ~/.claude-personal.
	"CLAUDE_CONFIG_DIR",
	// The Claude sign-in, when given by env rather than ~/.claude.
	"CLAUDE_CODE_OAUTH_TOKEN",
	"ANTHROPIC_API_KEY",
] as const;
/** The minimal env for a child that may run agent-written code; never a spread of process.env. */
export function childEnv(): NodeJS.ProcessEnv {
	// No 1Password in the worktree (.env.local is not copied): the gates run as CI does.
	const env: NodeJS.ProcessEnv = { SKIP_VARLOCK: "1" };
	for (const k of CHILD_ENV_ALLOWLIST) if (process.env[k] !== undefined) env[k] = process.env[k];
	return env;
}

/** Thrown for the one condition that stops the whole run with exit 3. */
export class NotSignedIn extends Error {}

export interface AgentResult<A> {
	answer: A;
	costUsd: number;
	durationMs: number;
}
/**
 * One headless Claude Code session (`claude -p`, CLAUDE_BIN to override) in `cwd` with the
 * minimal env, answering `schema`; the answer is the structured output, or the result text
 * parsed as JSON, and must pass `isAnswer`. Throws NotSignedIn when claude is not signed in.
 */
export function callClaude<A>(opts: {
	prompt: string;
	cwd: string;
	schema: object;
	model: string;
	allowedTools: string;
	/**
	 * When set, the session runs in the CLI's restricted mode (`--restricted`) with these as
	 * its only built-in tools (`--tools`) and no MCP server (`--strict-mcp-config`): the
	 * file tools are confined to `cwd` (a read of the main checkout's .env.local or of
	 * ~/.config/gh is refused), there is no shell, and the user, project and local settings
	 * files are not loaded, so a tool one of them allows (the user's `Bash(gh pr merge *)`,
	 * say), a hook or a project server cannot be reached. What an unattended run uses.
	 */
	onlyTools?: string;
	isAnswer: (x: unknown) => x is A;
}): AgentResult<A> {
	// The allowlist leaves out CLAUDECODE and CLAUDE_CODE_ENTRYPOINT (a nested session refuses).
	const env = childEnv();
	const r = run(
		process.env.CLAUDE_BIN ?? "claude",
		[
			"-p",
			opts.prompt,
			"--output-format",
			"json",
			"--json-schema",
			JSON.stringify(opts.schema),
			"--max-turns",
			"60",
			"--model",
			opts.model,
			"--no-session-persistence",
			"--allowedTools",
			opts.allowedTools,
			...(opts.onlyTools === undefined
				? []
				: ["--restricted", "--tools", opts.onlyTools, "--strict-mcp-config"]),
			"--permission-mode",
			"default",
		],
		{ cwd: opts.cwd, env, timeout: AGENT_TIMEOUT_MS },
	);
	let json: {
		is_error?: boolean;
		subtype?: string;
		result?: string;
		structured_output?: unknown;
		total_cost_usd?: number;
		duration_ms?: number;
	};
	try {
		json = JSON.parse(r.stdout);
	} catch {
		if (/not logged in/i.test(r.stdout + r.stderr)) throw new NotSignedIn();
		throw new Error(
			`claude exited ${r.status} without JSON:\n${tail((r.stderr || r.stdout).trim(), 2000)}`,
		);
	}
	if (json.is_error && /not logged in/i.test(String(json.result ?? ""))) throw new NotSignedIn();
	if (json.is_error)
		throw new Error(
			`claude answered with an error (${json.subtype ?? "?"}): ${tail(String(json.result ?? ""), 2000)}`,
		);
	let answer = json.structured_output;
	if (!opts.isAnswer(answer) && typeof json.result === "string") {
		try {
			answer = JSON.parse(json.result.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ""));
		} catch {
			// falls through to the shape check
		}
	}
	if (!opts.isAnswer(answer))
		throw new Error(
			`claude's answer is not the schema's shape: ${tail(JSON.stringify(json.structured_output ?? json.result), 2000)}`,
		);
	return { answer, costUsd: json.total_cost_usd ?? 0, durationMs: json.duration_ms ?? 0 };
}

/** The worktree's status entries, untracked files one by one. */
export function statusEntries(cwd: string) {
	const raw = must("git", ["status", "--porcelain=v1", "-z", "--untracked-files=all"], { cwd });
	const parts = raw.split("\0").filter(Boolean);
	const entries: { status: string; path: string }[] = [];
	for (let i = 0; i < parts.length; i++) {
		const status = parts[i].slice(0, 2);
		entries.push({ status, path: parts[i].slice(3) });
		// A rename or copy is followed by its source path, which changed too.
		if (status.includes("R") || status.includes("C")) entries.push({ status, path: parts[++i] });
	}
	return entries;
}
/** Every path the worktree changed, untracked files included (rename: both sides). */
export const changedPaths = (cwd: string) =>
	[...new Set(statusEntries(cwd).map((e) => e.path))].sort();
/** Throws away every change in the worktree, untracked files included. */
export function discard(cwd: string) {
	must("git", ["checkout", "--", "."], { cwd });
	must("git", ["clean", "-fd"], { cwd });
}
/** The main checkout's status, to notice an agent that reached outside its worktree. */
export function mainCheckoutStatus() {
	return run("git", ["status", "--porcelain=v1", "--untracked-files=all"]).stdout;
}
