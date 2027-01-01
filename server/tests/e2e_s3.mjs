// The S3 code path of a running API against a real S3-compatible store: upload, read back, delete a file, delete the account.
// Start the API with S3_BUCKET, S3_ENDPOINT, AWS_REGION and the two AWS key variables set for that run, and AGENTS_URL=http://127.0.0.1:9
// so that no model is called (the job then fails after the file is stored, which is all this needs). Run this with the same variables:
//   node tests/e2e_s3.mjs        (API_URL default http://localhost:4000, MONGO_URL default the local focusflow database)
import { readFile } from "node:fs/promises"; import { randomBytes } from "node:crypto";
import { S3Client, CreateBucketCommand, GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3"; import mongoose from "mongoose";
const { API_URL = "http://localhost:4000", MONGO_URL = "mongodb://127.0.0.1:27017/focusflow", S3_BUCKET: Bucket, S3_ENDPOINT, AWS_REGION = "ap-south-1" } = process.env;
if (!Bucket || !S3_ENDPOINT) { console.error("Set S3_BUCKET and S3_ENDPOINT to a local test store."); process.exit(2); }
if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(S3_ENDPOINT)) { console.error("This check creates and deletes objects: it only runs against a store on this computer."); process.exit(2); }
const s3 = new S3Client({ region: AWS_REGION, endpoint: S3_ENDPOINT, forcePathStyle: true });
let fail = 0; const ok = (name, cond, note = "") => { console.log(`${cond ? "PASS" : "FAIL"}  ${name}${note ? "  (" + note + ")" : ""}`); if (!cond) fail++; };
await s3.send(new CreateBucketCommand({ Bucket })).catch(e => { if (!/BucketAlready/.test(e.name)) throw e; });
const db = (await mongoose.createConnection(MONGO_URL).asPromise()).db;
const password = randomBytes(12).toString("base64url"); let token = "";
const api = async (path, { method = "GET", json, form } = {}) => { const r = await fetch(API_URL + "/api" + path, { method, headers: { "x-want-token": "1", ...(json && { "content-type": "application/json" }), ...(token && { authorization: "Bearer " + token }) }, body: json ? JSON.stringify(json) : form }); return { s: r.status, d: await r.json().catch(() => null) }; };
const keys = async () => ((await s3.send(new ListObjectsV2Command({ Bucket }))).Contents || []).map(o => o.Key);
const pdf = await readFile(new URL("./sample.pdf", import.meta.url));
async function upload() {
  const form = new FormData(); form.append("file", new Blob([pdf], { type: "application/pdf" }), "qa-notes.pdf");
  const id = (await api("/upload", { method: "POST", form })).d.id;
  for (let i = 0; i < 60; i++) { const d = await db.collection("decks").findOne({ _id: new mongoose.Types.ObjectId(id) }); if (d.status !== "stored") return { id, key: d.fileKey }; await new Promise(r => setTimeout(r, 500)); }
  throw new Error("the upload job did not finish");
}
try {
  token = (await api("/auth/register", { method: "POST", json: { email: `qa-s3-${Date.now()}@example.com`, password, accept: true } })).d.token;
  const one = await upload();
  ok("upload stores the file in the bucket", (await keys()).includes(one.key));
  const got = Buffer.from(await (await s3.send(new GetObjectCommand({ Bucket, Key: one.key }))).Body.transformToByteArray());
  ok("download returns the same bytes", got.equals(pdf), `${got.length} bytes`);
  const del = await api(`/decks/${one.id}`, { method: "DELETE" });
  ok("deleting the material removes the object", del.s === 200 && !(await keys()).includes(one.key));
  const two = await upload();
  const gone = await api("/me", { method: "DELETE", json: { password } }); token = "";
  ok("deleting the account removes the object", gone.s === 200 && gone.d.filesNotRemoved === 0 && !(await keys()).includes(two.key), `filesNotRemoved ${gone.d?.filesNotRemoved}`);
} catch (e) { ok("run", false, e.message); }
finally { if (token) await api("/me", { method: "DELETE", json: { password } }); }
process.exit(fail ? 1 : 0);
