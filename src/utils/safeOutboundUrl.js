/**
 * Guards for URLs the server fetches or stores on behalf of users
 * (affiliate feed APIs, partner links, image links).
 */
import dns from "node:dns";
import net from "node:net";

const PRIVATE_V4 = [
	["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
	["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16],
	["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4],
];

const v4ToInt = (ip) => ip.split(".").reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;

/** True for loopback, private, link-local, CGNAT, multicast and reserved addresses. */
export function isPrivateAddress(ip) {
	if (net.isIPv4(ip)) {
		const n = v4ToInt(ip);
		return PRIVATE_V4.some(([base, bits]) => {
			const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
			return (n & mask) === (v4ToInt(base) & mask);
		});
	}
	if (net.isIPv6(ip)) {
		const x = ip.toLowerCase();
		if (x === "::" || x === "::1") return true;
		const mapped = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
		if (mapped) return isPrivateAddress(mapped[1]);
		return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(x);
	}
	return true;
}

/** A public http(s) URL a partner link or image can point to, or null. */
export function cleanPublicUrl(value) {
	if (!value) return null;
	let u;
	try {
		u = new URL(String(value).trim());
	} catch {
		return null;
	}
	if (u.protocol !== "https:" && u.protocol !== "http:") return null;
	if (u.username || u.password) return null;
	const host = u.hostname.replace(/^\[|\]$/g, "");
	if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) return null;
	if (net.isIP(host) && isPrivateAddress(host)) return null;
	return u.toString();
}

/**
 * dns.lookup replacement for outbound requests: refuses to connect to a
 * private address, also after redirects and DNS rebinding.
 */
export function publicOnlyLookup(hostname, options, callback) {
	const cb = typeof options === "function" ? options : callback;
	const opts = typeof options === "object" && options ? options : {};
	dns.lookup(hostname, { ...opts, all: true }, (err, addresses) => {
		if (err) return cb(err);
		const list = Array.isArray(addresses) ? addresses : [{ address: addresses, family: opts.family || 4 }];
		const blocked = list.find((a) => isPrivateAddress(a.address));
		if (blocked || !list.length) {
			const e = new Error("That address isn't allowed.");
			e.code = "EADDRBLOCKED";
			return cb(e);
		}
		if (opts.all) return cb(null, list);
		return cb(null, list[0].address, list[0].family);
	});
}
