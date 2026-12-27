// The only way a learner's link makes this server fetch something: the captions of a YouTube video. The link is checked by youtubeUrl, but the
// library then follows an address taken from YouTube's answer, so the same rule is applied here to every request it makes: https, a YouTube host,
// an address that is not an inner one (checked at the moment of connecting, so a second look-up cannot give another), and a limit on size and time.
// Its errors are for the log: the learner is told by transcriptProblem (ingest.js) that the video could not be read.
import https from "node:https"; import dns from "node:dns"; import { BlockList, isIP } from "node:net";
import { youtubeUrl } from "./security.js";

export const CAPS = { bytes: 5 * 1024 * 1024, ms: 15_000, redirects: 3 }; // for each request; a whole transcript has 60 seconds (index.js)

const inner = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]]) inner.addSubnet(net, bits, "ipv4");
// IPv6: this machine, addresses that carry an IPv4 one, and the private, link-local and multicast ranges.
for (const [net, bits] of [["::", 96], ["64:ff9b::", 96], ["2002::", 16], ["2001::", 32], ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8]]) inner.addSubnet(net, bits, "ipv6");
const mapped = a => new URL(`http://[${a}]`).hostname.startsWith("[::ffff:"); // an IPv4 address written as IPv6; no public name is answered so, and it is refused whole
export const privateAddress = a => { const v = isIP(a); return !v || (v === 6 ? a.includes("%") || mapped(a) || inner.check(a, "ipv6") : inner.check(a, "ipv4")); };

// Looks a name up and hands on only what was checked. One inner address among several refuses the name.
const checkedLookup = lookup => (host, o, cb) => lookup(host, { ...o, all: true }, (e, list) => {
  if (e) return cb(e);
  if (!list.length || list.some(x => privateAddress(x.address))) return cb(new Error("the name leads to an inner address"));
  return o.all ? cb(null, list) : cb(null, list[0].address, list[0].family); });

function once(url, o, caps, request) {
  return new Promise((done, fail) => {
    const req = request(url, { ...o, agent: false }, res => {
      const parts = []; let size = 0; res.on("error", fail);
      res.on("data", d => { size += d.length; if (size > caps.bytes) { res.destroy(); fail(new Error(`the answer is larger than ${caps.bytes} bytes`)); } else parts.push(d); });
      res.on("end", () => done({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) })); });
    req.on("error", fail); req.end(o.body); });
}
// A stand-in for fetch, as the youtube-transcript package calls it. request and lookup are given only by the tests.
export const youtubeFetcher = (caps = CAPS, request = https.request, lookup = dns.lookup) => async (address, { method = "GET", headers = {}, body } = {}) => {
  const signal = AbortSignal.timeout(caps.ms); let at = String(address);
  for (let hop = 0; ; hop++) {
    const ok = youtubeUrl(at, 4000); if (!ok) throw new Error(hop ? "a redirect to another address was refused" : "not an address of YouTube");
    const url = new URL(ok), r = await once(url, { method, headers, body, signal, lookup: checkedLookup(lookup) }, caps, request);
    if (![301, 302, 303, 307, 308].includes(r.status)) return new Response([204, 205, 304].includes(r.status) ? null : r.body, { status: r.status });
    const next = URL.canParse(r.headers.location || "", url) ? new URL(r.headers.location, url) : null;
    if (method !== "GET" || hop >= caps.redirects || next?.host !== url.host || next.protocol !== "https:") throw new Error("a redirect was refused: another host, or too many");
    at = next.href;
  }
};
export const youtubeFetch = youtubeFetcher();
