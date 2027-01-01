// A stand-in for a private S3 bucket, on this computer. It keeps what it is sent, and records every request so that a test can look at them.
import http from "node:http";
// Enough of S3 for the app: put, get, head, delete, list under a prefix, and delete many. A request without a signature is refused, as a private bucket does.
const xml = (r, body) => { r.writeHead(200, { "content-type": "application/xml" }); r.end(`<?xml version="1.0" encoding="UTF-8"?>${body}`); }, error = (r, status, code) => { r.writeHead(status, { "content-type": "application/xml" }); r.end(`<?xml version="1.0"?><Error><Code>${code}</Code><Message>${code}</Message></Error>`); };
const body = raw => { const text = raw.toString("latin1"), head = text.match(/^([0-9a-f]+)(;chunk-signature=[0-9a-f]+)?\r\n/); if (!head) return raw; const at = head[0].length; return raw.subarray(at, at + parseInt(head[1], 16)); }; // one chunk of the streaming form
export async function bucket(name) {
  const objects = new Map(), asked = [], held = { objects, asked, refuse: null }; // refuse(request, key): a test may make the store say no
  const store = http.createServer((q, r) => { const parts = []; q.on("data", c => parts.push(c)); q.on("end", () => {
    const url = new URL(q.url, "http://store"), [, at, ...rest] = decodeURIComponent(url.pathname).split("/"), key = rest.join("/"), raw = Buffer.concat(parts); asked.push({ method: q.method, url: q.url, key, headers: q.headers });
    if (!q.headers.authorization?.startsWith("AWS4-HMAC-SHA256")) return error(r, 403, "AccessDenied"); if (at !== name) return error(r, 404, "NoSuchBucket"); if (held.refuse?.(q, key)) return error(r, 403, "AccessDenied");
    if (q.method === "PUT") { objects.set(key, /aws-chunked/.test(q.headers["content-encoding"] || "") || q.headers["x-amz-decoded-content-length"] ? body(raw) : raw); r.writeHead(200, { etag: '"1"' }); return r.end(); }
    if (q.method === "GET" && url.searchParams.get("list-type") === "2") { const prefix = url.searchParams.get("prefix") || ""; return xml(r, `<ListBucketResult><IsTruncated>false</IsTruncated>${[...objects.keys()].filter(k => k.startsWith(prefix)).map(k => `<Contents><Key>${k}</Key></Contents>`).join("")}</ListBucketResult>`); }
    if (q.method === "POST" && url.searchParams.has("delete")) { for (const m of raw.toString().matchAll(/<Key>([^<]+)<\/Key>/g)) objects.delete(m[1]); return xml(r, "<DeleteResult></DeleteResult>"); }
    if (q.method === "DELETE") { objects.delete(key); r.writeHead(204); return r.end(); }
    const found = objects.get(key); if (!found) return error(r, 404, "NoSuchKey"); r.writeHead(200, { "content-length": found.length }); r.end(q.method === "HEAD" ? undefined : found); }); });
  await new Promise(r => store.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${store.address().port}`, settings = { S3_BUCKET: name, S3_ENDPOINT: url, AWS_REGION: "ap-south-1", AWS_ACCESS_KEY_ID: "stand-in", AWS_SECRET_ACCESS_KEY: "stand-in-secret" };
  return Object.assign(held, { url, settings, stop: () => { store.closeAllConnections(); store.close(); } });
}
