// What the server may be made to fetch through a YouTube link. A listener on 127.0.0.1 stands for an inner service: nothing may reach it. No outside host is contacted.
import test, { before, after } from "node:test"; import assert from "node:assert/strict"; import http from "node:http";
import { YoutubeTranscript } from "youtube-transcript";
import { youtubeUrl } from "../core/security.js";
const { CAPS, privateAddress, youtubeFetch, youtubeFetcher } = await import("../core/safefetch.js").catch(() => ({}));

let inner, port, hits = [], reply = (q, r) => r.end("inside");
before(async () => { inner = http.createServer((q, r) => { hits.push(q.url); reply(q, r); }); await new Promise(r => inner.listen(0, "127.0.0.1", r)); port = inner.address().port; });
after(() => { inner.closeAllConnections(); inner.close(); });
const PAGE = "https://www.youtube.com/watch?v=abcdefghijk";
// The same code with the connection led to the listener, for what only an answer can show (size, time, redirects).
const local = (caps = {}) => youtubeFetcher({ ...CAPS, ...caps }, (url, o, cb) => http.request({ host: "127.0.0.1", port, path: url.pathname + url.search, method: o.method, headers: o.headers, signal: o.signal }, cb));

test("only an https link to a YouTube host is accepted from a learner", () => {
  for (const bad of [`http://127.0.0.1:${port}/`, `https://localhost:${port}/`, "https://[::1]/", "https://169.254.169.254/latest/meta-data/", "https://2130706433/", "https://0x7f000001/", "https://0177.0.0.1/", "https://127.0.0.1.nip.io/watch?v=abcdefghijk",
    `https://youtube.com@127.0.0.1:${port}/`, "https://www.youtube.com:8443/watch?v=abcdefghijk", "https://www.youtube.com.evil.example/", "https://evil.example/?u=youtube.com/watch?v=abcdefghijk", "http://www.youtube.com/watch?v=abcdefghijk",
    "file:///etc/passwd", "gopher://www.youtube.com/", "ftp://www.youtube.com/", "//www.youtube.com/watch", { $ne: null }]) assert.equal(youtubeUrl(bad), null, String(bad));
  assert.equal(youtubeUrl(PAGE), PAGE);
});
test("the same rule holds for every address that is fetched, not only the first", async () => {
  hits = [];
  for (const bad of [`http://127.0.0.1:${port}/`, `https://localhost:${port}/`, "https://[::1]/", "https://169.254.169.254/", "https://2130706433/", "http://www.youtube.com/api/timedtext", "https://www.youtube.com:8443/", "https://x.youtube.com/", "file:///etc/passwd", "ftp://www.youtube.com/"])
    await assert.rejects(youtubeFetch(bad), /not an address of YouTube/, bad);
  assert.deepEqual(hits, []);
});
test("a YouTube name that leads to an inner address is refused before a connection is made", async () => {
  hits = [];
  for (const address of ["127.0.0.1", "10.0.0.5", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1"]) {
    assert.equal(privateAddress(address), true, address);
    const led = youtubeFetcher(CAPS, undefined, (host, o, cb) => cb(null, [{ address: "142.250.0.1", family: 4 }, { address, family: address.includes(":") ? 6 : 4 }]));
    await assert.rejects(led(PAGE), /inner address/, address);
  }
  for (const address of ["142.250.0.1", "2607:f8b0:4009:80b::200e"]) assert.equal(privateAddress(address), false, address);
  assert.deepEqual(hits, []);
});
test("a redirect stays on its host; one to another host or to an inner address is refused", async () => {
  const to = where => { hits = []; reply = (q, r) => (q.url.startsWith("/watch") ? r.writeHead(302, { location: where }).end() : r.end("moved")); return local()(PAGE); };
  assert.equal(await (await to("/moved")).text(), "moved");
  for (const where of [`http://127.0.0.1:${port}/secret`, "https://169.254.169.254/", "https://m.youtube.com/x", "http://www.youtube.com/x", "file:///etc/passwd"]) { await assert.rejects(to(where), /redirect/, where); assert.equal(hits.length, 1, where); }
  await assert.rejects(to("/watch?again"), /redirect/, "a loop ends"); assert.ok(hits.length <= 4);
});
test("an answer that is too large or too slow is cut off", async () => {
  assert.deepEqual([CAPS.bytes, CAPS.ms], [5 * 1024 * 1024, 15_000]);
  reply = (q, r) => { const more = () => { while (!r.destroyed && r.write("x".repeat(65536))); if (!r.destroyed) r.once("drain", more); }; more(); };
  await assert.rejects(local({ bytes: 200_000 })(PAGE), /larger than/);
  reply = (q, r) => { r.write("x"); const t = setInterval(() => r.write("x"), 20); r.on("close", () => clearInterval(t)); };
  const began = Date.now(); await assert.rejects(local({ ms: 300 })(PAGE)); assert.ok(Date.now() - began < 2000);
});
test("a caption address in YouTube's answer cannot lead anywhere else", async () => {
  for (const baseUrl of [`http://127.0.0.1:${port}/secret`, "http://www.youtube.com/api/timedtext", "https://x.youtube.com/secret"]) { hits = [];
    reply = (q, r) => (q.url.startsWith("/youtubei") ? r.end(JSON.stringify({ captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ baseUrl, languageCode: "en" }] } } })) : r.end("inside"));
    await assert.rejects(YoutubeTranscript.fetchTranscript(PAGE, { fetch: local() })); assert.ok(!hits.includes("/secret") && !hits.includes("/api/timedtext"), baseUrl); }
  reply = (q, r) => (q.url.startsWith("/youtubei") ? r.end(JSON.stringify({ captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ baseUrl: "https://www.youtube.com/api/timedtext", languageCode: "en" }] } } })) : r.end('<text start="0" dur="1">Entropy</text>'));
  assert.equal((await YoutubeTranscript.fetchTranscript(PAGE, { fetch: local() }))[0].text, "Entropy");
});
test("the upload route reads transcripts only through this rule", async () => {
  const src = await (await import("node:fs/promises")).readFile(new URL("../index.js", import.meta.url), "utf8");
  assert.match(src, /YoutubeTranscript\.fetchTranscript\(url, \{ fetch: youtubeFetch \}\)/); assert.equal(src.match(/fetchTranscript\(/g).length, 1);
});
