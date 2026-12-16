/**
 * A stand-in for any Web Audio node, param or context: every property is
 * another stand-in, every call or `new` answers one, awaiting one resolves
 * (it is no thenable) and a number read from one is 0. For tests of code
 * that builds a graph and whose outcome is elsewhere (which files it asked
 * for, what it told the person).
 */
export function audioStub(): never {
	const props = new Map<PropertyKey, unknown>();
	return new Proxy(function () {}, {
		get(_t, k) {
			if (k === "then") return undefined;
			if (k === Symbol.toPrimitive) return () => 0;
			if (!props.has(k)) props.set(k, audioStub());
			return props.get(k);
		},
		set(_t, k, v) {
			props.set(k, v);
			return true;
		},
		apply: () => audioStub(),
		construct: () => audioStub() as object,
	}) as never;
}

/** A context of stand-ins around the properties a test supplies (its `audioWorklet`, its `close`). */
export function audioStubContext<T extends Record<PropertyKey, unknown>>(own: T): AudioContext & T {
	const base: Record<PropertyKey, unknown> = {
		currentTime: 0,
		sampleRate: 48000,
		state: "running",
		resume: async () => {},
		...own,
	};
	return new Proxy(base, {
		get: (t, k) => (k in t ? t[k] : ((t[k] = audioStub()), t[k])),
	}) as unknown as AudioContext & T;
}
