import dotenv from "dotenv"; import { fileURLToPath } from "url"; dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) }); dotenv.config(); import crypto from "crypto"; import { AsyncLocalStorage } from "node:async_hooks"; import fs from "fs/promises"; import path from "path";
import express from "express"; import "express-async-errors"; import http from "http"; import cors from "cors"; import multer from "multer";
import { Server } from "socket.io"; import mongoose from "mongoose"; import jwt from "jsonwebtoken"; import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library"; import { YoutubeTranscript } from "youtube-transcript";
import { S3Client, GetObjectCommand, HeadObjectCommand, PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command, DeleteObjectsCommand } from "@aws-sdk/client-s3"; import { createEmptyCard } from "ts-fsrs"; import { changeDay, PlanError } from "./study/planday.js"; import { ALL_TOPICS, afterMissed, missedDays, missedOn, ownDays, pastDays, starterPlan } from "./study/starter.js"; import { applyOrder, openDays, placesOn, readProposal } from "./study/agreed.js"; import { RATING_OF, retentionFor, schedulerFor, validGrade } from "./study/fsrs.js"; import { examLine, paperMinutes, PROFILES, RULES, isCorrect, ruleFor, ruleIdFor, scoreTest } from "./study/exams.js"; import { answersToDrop } from "./study/answers.js"; import { CAUSES, CAUSE_OF_TAG, NOTE_MAX, afterAnswer, isDue, questionAt, questionIdOf, readNote, readQuestionId, retryAt, weekStart } from "./study/mistakes.js"; import { roomCodes } from "./core/roomcodes.js"; import { confidenceSummary } from "./study/confidence.js";
import helmet from "helmet"; import { rateLimit, ipKeyGenerator } from "express-rate-limit"; import { existsSync } from "fs";
import { productionProblems, CSRF_HEADER, CSRF_VALUE, SAFE_METHODS, bearer, contentSecurityPolicy, cookie, dup, isPwned, isoDate, normEmail, oid, passwordProblem, plain, reserved, sameSecret, str, table, validEmail, whole, youtubeUrl } from "./core/security.js";
import { isDeepStrictEqual } from "node:util"; import { youtubeFetch } from "./core/safefetch.js"; import { MongoStore } from "./core/ratestore.js"; import { headingTree } from "./study/headings.js"; import { places, rate } from "./core/limits.js"; import { SERVICE, counterKey, reserve, settle } from "./core/allowance.js"; import { DEFAULT_ROLLOVER, DEFAULT_STOP, calendarDate, dayBounds, studyDate, todayView, validZone } from "../shared/studyday.js"; import { NOTICE } from "../shared/notice.js"; import { withSources } from "./study/evidence.js"; import { MIN_SCORE, allowedFrom, answerFrom, notFound, readQuestion } from "./study/ask.js"; import { notesIndex } from "./intake/notes.js"; import { interleaveTopics } from "./study/order.js"; import { CHANGE, DAILY_GOALS, DEFAULT_GOAL, FOCUS_MINUTES, METHODS, REST_DAYS, STEPS, WORKED, prefsOf, readPreferences, shortDay, stepKept, weekView } from "./study/week.js"; import { KINDS, choose } from "./study/choose.js"; import { randomUUID } from "node:crypto"; import { Readable } from "node:stream"; import { pipeline as sendAll } from "node:stream/promises"; import { createRequire } from "node:module";
const VERSION = createRequire(import.meta.url)("./package.json").version; import { LIMITS, tooLarge, checkFile, plainWhy, PICTURED, PAGE_CHARS, problemOf, correctedPage, chunkPages, groupChunks, chaptersOf, estimateCalls, gapCost, groups, accountOf, middleOf, pagesIn, pieceOf, inChapters, partsOf, VIDEO_ID, noCaptions, videoParts, videoLink, transcriptProblem, unreadReason } from "./intake/ingest.js"; import { DEFAULTS, MAX_DAYS_AHEAD, PlannerError, masteryFrom, plan as buildPlan, resolveDeadline } from "./study/planner.js"; import { SYLLABUS_IDS, loadSyllabus } from "./study/syllabus.js"; import { analyse, unitsByName } from "./study/analyst.js"; import { CHECKS, SUGGESTED, TYPED_MAX, VERDICTS, cardAt, cardIdOf, cardIn, readShowing, readTyped, readVerdict, sameAnswer } from "./study/cards.js"; import { choosePaper, onPage, optionOrder, toPage, toStored } from "./study/paper.js"; import { nextStep, resultItems, resultLines } from "./study/result.js"; import { answerTotals, certaintyTotals, markedTotals, openTotals, topicTotals } from "./study/tallies.js"; import { pipeline, runPipeline, saverFor, timeline } from "./intake/pipeline.js";

const { MONGO_URL = "mongodb://localhost:27017/focusflow", AGENTS_URL = "http://127.0.0.1:8001", GOOGLE_CLIENT_ID, S3_BUCKET, S3_ENDPOINT, PORT = 4000, UPLOAD_DIR = "./uploads" } = process.env;
const HOST = process.env.HOST || "127.0.0.1"; // the address to listen on: this machine only, unless the host sends its traffic to another one (docs/DEPLOY.md)
const prod = process.env.NODE_ENV === "production", TEST = process.env.FOCUSFLOW_TEST === "1"; // TEST: tests import the app without a port or a database
// Every filter value is treated as data: a body such as {"email": {"$ne": null}} cannot become a query operator. Unknown filter fields are dropped. An operator the server writes itself must be wrapped in mongoose.trusted().
mongoose.set("sanitizeFilter", true); mongoose.set("strictQuery", true);
const COST = 12, PWNED = process.env.PWNED_CHECK === "true", AGENTS_TOKEN = process.env.AGENTS_TOKEN || "";
if (prod && !AGENTS_TOKEN) { console.error("AGENTS_TOKEN is required in production: without it anyone who can reach the agents service can spend the Gemini key."); process.exit(1); }
if (!prod && !AGENTS_TOKEN) console.warn("AGENTS_TOKEN is not set: fine for local work, but set it before the agents service is reachable from anywhere else.");
if (prod && AGENTS_TOKEN && AGENTS_TOKEN.length < 16) { console.error("AGENTS_TOKEN is too short: use at least 16 characters (a random string of 48 or more is better)."); process.exit(1); }
if (prod && process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) { console.error("JWT_SECRET is too short: use at least 32 characters (a random string of 48 or more is better)."); process.exit(1); }
const SECRET = process.env.JWT_SECRET || (prod ? (console.error("JWT_SECRET is required in production."), process.exit(1))
  : (console.warn("JWT_SECRET is not set: using a temporary secret, so sign-ins end when the server restarts."), crypto.randomBytes(32).toString("hex")));
// Production: only the origins listed in CORS_ORIGIN (none by default, so the browser app must be served from this same address). Development: this machine only.
const ORIGIN = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",").map(x => x.trim()).filter(Boolean) : prod ? false : [/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
if (prod && !process.env.CORS_ORIGIN) console.warn("CORS_ORIGIN is not set: browsers on other origins are refused. This is right when this server also serves the client.");
// A browser connection from another site is refused: a cookie is sent with a WebSocket handshake from any page, so the origin is checked as well.
const originOk = (origin, host) => { if (!origin) return true; try { if (new URL(origin).host === host) return true; } catch { return false; }
  return Array.isArray(ORIGIN) && ORIGIN.some(o => (o instanceof RegExp ? o.test(origin) : o === origin)); };
const hostOf = q => (process.env.TRUST_PROXY && q.headers["x-forwarded-host"]) || q.headers.host;
const app = express(), server = http.createServer(app), io = new Server(server, { maxHttpBufferSize: whole(process.env.SOCKET_MAX_BYTES, 1000, 1e6, 10_000), cors: { origin: ORIGIN, credentials: true }, allowRequest: (q, cb) => cb(null, originOk(q.headers.origin, hostOf(q))) });
if (process.env.TRUST_PROXY && (!prod || /^[1-9]\d*$/.test(process.env.TRUST_PROXY))) app.set("trust proxy", /^\d+$/.test(process.env.TRUST_PROXY) ? +process.env.TRUST_PROXY : process.env.TRUST_PROXY); // set when a proxy or load balancer sits in front, so limits count real visitors; an invalid value is not passed on in production, where start-up refuses it
app.use(helmet({ contentSecurityPolicy: { useDefaults: false, directives: contentSecurityPolicy({ google: !!GOOGLE_CLIENT_ID }) }, crossOriginEmbedderPolicy: false,
  // Google's sign-in pop-up cannot answer a page that is cut off from it, and Google recommends that the page's origin is sent to its script.
  ...(GOOGLE_CLIENT_ID && { crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" }, referrerPolicy: { policy: "strict-origin-when-cross-origin" } }) }));
// Every request has an id, sent back and written beside any failure. The log line carries no address, name, body or query.
app.use((q, r, n) => { q.id = randomUUID(); r.set("x-request-id", q.id);
  r.on("finish", () => { if (r.statusCode >= 500) console.error(`request ${q.id}: ${q.method} ${q.route?.path || "unmatched"} ${r.statusCode}`); }); requests.run(q, n); });
// The same rule for the routes, before anything is read: a browser names the site a request comes from. One that names none (a plain read on this site, a script) goes on.
app.use("/api", (q, r, n) => (originOk(q.headers.origin, hostOf(q)) ? n() : r.status(403).json({ error: "That request did not come from the FocusFlow app." })));
app.use(cors({ origin: ORIGIN, credentials: true, exposedHeaders: ["x-token"] }), express.json({ limit: "100kb" }));
app.use("/api", (q, r, n) => { r.set("Cache-Control", "no-store"); n(); }); // nothing personal is kept by a browser cache or a shared one
// In production this server also serves the built client, so the headers above (including the content security policy) apply to the pages too.
const DIST = fileURLToPath(new URL("../client/dist", import.meta.url));
if ((prod || process.env.SERVE_CLIENT === "true") && existsSync(DIST)) app.use("/.well-known", express.static(DIST + "/.well-known", { index: false, setHeaders: res => res.setHeader("Cache-Control", "no-cache") })), app.use( /* security.txt: a folder that begins with a dot is otherwise not served */
  express.static(DIST, { setHeaders: (res, f) => res.setHeader("Cache-Control", f.endsWith("index.html") ? "no-cache" : "public, max-age=31536000, immutable") }));

// Limits. Sign-in is counted per address and per account; everything after sign-in per person, because a hostel or college can share one address.
// RATE_LIMIT_STORE=mongo keeps the counts in MongoDB so that every API process shares them. Without it, each process counts for itself.
let storeN = 0; const shared = () => (process.env.RATE_LIMIT_STORE === "mongo" ? { store: new MongoStore("rl" + storeN++ + ":", () => mongoose.connection.collection("ratelimits")) } : {});
const limiter = (windowMs, limit, error, key, more = {}) => rateLimit({ windowMs, limit, message: { error }, standardHeaders: "draft-7", legacyHeaders: false, ...(key && { keyGenerator: key }), ...shared(), ...more });
const byIp = q => ipKeyGenerator(q.ip || ""), byUser = q => "u:" + q.uid, WAIT = "Too many attempts. Wait a few minutes, then try again.";
const signInByIp = limiter(15 * 60e3, 100, WAIT, byIp, { skipSuccessfulRequests: true });
const signInByAccount = [limiter(15 * 60e3, 8, WAIT, q => byIp(q) + "|" + normEmail(q.body?.email), { skipSuccessfulRequests: true }),
  limiter(60 * 60e3, 150, WAIT, q => "e:" + normEmail(q.body?.email), { skipSuccessfulRequests: true })]; // 150 an hour: a guess rate that one machine cannot reach (it is held to 8 per 15 minutes above), so a stranger cannot lock someone out alone;
const registerByIp = limiter(60 * 60e3, 20, "Many accounts were created from this connection in the last hour. Try again later.", byIp);
// Uploads and the routes that call the model are counted per person and, more generously, per address.
const WORK = "Many files or requests came from this connection in the last hour. Try again later.";
const uploadByIp = limiter(60 * 60e3, 120, WORK, byIp), modelByIp = limiter(60 * 60e3, 120, WORK, byIp);
const perUser = limiter(15 * 60e3, 900, "Too many requests. Wait a moment, then try again.", byUser);
// The small writes of a study session (answers, notebook, preferences, look back, step) share one count for each person.
const writeLimit = limiter(60e3, whole(process.env.WRITES_PER_MINUTE, 1, 10000, 60), "Too many changes were sent in the last minute. Wait a moment, then try again.", byUser);
const refileLimit = limiter(60 * 60e3, whole(process.env.AGENTS_REFILE_PER_HOUR, 1, 10000, 10), "Many uploads were filed again in the last hour. Try again later.", byUser);
const uploadLimit = limiter(60 * 60e3, 15, "You have added many files in the last hour. Try again later.", byUser);
const checkLimit = limiter(60e3, 120, "Too many changes were sent in the last minute. Wait a moment, then try again.", byUser), pictureLimit = limiter(15 * 60e3, 400, "Too many requests. Wait a moment, then try again.", byUser);
const planLimit = limiter(60 * 60e3, 12, "The plan was rebuilt many times in the last hour. Try again later.", byUser);
const explainLimit = limiter(60 * 60e3, 10, "The Analyst and the Planner were asked many times in the last hour. Try again later.", byUser);
const askLimit = limiter(60e3, 30, "Many questions were asked in the last minute. Wait a moment, then try again.", byUser);
const deleteLimit = limiter(60 * 60e3, 8, "Too many attempts to delete the account. Try again later.", byUser, { skipSuccessfulRequests: true });
// The same figures as a sign-in from one address, and as the password asked for when an account is deleted.
const passwordByIp = limiter(15 * 60e3, 100, WAIT, byIp, { skipSuccessfulRequests: true }), passwordLimit = limiter(60 * 60e3, 8, WAIT, byUser, { skipSuccessfulRequests: true });
const MAX_DECKS = 40, MAX_BUSY = 2, MIN_TEXT = 200;

// Who is asking. A health check from the machine itself (outside production), or one that carries the agents token, gets the detail; anyone else gets only "ok".
const privileged = q => (AGENTS_TOKEN ? sameSecret(q.get("x-agents-token"), AGENTS_TOKEN) : false) || (!prod && ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(q.socket.remoteAddress));
app.get("/api/health", async (q, r) => {
  const database = mongoose.connection.readyState === 1;
  if (!privileged(q)) return r.status(database ? 200 : 503).json({ ok: database });
  // One call that shows every connection: this server, MongoDB, the agents service (and whether it holds a model key), and where files are kept.
  let agentsUp = false, model = null; try { const h = await (await fetch(AGENTS_URL + "/health", { headers: AGENTS_TOKEN ? { "x-agents-token": AGENTS_TOKEN } : {}, signal: AbortSignal.timeout(2000) })).json(); agentsUp = !!h.ok; model = h.key ? h.model : null; } catch {}
  r.json({ ok: database, server: true, database, agents: agentsUp, model, storage: S3_BUCKET ? "s3" : "disk", versions: { app: VERSION, node: process.versions.node, mongodb: mongoose.version } });
});
app.use("/api", (q, r, n) => mongoose.connection.readyState === 1 ? n()
  : r.status(503).json({ error: "The database is not connected. Check MONGO_URL in the server's .env file and that MongoDB is running." }));
const upload = multer({ defParamCharset: "utf8", limits: { fileSize: LIMITS.uploadMb * 1024 * 1024, files: 1, fields: 6, parts: 8, fieldSize: 100e3 } });
const s3 = S3_BUCKET ? new S3Client({ region: process.env.AWS_REGION || "ap-south-1", ...(S3_ENDPOINT && { endpoint: S3_ENDPOINT, forcePathStyle: true }) }) : null;
// Spaced repetition: FSRS (ts-fsrs), scheduled in whole days. The target retention is in fsrs.js: the library default, rising towards the exam.

const userSchema = new mongoose.Schema({ email: { type: String, unique: true, required: true, lowercase: true, trim: true }, hash: String,
  googleId: { type: String, unique: true, sparse: true }, // Google's fixed id for the person (sub). It is absent, never null, on an account that has not signed in with Google
  emailVerified: { type: Boolean, default: false }, tokenVersion: { type: Number, default: 0 }, // emailVerified: set only when Google has confirmed the address
  accepted: { type: new mongoose.Schema({ version: String, at: Date }, { _id: false }), default: undefined }, // the Terms and the Privacy notice: which version, and when. Absent on an account from before the box
  name: String, examDate: Date, exam: String, selfRatings: Array, planSettings: Object, language: { type: String, default: "English" }, plan: Object, planStart: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ }, timezone: String, rolloverHour: Number, stopHour: Number,
  preferences: { restDay: { type: String, enum: REST_DAYS, default: "none" }, dailyGoalMinutes: { type: Number, enum: DAILY_GOALS, default: DEFAULT_GOAL }, focusTimerMinutes: { type: Number, enum: FOCUS_MINUTES, default: 0 },
    reminderEnabled: { type: Boolean, default: false }, reminderTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, default: "18:00" }, methods: Object.fromEntries(Object.entries(METHODS).map(([k, on]) => [k, { type: Boolean, default: on }])) },
  lookBacks: [{ _id: false, date: String, worked: { type: String, enum: WORKED }, change: { type: String, enum: CHANGE } }], step: { type: new mongoose.Schema({ week: String, id: { type: String, enum: STEPS } }, { _id: false }), default: undefined }, reflections: [{ text: String, at: { type: Date, default: Date.now } }] });
// The day the learner's first plan began. A plan is made again each day from today, so its own first day moves; this date does not. An account from before this field uses the plan it has.
const firstDay = me => me?.planStart || me?.plan?.days?.[0]?.date || undefined;
userSchema.pre("validate", function () { if (!this.planStart) this.planStart = firstDay(this); });
const User = mongoose.model("User", userSchema);
// Every collection of a person's rows has an index that starts with the person, and one for each query that filters or sorts further (tests/indexes.test.mjs).
const deckSchema = new mongoose.Schema({ user: mongoose.Types.ObjectId, title: String, summary: String,
  outline: Array, mcqs: Array, status: String, refile: Boolean, /* cards are still to be filed under the syllabus */ pausedUntil: Date, pausedBy: String, pausedModels: [String], fileKey: String, coverage: Object, progress: Object, failure: Object, ext: String, usage: Object, fileHash: String, chapters: Array, startedAt: Date, formulas: Boolean, everyPage: Boolean, handwritten: Boolean, /* the model reads every page, and the learner checks each before a card is written */ agreed: Boolean, ask: Object, video: { type: String, match: VIDEO_ID }, /* the YouTube video its text came from */ solver: Object, tree: Array, prequestions: Array, notesIndex: Object, /* the search index of its text (intake/notes.js): { state, at, run, made, passages, tries, retryAt, why } */
  cards: [{ topic: String, q: String, a: String, topicId: String, ease: { type: Number, default: 2.5 }, interval: { type: Number, default: 0 },
    due: { type: Date, default: Date.now }, recheck: Date, memory: Object, src: Object, lastReview: String }] });
deckSchema.index({ user: 1, status: 1 });
const Deck = mongoose.model("Deck", deckSchema);
// The text of one uploaded file, page by page, with the route each page took: "local" (read from the file), "model" or "failed".
const materialSchema = new mongoose.Schema({ user: mongoose.Types.ObjectId, deck: { type: String, index: true }, unit: String, pages: Array, total: Number }); // total: the file's own number of pages, when only some chapters were chosen
materialSchema.index({ user: 1, deck: 1 });
const Material = mongoose.model("Material", materialSchema);
// What the model has already read or noted for this person, by the hash of what was sent, so that it is never paid for twice.
const noteSchema = new mongoose.Schema({ user: mongoose.Types.ObjectId, deck: String, hash: String, notes: String });
noteSchema.index({ user: 1, hash: 1 });
const ChunkNote = mongoose.model("ChunkNote", noteSchema);
// The passages of each upload with their vectors, from which the agents service's index files are made (intake/notes.js). run: the indexing that made them.
const passageSchema = new mongoose.Schema({ user: mongoose.Types.ObjectId, deck: String, run: String, place: Number, page: Number, text: String, vector: Buffer });
passageSchema.index({ user: 1, deck: 1, run: 1, place: 1 });
const Passage = mongoose.model("Passage", passageSchema);
// Index rows the agents service could not be asked to remove. account: the name of the index file, which is a hash and not an id; deck: "" for the whole file.
const removalSchema = new mongoose.Schema({ account: String, deck: String, at: Date }); removalSchema.index({ account: 1, deck: 1 }, { unique: true });
const Removal = mongoose.model("Removal", removalSchema);
const resultSchema = new mongoose.Schema({ user: mongoose.Types.ObjectId, topic: String, correct: Number,
  total: Number, confidentWrong: { type: Number, default: 0 }, attempt: String, at: { type: Date, default: Date.now } }, { autoIndex: false });
// One row per topic of one attempt. This is what stops two requests in two processes from both storing the same submission. It is built in housekeeping()
// (not automatically) so that rows duplicated before this index existed produce a clear warning instead of a silent failure.
resultSchema.index({ user: 1, attempt: 1, topic: 1 }, { unique: true, partialFilterExpression: { attempt: { $gt: "" } } });
resultSchema.index({ user: 1, at: 1 }); // the one above leaves out rows without an attempt
const Result = mongoose.model("Result", resultSchema);

// One row per answered question: what was chosen, how sure the student was, and the error type the student confirmed.
// The learner's own tag on a wrong answer. The last two are older tags still held in stored answers.
const ERROR_TYPES = ["did-not-know", "misread", "slip", "guess", "formula", "misconception", "missing-knowledge"];
const attemptSchema = new mongoose.Schema({ user: mongoose.Types.ObjectId, attempt: String, topic: String, deck: String, qIndex: Number,
  chosen: mongoose.Schema.Types.Mixed, right: Boolean, certainty: Number, errorType: String, kind: String, outcome: String, marks: Number, penalty: Number, at: { type: Date, default: Date.now },
  // A recall card: which one, what was typed, the verdict and what was missing, who gave it, the grade that went with it and the grade the learner chose.
  card: { type: String, maxlength: 24 }, typed: { type: String, maxlength: TYPED_MAX }, verdict: { type: String, enum: VERDICTS }, missing: { type: String, maxlength: 400 }, by: { type: String, enum: ["app", "model", "you"] }, suggested: { type: Number, min: 0, max: 3 }, grade: { type: Number, min: 0, max: 3 } });
attemptSchema.index({ user: 1, at: 1 }); attemptSchema.index({ user: 1, attempt: 1 }); attemptSchema.index({ user: 1, deck: 1, qIndex: 1 });
const Attempt = mongoose.model("Attempt", attemptSchema);
// What was typed for one showing of a card, and what came of checking it. The row is written before the model is asked, so that the same showing can never ask twice.
const cardCheckSchema = new mongoose.Schema({ user: { type: mongoose.Types.ObjectId, required: true }, showing: { type: String, required: true, maxlength: 70 }, attempt: { type: String, required: true, maxlength: 64 }, deck: { type: String, required: true, maxlength: 24 }, card: { type: String, required: true, maxlength: 24 },
  typed: { type: String, required: true, maxlength: TYPED_MAX }, asked: { type: Boolean, default: false }, verdict: { type: String, enum: VERDICTS }, missing: { type: String, maxlength: 400 }, by: { type: String, enum: ["app", "model"] }, why: { type: String, enum: ["session", "allowance", "failed"] }, at: { type: Date, default: Date.now } });
cardCheckSchema.index({ user: 1, showing: 1 }, { unique: true }); cardCheckSchema.index({ user: 1, attempt: 1 }); cardCheckSchema.index({ user: 1, deck: 1 }); cardCheckSchema.index({ user: 1, at: 1 });
cardCheckSchema.index({ at: 1 }, { expireAfterSeconds: 90 * 86400 }); // kept for 90 days; the answer itself stays with the others
const CardCheck = mongoose.model("CardCheck", cardCheckSchema);
// The marks of one paper under the learner's exam rule. One document per attempt; written with an upsert, so a repeat changes nothing.
const scoreSchema = new mongoose.Schema({ user: mongoose.Types.ObjectId, attempt: String, rule: String, exam: String, marks: Number, penalty: Number, net: Number, maxMarks: Number,
  correct: Number, wrong: Number, unattempted: Number, seconds: Number, planned: { type: Boolean, default: false }, /* the agents' order for this test is in the plan */ agreed: { type: Boolean, default: false }, at: { type: Date, default: Date.now } });
scoreSchema.index({ user: 1, at: 1 }); scoreSchema.index({ user: 1, attempt: 1 });
const Score = mongoose.model("Score", scoreSchema);
// A mock test under way: when the server saw it begin, when it ends (null: the exam has no known duration), the questions it holds, and the answers as they were given.
const PAPER_MAX = 200, PAPER_GRACE = 60_000; // questions in one paper; the time allowed for a slow connection after the end
const paperSchema = new mongoose.Schema({ user: { type: mongoose.Types.ObjectId, required: true }, attempt: { type: String, required: true, maxlength: 64 }, at: { type: Date, required: true }, endsAt: { type: Date, default: null }, minutes: { type: Number, min: 1, max: 600, default: null },
  questions: { type: Array, validate: v => v.length <= PAPER_MAX }, answers: { type: Array, validate: v => v.length <= PAPER_MAX }, closed: { type: Boolean, default: false } });
paperSchema.index({ user: 1, attempt: 1 }, { unique: true }); paperSchema.index({ user: 1, at: 1 });
const Paper = mongoose.model("Paper", paperSchema);
// What each job sent to the agents cost: model calls, retries, and whether the fallback model was used.
const agentCallSchema = new mongoose.Schema({ user: mongoose.Types.ObjectId, job: String, route: String, ok: Boolean, chars: Number, calls: Number, retries: Number, fallback: Boolean, model: String, ms: Number, status: Number, limit: String, cut: Number, // cut: answers that stopped at the output limit
  attempts: { type: [{ _id: false, seconds: Number, outcome: String, model: String }], default: undefined }, // one for each attempt: how long it waited, its HTTP status, "timeout" or "empty", and the model asked
  hash: String, deck: String, cached: Boolean, output: Object, at: { type: Date, default: Date.now } });
agentCallSchema.index({ user: 1, at: 1 }); agentCallSchema.index({ user: 1, hash: 1 }); agentCallSchema.index({ user: 1, deck: 1 });
agentCallSchema.index({ at: 1 }, { expireAfterSeconds: 90 * 86400 }); // kept for 90 days
const AgentCall = mongoose.model("AgentCall", agentCallSchema); // hash and output: the same material is not sent to the model twice; deck: what each upload cost
// The day's count of model calls (core/allowance.js). It holds no address and no account id, and it is neither deleted with an account nor part of the export: it lapses after 48 hours.
const allowanceSchema = new mongoose.Schema({ _id: String, used: Number, tried: Number, resetAt: Date, startedAt: Date });
allowanceSchema.index({ startedAt: 1 }, { expireAfterSeconds: 48 * 3600 });
const Allowance = mongoose.model("Allowance", allowanceSchema);
// A question the learner has reported, with one of four reasons (an older record holds free text). From the first report it is left out of their sessions, mock tests and
// mistake book, until the report is taken back; marks already given stay. question: its words, so that it is still found if the file is read again. scripts/reports.mjs lists them.
const reportSchema = new mongoose.Schema({ user: mongoose.Types.ObjectId, deck: String, qIndex: Number, question: String, reason: String, at: { type: Date, default: Date.now } });
reportSchema.index({ user: 1, deck: 1 });
const Report = mongoose.model("Report", reportSchema);
const REPORT_REASONS = ["wrong", "not-in-notes", "unclear", "repeated"];
// The mistake notebook: one entry for each question answered wrongly. question: its words, so that it is still found if a file is read again and its questions move.
// certainty is the level stored with the answer (1 to 3, or 0 when it was not said). lastTry: the id of the last redo, so that a double click counts once.
// How long a finished session took, in the browser's own measure of the time its page was in use. A paper's time is with its marks (Score).
const studySchema = new mongoose.Schema({ userId: { type: mongoose.Types.ObjectId, required: true }, attempt: { type: String, required: true, maxlength: 64 }, seconds: { type: Number, required: true, min: 0, max: 86400 }, at: { type: Date, default: Date.now } });
studySchema.index({ userId: 1, attempt: 1 }, { unique: true }); studySchema.index({ userId: 1, at: 1 });
const Study = mongoose.model("Study", studySchema);
const CHOSEN_MAX = 500; // the chosen answer is kept as the place of one option, or as a short string: "0,2" for several options, "9.8" for a number
const mistakeSchema = new mongoose.Schema({ userId: { type: mongoose.Types.ObjectId, required: true }, questionId: { type: String, required: true, maxlength: 60 }, materialId: { type: String, required: true, maxlength: 40 }, topic: { type: String, maxlength: 120 }, question: { type: String, maxlength: 600 },
  chosenAnswer: { type: mongoose.Schema.Types.Mixed, validate: { validator: v => (typeof v === "string" ? v.length <= CHOSEN_MAX : Number.isInteger(v) && v >= 0), message: "chosenAnswer must be the place of an option or a short string" } }, typed: { type: String, maxlength: TYPED_MAX }, missing: { type: String, maxlength: 400 }, /* the last two: an entry about a card */ certainty: { type: Number, enum: [0, 1, 2, 3], default: 0 }, cause: { type: String, enum: [...CAUSES, null], default: null }, note: { type: String, trim: true, maxlength: NOTE_MAX, default: "" }, retryAt: { type: Date, required: true },
  correctStreak: { type: Number, min: 0, max: 2, default: 0 }, clearedAt: { type: Date, default: null }, wrongAt: Date, lastTry: { type: String, maxlength: 80 }, createdAt: { type: Date, default: Date.now } });
mistakeSchema.index({ userId: 1, clearedAt: 1, retryAt: 1 }); mistakeSchema.index({ userId: 1, questionId: 1 }, { unique: true });
const Mistake = mongoose.model("Mistake", mistakeSchema);
// What was answered: an option for single choice, several for multiple select, a number for a numerical question; null or -1 if left.
const cleanResponse = a => {
  if (a.type === "msq") { const chosen = [...new Set((Array.isArray(a.chosen) ? a.chosen : []).filter(x => Number.isInteger(x) && x >= 0 && x < 10))].sort(); return { type: "msq", chosen: chosen.length ? chosen : null }; }
  if (a.type === "nat") { const x = typeof a.chosen === "number" || (typeof a.chosen === "string" && a.chosen.trim()) ? Number(a.chosen) : NaN; return { type: "nat", chosen: Number.isFinite(x) ? x : null }; }
  return { type: "mcq", chosen: Number.isFinite(+a.chosen) ? Math.floor(+a.chosen) : -1 };
};
const cleanAnswers = list => (Array.isArray(list) ? list : []).slice(0, 200).filter(a => a && typeof a === "object").map(a => ({ topic: plain(a.topic, 120), deck: str(a.deck, 40), ...(a.kind === "recall" && typeof a.card === "string" && oid(a.card) && { card: a.card }),
  qIndex: Number.isFinite(+a.i) ? Math.floor(+a.i) : -1, ...cleanResponse(a), right: !!a.right,
  certainty: [1, 2, 3].includes(+a.level) ? +a.level : 0, errorType: ERROR_TYPES.includes(a.errorType) ? a.errorType : undefined, kind: a.kind === "recall" ? "recall" : "mixed" })).filter(a => a.topic && !reserved(a.topic)); // certainty 0 is kept: the learner chose not to say how sure they were
const saveAnswers = (uid, attempt, list, extra = []) => Attempt.insertMany(cleanAnswers(list).map((a, i) => ({ ...a, ...(extra[i] || {}), user: uid, attempt })));
// Marks a paper under the learner's exam rule. The right answer is read from the learner's own decks, not from what the browser says it was.
async function scoreAnswers(me, answers) {
  const list = cleanAnswers(answers), ids = [...new Set(list.filter(a => a.kind === "mixed" && oid(a.deck)).map(a => a.deck))];
  const decks = ids.length ? await Deck.find({ user: me._id, _id: mongoose.trusted({ $in: ids }) }) : [], byId = new Map(decks.map(d => [String(d._id), d]));
  const mixed = list.map((a, i) => [a, i]).filter(([a]) => a.kind === "mixed"), rule = ruleFor(me.exam);
  const items = mixed.map(([a]) => { const m = byId.get(a.deck)?.mcqs?.[a.qIndex], type = m?.type || (m ? "mcq" : a.type);
    const response = type === "mcq" ? (a.chosen >= 0 ? a.chosen : null) : a.chosen;
    // A question that can no longer be found (its material was deleted) is scored from the answer the browser recorded.
    const key = m ? m.answer : !a.right ? (type === "mcq" ? -1 : type === "msq" ? [] : null) : type === "nat" ? a.chosen : response;
    return { q: { type, answer: key, marks: m?.marks }, response, certainty: a.certainty }; });
  const score = scoreTest(rule, items), extra = list.map(() => ({}));
  mixed.forEach(([, i], k) => { const x = score.questions[k]; extra[i] = { outcome: x.outcome, right: x.outcome === "correct", marks: x.net, penalty: x.penalty }; });
  return { list, score, extra, rule };
}
const accountId = uid => new mongoose.Types.ObjectId(String(uid)); // an aggregation does not turn a string into an id, as a query does
// How many answers one account may keep, and as many topic totals. The count is read before the write, so requests at the same moment can pass it by one batch each.
const MAX_ANSWERS = whole(process.env.MAX_STORED_ANSWERS, 1, 1e7, 50_000);
const FULL_ANSWERS = { error: `Your account has reached the limit of ${MAX_ANSWERS} stored answers. Delete an upload to remove the answers given to it, then try again.`, code: "full" };
const roomForAnswers = async (uid, answers, totals = 0) => (await Promise.all([[Attempt, answers], [Result, totals]].map(([M, n]) => !n || M.countDocuments({ user: uid }, { limit: MAX_ANSWERS }).then(held => held + n <= MAX_ANSWERS)))).every(Boolean);

// A sign-in lasts seven days. It is kept in a cookie that the page cannot read (HttpOnly, SameSite=Strict, Secure in production) and is renewed once it is a day old.
// A script or a test may send it as "Authorization: Bearer <token>" instead. The token carries the account's token version, so it stops working when the account signs out,
// when its password is changed, or when the account is deleted. It also carries the time of the sign-in (st), which a renewal keeps unchanged.
const COOKIE = "ff_session", WEEK = 7 * 86400, now_s = () => Math.floor(Date.now() / 1000);
// However often it is renewed, a session ends this long after its sign-in, and the person signs in again.
const SESSION_MAX = whole(process.env.SESSION_MAX_DAYS || undefined, 1, 3650, 30) * 86400;
const COOKIE_OPTIONS = { httpOnly: true, sameSite: "strict", secure: prod, path: "/" };
const sign = (id, v, st) => jwt.sign({ uid: String(id), v: v || 0, st: st || now_s() }, SECRET, { algorithm: "HS256", expiresIn: WEEK });
const profile = u => ({ email: u.email, name: u.name, examDate: u.examDate, planStart: firstDay(u) || null, exam: u.exam, language: u.language, timezone: u.timezone, rolloverHour: u.rolloverHour ?? DEFAULT_ROLLOVER, stopHour: u.stopHour ?? DEFAULT_STOP, preferences: prefsOf(u), hasPassword: !!u.hash, accepted: !!u.accepted, scoring: (({ id, label, line, provisional, note }) => ({ id, label, line, provisional, note }))(ruleFor(u.exam)) });
const issue = (res, u, st) => { const t = sign(u.id, u.tokenVersion, st); res.cookie(COOKIE, t, { ...COOKIE_OPTIONS, maxAge: WEEK * 1000 }); return { token: t, user: profile(u) }; };
// The answer to a sign-in. The token is in the cookie, which no script on the page can read, and stays out of the body: only a script or test that sends this header is given it.
const signedIn = (q, r, u, st) => { const { token, user } = issue(r, u, st); return { user, ...(q.get("x-want-token") === "1" && { token }) }; };
async function who(raw) { const p = jwt.verify(String(raw || ""), SECRET, { algorithms: ["HS256"] });
  if (p.aud) throw Object.assign(new Error("not a session"), { name: "JsonWebTokenError" }); // a room ticket is not a sign-in
  const u = oid(p.uid) ? await User.findById(p.uid).select("tokenVersion").lean() : null;
  if (!u || (u.tokenVersion || 0) !== (p.v || 0)) throw new Error("revoked");
  const st = p.st || p.iat, ends = st + SESSION_MAX; if (now_s() >= ends) throw new Error("revoked");
  return { uid: p.uid, iat: p.iat, exp: Math.min(p.exp, ends), st, v: u.tokenVersion || 0 }; }
const auth = async (req, res, next) => {
  try {
    const header = req.headers.authorization, b = bearer(header);
    if (header && !b) throw Object.assign(new Error("scheme"), { name: "JsonWebTokenError" }); // only exactly "Bearer <token>"
    req.viaCookie = !b; const w = await who(b || cookie(req.headers.cookie, COOKIE));
    // A cookie travels with every request the browser makes to this site, including ones a page on another site starts. A change made with a cookie must also carry the app's own header.
    if (req.viaCookie && !SAFE_METHODS.has(req.method) && req.get(CSRF_HEADER) !== CSRF_VALUE) return res.status(403).json({ error: "That request did not come from the FocusFlow app." });
    req.uid = w.uid; req.st = w.st; req.exp = w.exp;
    if (now_s() - w.iat > 86400) { const t = sign(w.uid, w.v, w.st); if (req.viaCookie) res.cookie(COOKIE, t, { ...COOKIE_OPTIONS, maxAge: WEEK * 1000 }); else res.setHeader("x-token", t); }
  } catch (e) { if (!["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(e.name) && e.message !== "revoked") throw e; if (req.viaCookie) res.clearCookie(COOKIE, COOKIE_OPTIONS); return res.status(401).json({ error: "Sign in to continue." }); }
  next(); };
const guard = [auth, perUser];
// The study date: the learner's calendar date, except that the hours before their rollover hour still belong to the day before.
const localDate = (me, now = Date.now()) => studyDate(now, me?.timezone, me?.rolloverHour);
const cleanTopics = list => (Array.isArray(list) ? list : []).slice(0, 50).filter(t => t && typeof t === "object").map(t => { const total = Math.min(200, Math.max(1, Math.floor(+t.total || 0))), correct = Math.min(total, Math.max(0, Math.floor(+t.correct || 0))), cw = Math.min(total, Math.max(0, Math.floor(+t.confidentWrong || 0)));
  return { topic: plain(t.topic, 120), correct, total, confidentWrong: cw }; }).filter(t => t.topic && !reserved(t.topic));
// A message written for the learner. Any other error is logged and the learner sees a general one, so database or library text never reaches the screen.
class UserError extends Error {}
// The file itself cannot be read, or holds nothing to study. Only this blames the file on screen.
class FileError extends UserError {}
// A video without captions: there is nothing to read, and the learner may paste notes in its place.
class CaptionsError extends UserError {}
// The agents service or the model did not answer (a timeout, 429 or 5xx). last: how the last attempt ended.
class ServiceError extends UserError { last = null; }
// The setup is wrong (a refused Gemini key, or AGENTS_TOKEN differing between the two services): trying again cannot help.
const NOT_CONFIGURED = "Study agents are not set up correctly. This is not a problem with your file. Your file is kept.";
class ConfigError extends ServiceError { constructor() { super(NOT_CONFIGURED); } }
const NO_ANSWER = "The study agents did not answer in time. Your file is kept. Try again in a few minutes.";
const refusedKey = outcome => outcome === "401" || outcome === "403";
// What kind of failure the learner is told of. The HTTP status and the model stay on this side.
const busyOutcome = outcome => /^(429|5\d\d|timeout|no connection|empty)$/.test(outcome || "");
const classOf = e => (e instanceof ConfigError ? "not_configured" : e instanceof ServiceError && busyOutcome(e.last?.outcome) ? "busy" : e instanceof FileError ? "file_problem" : e instanceof CaptionsError ? "no_captions" : "unknown");
// A stored upload as the browser gets it: no attempt record and no model names. Records written before the classes are given theirs here.
const OLD_CAUSES = { service: "busy", file: "file_problem", other: "unknown", fault: "unknown" };
const publicDeck = deck => {
  const d = { ...(deck.toObject?.() || deck) }; delete d.pausedModels; delete d.usage; if (d.notesIndex) d.notesIndex = { state: d.notesIndex.state }; if (!d.failure) return d;
  const { last, cause, error } = d.failure, is = refusedKey(last?.outcome) ? "not_configured" : OLD_CAUSES[cause] || cause;
  return { ...d, failure: { cause: is, error: is === "not_configured" ? NOT_CONFIGURED : error } };
};
// A job stopped by a daily allowance: ours (AGENTS_DAILY_CALLS) or Gemini's. The file is kept and read again after resetAt.
class LimitError extends UserError { constructor(message, by, resetAt, models) { super(message); Object.assign(this, { by, resetAt, models }); } } // models: those whose daily quota is gone, when the limit is Gemini's
// What is logged about a fault: its kind, its code and the route, and nothing else. An error's message or fields can hold what the learner sent (an email address in a
// duplicate-key error, text from a file), so they are never written. The route is the pattern ("/api/auth/register"), found through the request the fault happened in.
const requests = new AsyncLocalStorage();
const fault = (what, e, level = "error") => console[level](`${what}: ${e?.name || "Error"}${e?.code !== undefined ? ` ${e.code}` : ""}${requests.getStore()?.route?.path ? ` on ${requests.getStore().route.path}` : ""}`);
const shown = (e, fallback) => { if (e instanceof UserError) return e.message; fault(fallback, e); return fallback; };
// While a job runs, the agents are asked whether they are waiting to try the model again, so that the person can be told.
const POLL_MS = +process.env.AGENTS_POLL_MS || 1000, agentHeaders = () => (AGENTS_TOKEN ? { "x-agents-token": AGENTS_TOKEN } : {});
const watchJob = (job, retrying, progress) => { let seen = 0, at = 0, done = false;
  const timer = setInterval(async () => { try { const s = await (await fetch(`${AGENTS_URL}/jobs/${job}`, { headers: agentHeaders(), signal: AbortSignal.timeout(2000) })).json();
    if (!done && s.status === "retrying" && s.attempt !== seen) { seen = s.attempt; retrying?.({ attempt: s.attempt, of: s.of }); }
    if (!done && s.status === "queued" && `q${s.ahead}` !== seen) { seen = `q${s.ahead}`; retrying?.({ queued: s.ahead }); } // waiting in the agents' one model queue
    if (!done && s.page && s.page !== at) { at = s.page; progress?.({ page: s.page, of: s.pages }); } } catch { /* the job's own answer reports failures */ } }, POLL_MS).unref(); // a poll alone does not keep the process alive
  return () => { done = true; clearInterval(timer); }; };
// Model calls one account may complete in its calendar day (a short upload is four: the Summariser, the Quiz agent, the second check and the topic tags). Only completed calls count;
// a separate, larger cap on attempts (failures included) guards against abuse. Both reset at midnight in the learner's time zone. The calls a request is known to make are
// reserved before it is sent (CALLS_OF); retries are counted when it ends, so the last request of a day can pass the limit slightly.
const CALLS_OF = { "/summarise": 2, "/explain-plan": 2 }; // the Summariser and the Quiz agent; the Analyst and the Planner. Every other request makes one
const DAILY_CALLS = whole(process.env.AGENTS_DAILY_CALLS, 1, 100000, 60), DAILY_ATTEMPTS = whole(process.env.AGENTS_DAILY_ATTEMPTS, 1, 1000000, DAILY_CALLS * 3);
// Model calls the whole service may make in a day, failures included, counted from midnight in India. Production start-up is refused without a salt of its own.
const SERVICE_CALLS = whole(process.env.AI_DAILY_GLOBAL_LIMIT || undefined, 1, 1e9, 2000), keyOfPerson = email => counterKey(email, process.env.ALLOWANCE_SALT || "development");
// A file is read page by page within the agents service's own limit (EXTRACT_SECONDS, 300 by default); the API waits a minute longer.
// Writing from a long text may take the agents service 150 seconds for each call, and 90 for a busy model (gemini.py, service.py).
const WRITE_MS = { "/summarise": 420_000, "/quiz": 270_000, "/check-answer": 30_000 }; // the last: a learner is waiting for it, and can mark the card instead
const READ_MS = (whole(process.env.EXTRACT_SECONDS, 10, 3600, 300) + 60) * 1000;
const GEMINI_ZONE = "America/Los_Angeles"; // Gemini's per-day quotas reset at midnight Pacific time
async function allowance(uid) {
  const me = await User.findById(uid).select("email timezone").lean(), now = Date.now(), { start, reset } = dayBounds(now, me?.timezone);
  const [day, rows] = await Promise.all([me && Allowance.findOne({ _id: keyOfPerson(me.email), resetAt: mongoose.trusted({ $gt: new Date(now) }) }).lean(), AgentCall.find({ user: uid, at: mongoose.trusted({ $gte: new Date(start) }) }).select("cut").lean()]);
  const used = day?.used || 0; return { used, total: DAILY_CALLS, left: Math.max(0, DAILY_CALLS - used), tried: day?.tried || 0, cut: rows.reduce((n, x) => n + (x.cut || 0), 0), attempts: DAILY_ATTEMPTS, resetAt: day?.resetAt || new Date(reset) };
}
// Reserves a request's calls (n) from the person's day and from the service's, or throws a LimitError. Returns what corrects both when the request has ended:
// the calls that were made, and how many of them were completed.
const once = f => { let done = false; return (...a) => { if (done) return null; done = true; return f(...a); }; };
async function holdCall(uid, n = 1) {
  const me = await User.findById(uid).select("email timezone").lean(); if (!me) throw new UserError("account deleted, job stopped");
  const key = keyOfPerson(me.email), full = async (id, reset, message, by) => new LimitError(message, by, (await Allowance.findOne({ _id: id }).lean())?.resetAt || reset);
  const day = new Date(dayBounds(Date.now(), me.timezone).reset), mine = Math.min(n, DAILY_CALLS), every = Math.min(n, SERVICE_CALLS), own = await reserve(Allowance, key, { used: DAILY_CALLS, tried: DAILY_ATTEMPTS }, day, mine);
  if (!own) throw await full(key, day, "Today's allowance for the study agents is used up. Reviews, your plan and tests already made still work.", "ours");
  let all; const allDay = new Date(dayBounds(Date.now()).reset);
  try { all = await reserve(Allowance, SERVICE, { used: SERVICE_CALLS, tried: Infinity }, allDay, every); if (!all) throw await full(SERVICE, allDay, SERVICE_FULL, "service"); }
  catch (e) { await settle(Allowance, own, -mine, -mine); throw e; }
  return (completed, made) => Promise.all([settle(Allowance, own, completed - mine, made - mine), settle(Allowance, all, made - every, made - every)]);
}
const SERVICE_FULL = "FocusFlow has reached its limit of model calls for today. Reviews, your plan and tests already made still work.";
const PAUSED = "Paused: today's allowance for the study agents is used up. This file will be retried after it resets.";
// The tokens one request to the agents used, added to its upload under the stage (the route) and written to the log. Numbers only.
const TOKEN_COUNTS = ["prompt", "output", "thinking", "cached"];
const noteUsage = (deck, path, rows) => {
  if (!deck || !Array.isArray(rows) || !rows.length) return;
  const stage = path.split("?")[0].slice(1), sum = Object.fromEntries(TOKEN_COUNTS.map(k => [k, rows.reduce((n, x) => n + (Number.isSafeInteger(x?.[k]) && x[k] > 0 ? x[k] : 0), 0)]));
  console.log(`usage deck=${deck} stage=${stage} calls=${rows.length} ${TOKEN_COUNTS.map(k => `${k}=${sum[k]}`).join(" ")}`);
  Deck.updateOne({ _id: deck }, { $inc: Object.fromEntries([["calls", rows.length], ...Object.entries(sum)].map(([k, n]) => [`usage.${stage}.${k}`, n])) }).catch(e => fault("token use not recorded:", e));
};
// raw: the file itself is the body; such answers are large and are not kept. free: no model call, so no limit and no record.
// The agents service reads one file at a time for each account. It is told which requests belong together, not whose they are.
const accountKey = uid => crypto.createHash("sha256").update("reader:" + uid).digest("hex").slice(0, 32);
// unkept: the request and its answer are the learner's own words, so neither they nor a hash of them is stored. held: a call already reserved, given back here.
const agents = async (path, body, { uid, retrying, deck, progress, raw, free, unkept, held } = {}) => {
  // The same request from the same person is answered from the stored result: no call, and nothing counted against the day.
  const hash = unkept ? undefined : crypto.createHash("sha256").update(path + "\n" + JSON.stringify(body)).digest("hex");
  const hit = raw || unkept ? null : await AgentCall.findOne({ user: uid, hash, ok: true, cached: false }).sort({ at: -1 }).lean();
  if (hit?.output) { await AgentCall.create({ user: uid, job: crypto.randomUUID(), route: path, ok: true, calls: 0, retries: 0, fallback: false, model: hit.model, ms: 0, hash, deck, cached: true }); return structuredClone(hit.output); }
  const release = held || (free ? null : await holdCall(uid, CALLS_OF[path]).catch(async e => { if (e instanceof LimitError) await AgentCall.create({ user: uid, route: path, ok: false, calls: 0, status: 429, limit: e.by, deck }).catch(() => {}); throw e; }));
  let r, output, lost, refusal = {}; const job = crypto.randomUUID(), began = Date.now(), stop = (retrying || progress) && watchJob(job, retrying, progress);
  const costOf = () => { try { return JSON.parse(r?.headers.get("x-agent-call") || "{}"); } catch { return {}; } }; // without the figures, if they cannot be read
  // The agents report each attempt on the model. When a failure comes with no report, the request to the agents service is the one attempt.
  const attemptsOf = cost => (cost.attempts?.length ? cost.attempts : output ? undefined : [{ seconds: Math.round((Date.now() - began) / 100) / 10, outcome: lost || String(r.status) }]);
  const lose = e => { lost = e.name === "TimeoutError" ? "timeout" : "no connection"; console.warn(`agents ${path.split("?")[0]}: ${lost}. Check that the agents service is running at AGENTS_URL.`); return new ServiceError(NO_ANSWER); };
  // Failed calls give the person's place back; a call that was completed before a later one of the same request failed stays counted. A request with no figures counts as one call if it was answered or timed out, and as none if it never arrived.
  const settled = () => { const told = costOf().calls, made = Number.isInteger(told) && told >= 0 ? told : output || lost === "timeout" ? 1 : 0;
    return release?.(output && !output.partial ? made : Math.min(made, whole(refusal.completed, 1, 100, 0)), made).catch(e => fault("allowance not corrected:", e)); };
  const record = () => { if (free) return; const cost = costOf(), attempts = attemptsOf(cost);
    noteUsage(deck, path, cost.usage);
    // partial: the model call failed and only what was done without it came back, so it is neither counted as completed nor reused
    return AgentCall.create({ user: uid, job, route: path, ok: !!output && !output.partial, ...(typeof body?.text === "string" && { chars: body.text.length }), calls: cost.calls, retries: cost.retries, fallback: !!cost.fallback, model: cost.model, ...(cost.cut && { cut: cost.cut }), ...(attempts && { attempts }), ms: Date.now() - began, hash, deck, cached: false, status: r?.status, ...((r?.headers.get("x-agent-limit") || cost.limit) && { limit: r.headers.get("x-agent-limit") || cost.limit }), output: raw || unkept ? undefined : output }).catch(e => fault("agent call not recorded:", e)); };
  try {
    try { r = await fetch(AGENTS_URL + path, { method: "POST", headers: { "content-type": raw ? "application/octet-stream" : "application/json", "x-job-id": job, ...(uid && { "x-account": accountKey(uid) }), ...agentHeaders() }, body: raw || JSON.stringify(body), signal: AbortSignal.timeout(path.startsWith("/extract") ? READ_MS : WRITE_MS[path] || 180000) }); }
    catch (e) { throw lose(e); }
    finally { stop?.(); }
    if (r.status === 401) { console.warn("The agents service refused the request. Check that AGENTS_TOKEN is the same in the API and the agents service."); throw new ConfigError(); }
    if (!r.ok) refusal = (await r.json().catch(() => null)) || {};
    if (r.status === 429 && r.headers.get("x-agent-limit") === "gemini-day") throw new LimitError("Gemini's daily allowance is used up. Reviews, your plan and tests already made still work.", "gemini", new Date(dayBounds(Date.now(), GEMINI_ZONE).reset), costOf().spent);
    if (!r.ok) { const d = refusal.detail;
      if (costOf().setup || refusedKey(costOf().attempts?.at(-1)?.outcome)) throw new ConfigError();
      const Kind = r.status === 429 || r.status >= 500 ? ServiceError : typeof d === "string" && /^\/(extract|read-pages)/.test(path) ? FileError : UserError;
      throw new Kind(typeof d === "string" ? d : "Something went wrong on the server. Try again."); }
    try { return (output = await r.json()); } catch (e) { throw lose(e); }
  } catch (e) { if (e instanceof ServiceError) e.last = attemptsOf(costOf()).at(-1); if (refusal.kept) e.kept = refusal.kept; throw e; } // kept: the summary, when only the quiz failed
  finally { record(); await settled(); } };

// Requests about the search index: no model call, so no allowance and no record. Nothing of what is sent is logged.
const NOTES_MS = whole(process.env.NOTES_TIMEOUT_MS, 1000, 600_000, 120_000);
const notesCall = async (path, body) => {
  const r = await fetch(AGENTS_URL + path, { method: "POST", headers: { "content-type": "application/json", ...agentHeaders() }, body: JSON.stringify(body), signal: AbortSignal.timeout(NOTES_MS) })
    .catch(e => { throw Object.assign(new Error("no answer"), { why: e.name === "TimeoutError" ? "timeout" : "no connection" }); });
  if (!r.ok) throw Object.assign(new Error("refused"), { why: `HTTP ${r.status}` }); return r.json(); };
const notes = notesIndex({ Deck, Material, Passage, Removal, call: notesCall, keyOf: accountKey, fault });
// NOTES_INDEX=off stops the indexing of uploads; what is deleted is still removed from the index. The unit tests do either only where they set it.
const INDEXED = !!process.env.NOTES_INDEX || !TEST, INDEXING = INDEXED && process.env.NOTES_INDEX !== "off", indexSoon = deck => { if (INDEXING) notes.soon(deck); };

// The starter timetable is built without a model, so a plan exists as soon as material and an exam date do.
// The Planner agent replaces it after the first mock test, when there are scores to plan from.
// Its topics are the learner's own, the most cards first.
const starterTopics = decks => { const count = new Map(); decks.forEach(k => k.cards.forEach(c => count.set(c.topic, (count.get(c.topic) || 0) + 1))); return [...count.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]); };
const starterFor = (me, decks) => { const topics = starterTopics(decks); return topics.length && me.examDate ? starterPlan({ topics, today: localDate(me), last: me.examDate.toISOString().slice(0, 10) }) : null; };
// The planner (planner.js) works from a syllabus where there is one for the exam, else from the topics of the learner's own material.
// Files each new card under a unit of the learner's syllabus, in batches of what the tagger takes, each saved before the next. The agents service files
// what it can on this machine and asks the model only about the cards it is not sure of, in one call a batch at most. An id the file does not have is
// ignored, and a card left without one is "unmapped". The upload does not depend on it: a failed batch leaves the upload flagged for a refile.
// How many cards one /tag call takes is the agents service's limit, asked of it once. 0 while it does not answer.
let batchSize = 0;
const tagBatch = async () => {
  if (!batchSize) try { const h = await (await fetch(AGENTS_URL + "/health", { headers: agentHeaders(), signal: AbortSignal.timeout(2000) })).json(); if (Number.isInteger(h.tagBatch) && h.tagBatch > 0) batchSize = h.tagBatch; } catch { /* asked again next time */ }
  return batchSize;
};
async function tagCards(me, deck, meta) {
  const id = filingFor(me); if (!id || !deck.cards?.length) return;
  const units = loadSyllabus(id).units, known = new Set(units.map(u => u.id)), topics = units.map(u => ({ id: u.id, title: u.title, topics: u.topics }));
  let failed = false, localOnly = false;
  deck.refile = true; // stays so if the process stops between two batches
  const size = await tagBatch(); if (!size) { fault("cards not filed under topics:", new ServiceError(), "warn"); return void (await deck.save()); }
  for (const batch of groups(deck.cards, size)) {
    try {
      const out = await agents("/tag", { topics, cards: batch.map(c => ({ topic: c.topic, q: c.q })), ...(localOnly && { localOnly }) }, { ...meta, free: localOnly });
      for (const t of out?.tags || []) if (known.has(t.topicId) && batch[t.card]) batch[t.card].topicId = t.topicId;
      if (out?.partial) failed = localOnly = true; // the model step failed: the other batches are filed on this machine only
    } catch (e) { fault("cards not filed under topics:", e, "warn"); failed = true; break; }
    await deck.save();
  }
  deck.refile = failed; await deck.save();
}
// Only one GATE paper has a syllabus file so far (Computer Science).
const SYLLABUS_FOR = { JEE: "jee_main.2027", GATE: "gate_cs.2027" };
// The syllabus file that cards are filed under, if there is one. A change of it is answered with refile: true, and the client files the older uploads.
const filingFor = me => { const id = me?.planSettings?.syllabus || SYLLABUS_FOR[me?.exam]; return SYLLABUS_IDS.includes(id) ? id : null; };
const materialTopics = decks => [...new Set(decks.flatMap(d => d.cards.map(c => c.topic)))].filter(Boolean).map(t => ({ id: t, name: t, weight: null }));
// What the stored answers say (analyst.js), under the units of one syllabus where the cards are tagged.
async function analysisFor(me, syllabus) {
  const units = SYLLABUS_IDS.includes(syllabus) ? loadSyllabus(syllabus).units : [], now = new Date();
  const [answers, decks] = await Promise.all([Attempt.aggregate(answerTotals(accountId(me._id), now)), units.length ? Deck.find({ user: me._id, status: "ready" }) : []]);
  return { units, ...analyse(answers, now, unitsByName(decks, new Set(units.map(u => u.id)))) };
}
const masteryRows = list => list.map(t => ({ topic: t.id, correct: t.accuracy * t.attempts, total: t.attempts }));
const syllabusOf = me => me.planSettings?.syllabus || SYLLABUS_FOR[me.exam] || "material";
const evidence = (t, units) => ({ topic: units.find(u => u.id === t.id)?.title || t.id, attempts: t.attempts, correct: t.correct, accuracy: t.accuracy, confidentErrors: t.confidentErrors });
async function draft(me, input = {}) {
  const syllabus = input.syllabus || SYLLABUS_FOR[me.exam] || "material", timezone = me.timezone || "Asia/Kolkata";
  const topics = syllabus === "material" || syllabus === "none" ? materialTopics(await Deck.find({ user: me._id, status: "ready" })) : loadSyllabus(syllabus).units;
  const deadline = input.deadline || me.examDate; if (!deadline) return null;
  const mastery = masteryFrom(topics, masteryRows((await analysisFor(me, syllabus)).topics), table(me.selfRatings || []));
  return buildPlan(topics, mastery, new Date(), deadline, { timezone, startDate: localDate(me), studied: table(input.studied || []), ...(input.hoursPerDay && { hoursPerDay: input.hoursPerDay }), ...(input.hoursPerTopic && { hoursPerTopic: input.hoursPerTopic }) });
}
// A plan made again from what remains. Days marked complete count as studied; a change the learner made to today or a later day is kept;
// an earlier day that was not completed is simply planned again, so nothing is ever shown as overdue.
async function replan(me, input) {
  me.planStart ||= firstDay(me); // kept before the plan that holds it is replaced
  const today = localDate(me), old = me.plan, studied = new Map(input.studied || []);
  // A completed day stays in the plan. It is counted once: on the first rebuild after it.
  for (const d of old?.days || []) if (d.status === "done" && d.date < today && !(old.source === "planner" && d.date < old.builtOn)) for (const t of d.tasks || []) if (t.topicId) studied.set(t.topicId, (studied.get(t.topicId) || 0) + t.minutes);
  const next = { ...input, studied: [...studied] }, out = await draft(me, next); if (!out) return null;
  const changed = ownDays(old, today);
  return { source: "planner", builtOn: today, ...missedOn(old, today), weakTopics: [], days: [...pastDays(old, today).filter(d => d.status), ...out.days.map(d => changed.get(d.date) || d)], feasibility: out.feasibility, input: next };
}
// What the learner chose in Settings. A date-time or goal that has passed is dropped, and the plan is worked back from the exam date again.
const chosen = me => { const s = me.planSettings || {}, deadline = s.deadline && new Date(s.deadline.at) > new Date() ? s.deadline : null;
  return { syllabus: s.syllabus, hoursPerDay: s.hoursPerDay, hoursPerTopic: s.hoursPerTopic, deadline }; };
const planInput = me => (me.plan?.source === "planner" ? { ...me.plan.input, deadline: chosen(me).deadline } : chosen(me));
async function currentPlan(me) {
  const today = localDate(me); if (!me?.plan || (me.plan.source !== "planner" && me.plan.source !== "starter") || me.plan.builtOn >= today) return;
  if (me.plan.source === "starter") { // worked out again only when a day was missed
    if (!me.examDate || !missedDays(me.plan, today).length) return;
    const plan = afterMissed(me.plan, { topics: starterTopics(await Deck.find({ user: me._id, status: "ready" })), today, last: me.examDate.toISOString().slice(0, 10) }); if (!plan) return;
    me.planStart ||= firstDay(me); me.plan = plan; await me.save(); return;
  }
  const next = await replan(me, me.plan.input || {}); if (!next) return;
  Object.assign(next, { note: me.plan.note, weakTopics: me.plan.weakTopics || [], ...(me.plan.madeAfter && { madeAfter: me.plan.madeAfter }) }); // no deadline left to plan towards: the stored plan stays
  const order = (me.plan.agents?.order || []).filter(x => x.date >= today); // what the Planner ordered holds until its days are over
  if (order.length) Object.assign(next, { days: applyOrder(next.days, order, today), agents: { ...me.plan.agents, order } });
  me.plan = next; await me.save();
}
// force: the exam date changed, so a plan built for the old date (an agent's, or one the learner edited) no longer fits and is replaced by a new starter plan.
const refreshStarter = async (uid, { force = false } = {}) => { const me = await User.findById(uid);
  if (me?.plan?.source === "planner") { if (!force || !me.examDate) return false; me.plan = await replan(me, { ...me.plan.input, deadline: null }); await me.save(); return true; }
  if (!me?.examDate || (!force && me.plan && (me.plan.source !== "starter" || me.plan.edited))) return false;
  me.planStart ||= firstDay(me); const plan = starterFor(me, await Deck.find({ user: uid, status: "ready" })); if (!plan && !(force && me.plan)) return false; me.plan = plan || undefined; await me.save(); return true; };

// 1. Sign in and set exam date
const googleClient = GOOGLE_CLIENT_ID ? new OAuth2Client(GOOGLE_CLIENT_ID) : null, DUMMY = bcrypt.hashSync(crypto.randomBytes(12).toString("hex"), COST);
const EXAMS = ["University semester", "GATE", "JEE", "NEET", "Other"], LANGS = ["English", "Hindi", "Telugu"];
// The exams that a new account may choose, from one setting. The others keep working for an account that already has one.
const OPEN_DEFAULT = "University semester,GATE,Other", openFrom = v => { const asked = v.split(",").map(x => x.trim()).filter(Boolean), odd = asked.filter(x => !EXAMS.includes(x)); if (odd.length) console.warn(`OPEN_EXAMS names an exam that does not exist: ${odd.join(", ")}.`); return EXAMS.filter(x => asked.includes(x)); };
const OPEN_EXAMS = [openFrom(process.env.OPEN_EXAMS || ""), openFrom(OPEN_DEFAULT)].find(x => x.length), examsFor = me => EXAMS.filter(x => OPEN_EXAMS.includes(x) || x === me?.exam);
// A syllabus is offered with its exam, and stays with an account that has chosen it.
const syllabusesFor = me => SYLLABUS_IDS.filter(id => { const exam = EXAMS.find(x => SYLLABUS_FOR[x] === id); return !exam || examsFor(me).includes(exam) || me?.planSettings?.syllabus === id; });
// The box at sign-up. Only true itself counts.
const NOT_ACCEPTED = { error: "Tick the box to say that you are 18 or over and accept the Terms and the Privacy notice.", code: "accept" }, acceptance = () => ({ version: NOTICE, at: new Date() });
app.get("/api/auth/exams", (q, r) => r.json(OPEN_EXAMS.map(examLine))); // for the pages that are open to everyone: names and rules only
app.get("/api/exams", guard, async (q, r) => r.json(examsFor(await User.findById(q.uid).select("exam").lean()).map(examLine))); // the kinds of question and the marking of each exam, for the list it is chosen from
app.post("/api/auth/register", registerByIp, async (q, r) => {
  const email = normEmail(q.body.email), password = q.body.password, name = plain(q.body.name, 80) || undefined;
  if (!validEmail(email)) return r.status(400).json({ error: "Enter a valid email address." });
  if (q.body.accept !== true) return r.status(400).json(NOT_ACCEPTED);
  const bad = passwordProblem(password, email); if (bad) return r.status(400).json({ error: bad });
  if (PWNED && await isPwned(password)) return r.status(400).json({ error: "That password appears in published data breaches. Choose a different one." });
  try { r.json(signedIn(q, r, await User.create({ email, name, accepted: acceptance(), hash: await bcrypt.hash(password, COST) }))); }
  catch (e) { if (e?.code === 11000) return r.status(409).json({ error: "This email address cannot be used to register. If it is yours, sign in instead." }); throw e; } });
app.post("/api/auth/login", signInByIp, signInByAccount, async (q, r) => {
  const email = normEmail(q.body.email), password = typeof q.body.password === "string" ? q.body.password : "";
  const u = validEmail(email) ? await User.findOne({ email }) : null;
  const ok = await bcrypt.compare(password.length <= 200 ? password : "", u?.hash || DUMMY); // an unknown address costs the same time as a wrong password
  if (!u || !u.hash || !ok) return r.status(401).json({ error: "The email address or password is incorrect." });
  r.json(signedIn(q, r, u)); });
app.post("/api/auth/google", signInByIp, async (q, r) => {
  if (!googleClient) return r.status(501).json({ error: "Google sign-in is not set up on this server." });
  let p; try { p = (await googleClient.verifyIdToken({ idToken: str(q.body.credential, 4000), audience: GOOGLE_CLIENT_ID })).getPayload(); } catch { p = null; }
  const email = normEmail(p?.email), sub = typeof p?.sub === "string" && p.sub.length <= 255 ? p.sub : "", refused = (error = "Google sign-in could not be verified.") => r.status(401).json({ error });
  if (!sub || !p.email_verified || !validEmail(email)) return refused();
  // The account is the one that holds Google's fixed id. An address can pass to another person, so it is looked at only when no account holds the id.
  const find = async () => (await User.findOne({ googleId: sub })) || User.findOne({ email });
  let u = await find();
  if (!u && q.body.accept !== true) return r.status(400).json(NOT_ACCEPTED);
  if (!u) { try { u = await User.create({ email, googleId: sub, accepted: acceptance(), name: plain(p.name, 80) || undefined, emailVerified: true }); } catch (e) { if (!dup(e)) throw e; u = await find(); if (!u) throw e; } } // two first sign-ins at once: the second finds the first
  if (u.googleId !== sub) {
    if (u.googleId) return refused();
    if (!u.emailVerified) return refused("This address already has an account with a password. Sign in with your password instead."); // nobody has proved that the address is theirs, so the two are not joined
    // An account from before the id was kept: it takes the id if it still has none.
    try { u = await User.findOneAndUpdate({ _id: u._id, googleId: null }, { $set: { googleId: sub } }, { returnDocument: "after" }); } catch (e) { if (!dup(e)) throw e; u = null; }
    u ||= await User.findOne({ googleId: sub }); if (!u) return refused(); // another sign-in linked it first
  }
  r.json(signedIn(q, r, u)); });
app.post("/api/auth/logout", auth, async (q, r) => { await User.findByIdAndUpdate(q.uid, { $inc: { tokenVersion: 1 } }); r.clearCookie(COOKIE, COOKIE_OPTIONS);
  io.in(q.uid).disconnectSockets(true); r.json({ ok: true }); }); // signs this account out on every device, and closes its open connections
// A new password, for someone who knows the present one. Every other sign-in ends; this one goes on with a new cookie and keeps its start.
app.post("/api/auth/password", passwordByIp, guard, passwordLimit, async (q, r) => {
  const me = await User.findById(q.uid).select("email hash").lean(); if (!me) return r.sendStatus(401);
  if (!me.hash) return r.status(409).json({ error: "This account signs in with Google and has no password to change." });
  const current = typeof q.body.current === "string" && q.body.current.length <= 200 ? q.body.current : "", password = q.body.password, wrong = () => r.status(403).json({ error: "That password is not correct.", code: "password" });
  if (!(await bcrypt.compare(current, me.hash))) return wrong();
  const bad = passwordProblem(password, me.email); if (bad) return r.status(400).json({ error: bad });
  if (PWNED && await isPwned(password)) return r.status(400).json({ error: "That password appears in published data breaches. Choose a different one." });
  // Only while the password is still the one just checked, so that of two changes at once one is refused.
  const u = await User.findOneAndUpdate({ _id: q.uid, hash: me.hash }, { $set: { hash: await bcrypt.hash(password, COST) }, $inc: { tokenVersion: 1 } }, { returnDocument: "after" }); if (!u) return wrong();
  io.in(q.uid).disconnectSockets(true); r.json(signedIn(q, r, u, q.st)); });
app.get("/api/me", guard, async (q, r) => { const u = await User.findById(q.uid); if (!u) return r.sendStatus(401); r.json({ user: profile(u) }); }); // the caller's own profile; no id is taken
// An account from before the box is asked once. The first answer is the one that is kept.
app.post("/api/me/accept", guard, writeLimit, async (q, r) => { if (q.body.accept !== true) return r.status(400).json(NOT_ACCEPTED);
  await User.updateOne({ _id: q.uid, accepted: null }, { $set: { accepted: acceptance() } }); const u = await User.findById(q.uid); if (!u) return r.sendStatus(401); r.json({ user: profile(u) }); });
app.patch("/api/me", guard, async (q, r) => { const { examDate, exam, language, timezone, rolloverHour, stopHour } = q.body;
  // "Today" is the learner's calendar date, not the server's: at 01:45 in India the server's UTC date is still yesterday.
  const zone = validZone(timezone) ? timezone : (await User.findById(q.uid).select("timezone").lean())?.timezone, today = new Date(calendarDate(Date.now(), zone) + "T00:00:00Z"); let d = null;
  if (examDate !== undefined && examDate !== "") { d = isoDate(examDate); if (!d) return r.status(400).json({ error: "Enter the exam date as a real day (year, month, day)." });
    if (d < today) return r.status(400).json({ error: "Choose an exam date that is today or later." }); if (d - today > 1830 * 864e5) return r.status(400).json({ error: "Choose an exam date within the next five years." }); }
  if (exam !== undefined && !(EXAMS.includes(exam) && (OPEN_EXAMS.includes(exam) || examsFor(await User.findById(q.uid).select("exam").lean()).includes(exam)))) return r.status(400).json({ error: "Choose one of the listed exams." });
  if (language !== undefined && !LANGS.includes(language)) return r.status(400).json({ error: "Choose English, Hindi or Telugu." });
  if (timezone !== undefined && !(typeof timezone === "string" && timezone.length <= 60 && validZone(timezone))) return r.status(400).json({ error: "That time zone could not be read." });
  if (rolloverHour !== undefined && !(Number.isInteger(rolloverHour) && rolloverHour >= 0 && rolloverHour <= 12)) return r.status(400).json({ error: "Choose a start of the study day between 00:00 and 12:00." });
  if (stopHour !== undefined && !(Number.isInteger(stopHour) && stopHour >= 19 && stopHour <= 23)) return r.status(400).json({ error: "Choose a stop time between 19:00 and 23:00." });
  const before = d || exam ? await User.findById(q.uid).select("examDate exam planSettings plan.source").lean() : null, changed = !!d && (!before?.examDate || +before.examDate !== +d), was = filingFor(before);
  const set = { ...(d && { examDate: d }), ...(exam && { exam }), ...(language && { language }), ...(timezone && { timezone }), ...(rolloverHour !== undefined && { rolloverHour }), ...(stopHour !== undefined && { stopHour }) };
  if (changed && before?.examDate && before.examDate < today) set.planStart = calendarDate(Date.now(), zone); // the last exam is over: the way to the next one starts today
  const u = await User.findByIdAndUpdate(q.uid, set, { returnDocument: "after" }); if (!u) return r.sendStatus(401);
  const planReset = changed && !!before?.examDate && before.plan?.source !== undefined && (await refreshStarter(q.uid, { force: true })); if (changed && !planReset) await refreshStarter(q.uid);
  r.json({ user: issue(r, u, q.st).user, planReset, refile: !!exam && !!filingFor(u) && filingFor(u) !== was }); }); // planReset: the exam date moved, so the timetable was rebuilt for the new date
// How the learner likes to study. Only the listed fields can be sent; anything else refuses the whole request.
app.patch("/api/me/preferences", guard, writeLimit, async (q, r) => { const { set, error } = readPreferences(q.body); if (error) return r.status(400).json({ error });
  const u = await User.findByIdAndUpdate(q.uid, { $set: set }, { returnDocument: "after", runValidators: true }); if (!u) return r.sendStatus(401); r.json({ preferences: profile(u).preferences }); });
// The last finished practice sessions and papers that had questions, newest first: when, the certainty marks earned, and the most they could have been.
async function lastQuizzes(uid, count, since) {
  const rows = await Result.aggregate([{ $match: { user: new mongoose.Types.ObjectId(uid), attempt: { $type: "string", $ne: "" }, ...(since && { at: { $gte: since } }) } }, { $group: { _id: "$attempt", at: { $max: "$at" } } }, { $sort: { at: -1 } }, { $limit: count * 4 }]);
  const list = rows.length ? await Attempt.find({ user: uid, kind: "mixed", attempt: mongoose.trusted({ $in: rows.map(x => x._id) }) }).select("attempt right certainty").lean() : [], { right, wrong } = RULES.generic.certainty, most = Math.max(...Object.values(right));
  return rows.map(x => { const mine = list.filter(a => a.attempt === x._id && a.certainty > 0); return { at: x.at, questions: mine.length, marks: mine.reduce((s, a) => s + (a.right ? right : wrong)[a.certainty], 0), possible: mine.length * most }; }).filter(x => x.questions).slice(0, count);
}
app.get("/api/me/week", guard, async (q, r) => {
  const now = Date.now(), me = await User.findById(q.uid).select("timezone rolloverHour stopHour preferences plan.days lookBacks step").lean(); if (!me) return r.sendStatus(401);
  const since = weekStart(now, me), from = mongoose.trusted({ $gte: since });
  const [results, times, papers, [last]] = await Promise.all([Result.find({ user: q.uid, at: from }).select("attempt at").lean(), Study.find({ userId: q.uid, at: from }).lean(), Score.find({ user: q.uid, at: from }).select("attempt seconds at").lean(), lastQuizzes(q.uid, 1, since)]);
  const by = new Map(); for (const x of [...results, ...times, ...papers]) { const key = x.attempt || `at:${+x.at}`, old = by.get(key); by.set(key, { at: old?.at || x.at, seconds: old?.seconds || x.seconds || 0 }); }
  const view = weekView({ logs: [...by.values()], finished: (me.plan?.days || []).filter(d => d.status === "done").map(d => d.date), now, me }), chosen = me.step?.week === view.days[0].date ? me.step.id : null;
  const step = chosen && stepKept({ step: chosen, view, attempts: await Attempt.find({ user: q.uid, at: from }).select("at kind").lean(), me });
  r.json({ ...view, lastQuiz: last || null, lookBack: me.lookBacks?.find(x => x.date === view.today) || null, step: step || null }); });
// Removes everything held for the account: decks, the uploaded files, results, every recorded answer, and the account. Open connections are closed.
// A password account must give its password. An account without one (Google) must have signed in within the last ten minutes.
// Everything kept about one person, as one file. Password hashes, file store keys and working notes are left out.
const reportLimit = limiter(60 * 60e3, 30, "Many reports were sent in the last hour. Try again later.", byUser), reflectLimit = limiter(60 * 60e3, 20, "Many notes were saved in the last hour. Try again later.", byUser);
const rebuildLimit = limiter(60 * 60e3, 30, "The plan was rebuilt many times in the last hour. Try again later.", byUser); // no model call: the timetable is built in code, so this only bounds the work
const exportLimit = limiter(60 * 60e3, 10, "The data was downloaded many times in the last hour. Try again later.", byUser);
// The size of a stored file as the store gives it, or null when the file cannot be found.
const sizeOf = async key => { try { return s3 ? (await s3.send(new HeadObjectCommand({ Bucket: S3_BUCKET, Key: key }))).ContentLength ?? null : (await fs.stat(path.join(UPLOAD_DIR, key))).size; } catch { return null; } };
const EXPORT_NOTES = ["The original files themselves are not in this JSON file. They are listed under \"files\", with the SHA-256 of each, and the text read from them is under \"extractedText\".",
  "FocusFlow has no page for downloading the original files yet. To have them, ask the owner of FocusFlow and give the names listed under \"files\".",
  "The records under \"agentCalls\" leave out the text that came back, because it is already in your materials. They are kept for 90 days."];
app.get("/api/me/export", guard, exportLimit, async (q, r) => {
  const own = M => M.find({ user: q.uid }).select("-__v -user -fileKey -fileHash -failure.last -pausedModels").lean();
  const [account, materials, texts, scores, reports, papers, cardChecks, mistakes, studyTimes, agentCalls, stored] = await Promise.all([
    User.findById(q.uid).select("-_id -hash -__v -tokenVersion -googleId").lean(), own(Deck), own(Material), own(Score), own(Report), own(Paper), own(CardCheck), Mistake.find({ userId: q.uid }).select("-__v -userId -lastTry").lean(), Study.find({ userId: q.uid }).select("-_id -__v -userId").lean(),
    AgentCall.find({ user: q.uid }).select("-_id -__v -user -hash -output").sort("at").lean(), Deck.find({ user: q.uid }).select("title ext fileKey fileHash").sort("_id").lean()]);
  const files = await Promise.all(stored.filter(d => d.fileKey).map(async d => ({ material: String(d._id), name: d.title, type: d.ext || null, size: await sizeOf(d.fileKey), sha256: d.fileHash || null, uploadedAt: d._id.getTimestamp() })));
  const rest = { exportedAt: new Date().toISOString(), notes: EXPORT_NOTES, account, files, materials, extractedText: texts.map(x => ({ ...x, pages: x.pages?.map(p => (p.why ? { ...p, why: plainWhy(p.why) } : p)) })), scores, reports, papers, cardChecks, mistakes, studyTimes, agentCalls };
  // The answers and results may be many thousands, so they are written one after another and never held together.
  async function* parts() { yield JSON.stringify(rest).slice(0, -1);
    for (const [name, M] of [["attempts", Attempt], ["results", Result]]) { yield `,"${name}":[`; let comma = ""; for await (const x of own(M).cursor()) { yield comma + JSON.stringify(x); comma = ","; } yield "]"; } yield "}"; }
  r.set("content-disposition", 'attachment; filename="focusflow-data.json"').type("json"); await sendAll(Readable.from(parts()), r).catch(e => fault("export not finished:", e, "warn")); });
app.delete("/api/me", guard, deleteLimit, async (q, r) => {
  const me = await User.findById(q.uid).select("hash").lean(); if (!me) return r.sendStatus(401);
  if (me.hash) { const pw = typeof q.body?.password === "string" ? q.body.password : ""; if (!pw || !(await bcrypt.compare(pw.length <= 200 ? pw : "", me.hash))) return r.status(403).json({ error: "That password is not correct.", code: "password" }); }
  else if (now_s() - q.st > 600) return r.status(403).json({ error: "For your security, sign in again, then delete the account within ten minutes.", code: "recent-sign-in" });
  const decks = await Deck.find({ user: q.uid }).select("fileKey").lean();
  // Files first. If the store refuses, nothing else is touched, so the person can try again.
  try { await removeAccountFiles(storage, q.uid, decks); }
  catch (e) { fault("account kept; stored files not removed", e); return r.status(502).json({ error: "Your stored files could not be removed, so your account has been kept. Try again in a few minutes.", code: "files", deleted: false }); }
  for (const d of decks) await forget(d._id);
  await Promise.all([Report.deleteMany({ user: q.uid }), Material.deleteMany({ user: q.uid }), ChunkNote.deleteMany({ user: q.uid }), Deck.deleteMany({ user: q.uid }), Result.deleteMany({ user: q.uid }), Attempt.deleteMany({ user: q.uid }), AgentCall.deleteMany({ user: q.uid }), Score.deleteMany({ user: q.uid }), Paper.deleteMany({ user: q.uid }), Mistake.deleteMany({ userId: q.uid }), CardCheck.deleteMany({ user: q.uid }), Study.deleteMany({ userId: q.uid })]);
  // A job that wrote between the steps above is swept up here; after this its own check stops it. Checkpoints (collections graph_checkpoints and graph_writes) are keyed by deck id, so each deck's thread is cleared again too.
  await User.findByIdAndDelete(q.uid); await Promise.all([Material.deleteMany({ user: q.uid }), ChunkNote.deleteMany({ user: q.uid }), AgentCall.deleteMany({ user: q.uid }), Mistake.deleteMany({ userId: q.uid }), CardCheck.deleteMany({ user: q.uid }), Study.deleteMany({ userId: q.uid }), ...decks.map(d => forget(d._id))]);
  if (INDEXED) await notes.removeAccount(q.uid).catch(e => fault("notes index not removed:", e)); // after the account, so that an indexing under way finds its upload gone
  io.in(String(q.uid)).disconnectSockets(true); r.clearCookie(COOKIE, COOKIE_OPTIONS);
  r.json({ deleted: true, filesNotRemoved: 0 }); });

// Removes everything stored under one person's own prefix, "<user id>/". It refuses an empty id, or one that would reach beyond its own folder, and never
// deletes a key outside the prefix. Returns how many keys the store reported as not removed.
async function removeUnderPrefix(client, bucket, uid) {
  const id = String(uid ?? ""), prefix = `${id}/`;
  if (!id || id.includes("/") || !prefix.endsWith("/") || prefix === "/") throw new Error("invalid user id, nothing deleted");
  let token, failed = 0;
  do {
    const page = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }));
    const keys = (page.Contents || []).map(o => o.Key).filter(k => k.startsWith(prefix));
    if (keys.length) failed += (await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys.map(Key => ({ Key })), Quiet: true } }))).Errors?.length || 0;
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  if (failed) throw new Error(`${failed} stored file(s) could not be removed`);
  return failed;
}
// Where a person's files are kept; the route reads it at the time of deletion. Throws if any file remains.
const storage = { client: s3, bucket: S3_BUCKET };
async function removeAccountFiles(store, uid, owned) {
  if (store.client) return removeUnderPrefix(store.client, store.bucket, uid);
  const done = await Promise.allSettled(owned.filter(d => d.fileKey).map(d => removeFile(d.fileKey))), bad = done.filter(x => x.status === "rejected").length;
  await fs.rm(path.join(UPLOAD_DIR, String(uid)), { recursive: true, force: true });
  if (bad) throw new Error(`${bad} stored file(s) could not be removed`);
}
// A job writes for a person who may have deleted the account while it ran: it checks before it writes anything of theirs, and stops if they are gone.
const stillHere = async me => { if (!(await User.findById(me._id).select("_id").lean())) throw new UserError("account deleted, job stopped"); };
// Removes one stored file. It throws on failure so a caller can report it; a missing file is not a failure.
const removeFile = key => (s3 ? s3.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: key })) : fs.rm(path.join(UPLOAD_DIR, key), { force: true }));

// 2-6. Upload -> job -> Summariser -> Quiz agent -> MongoDB/S3
const working = new Map(); // account id -> uploads this process is still working on (the database count below also survives a restart)
const withTimeout = (p, ms, message) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new UserError(message)), ms); })]).finally(() => clearTimeout(t)); };
const sha = v => crypto.createHash("sha256").update(v).digest("hex");
const readStored = async key => (s3 ? Buffer.from(await (await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }))).Body.transformToByteArray()) : fs.readFile(path.join(UPLOAD_DIR, key)));
const checkpoints = () => saverFor(mongoose.connection), forget = id => checkpoints().deleteThread(String(id)).catch(e => fault("checkpoints not removed:", e)); // the steps of each upload, under its id
const jobFor = (q, deck) => {
  const began = Date.now(), emit = (stage, more) => {
    const was = live.get(deck.id) || {}; // a wait for the model belongs to the step it happens in
    live.set(deck.id, stage === "retrying" ? { ...was, wait: more } : { began, stage, ...more });
    io.to(String(q.uid)).emit("job", { id: deck.id, stage, ...more });
  };
  return { emit, meta: { uid: q.uid, deck: deck.id, retrying: n => emit("retrying", n) } };
};
const tagging = me => !!filingFor(me);
// The calls a file will need, as ingest.js counts them.
const callsFor = async (me, pages, unit) => estimateCalls(pages, { unit, tagging: tagging(me), ...(tagging(me) && { tagBatch: await tagBatch() }) });
const live = new Map(); // upload id -> what its job is doing now, for a screen opened part-way through
const running = new Set(), MAX_JOBS_ALL = whole(process.env.MAX_UPLOAD_JOBS, 1, 1000, 8), STUCK_MS = 20 * 60e3;
const FULL = { error: "Many files are being read at the moment. Try again in a few minutes." };
// A job that was lost (a restart, a crash) would show "Being prepared" for ever. It is marked failed, and can then be tried again.
async function sweepStuck(now = Date.now()) {
  for await (const d of Deck.find({ status: "stored" }).select("_id startedAt").lean().cursor())
    if (!running.has(String(d._id)) && now - (d.startedAt ? +new Date(d.startedAt) : d._id.getTimestamp()) > STUCK_MS) await Deck.updateOne({ _id: d._id }, { $set: { status: "failed" } });
}
// Files that were being read when the API stopped are still "stored" and no job of this process holds them. Each goes on from its first
// unfinished group (the group states are in the MongoDB checkpoints), so a finished group is not asked for again. Run once, at start.
async function requeueRunning() {
  let n = 0;
  // A file with some groups written shows as "ready" while the rest are written, so it is found by its progress: groups left, and no failure recorded.
  const cut = d => d.status === "stored" || (d.status === "ready" && d.progress?.done < d.progress?.of && !d.progress.error && !d.progress.failed?.length);
  for (const { _id, user, status } of (await Deck.find({ status: mongoose.trusted({ $in: ["stored", "ready"] }) }).select("_id user status progress").lean()).filter(cut)) {
    const id = String(user); if (running.has(String(_id)) || running.size >= MAX_JOBS_ALL) continue;
    const me = await User.findById(id); if (!me) continue;
    const deck = await Deck.findOneAndUpdate({ _id, status }, { $set: { status: "stored", startedAt: new Date() } }, { returnDocument: "after" }); if (!deck) continue;
    const release = holdSlot(id), job = jobFor({ uid: id }, deck); n++;
    runJob(deck, job, release, () => readAgain(me, deck, job)).catch(e => fault("requeue:", e));
  }
  return n;
}
const holdSlot = uid => { // one of the two files a person may have in progress; returns how to give it back
  working.set(uid, (working.get(uid) || 0) + 1);
  return () => { const n = (working.get(uid) || 1) - 1; if (n > 0) working.set(uid, n); else working.delete(uid); };
};

const textLength = pages => pages.reduce((n, p) => n + (p.text || "").trim().length, 0);
// Pages with no usable text are read by the model, a few at a time. What was read is kept, a failed batch loses only its own pages, a batch that timed
// out is cut in half (at most twice), and two failures in a row stop the reading. A page already read here keeps that reading when the model fails.
// A spent allowance is not a fault in the pages: it stops the job, which goes on later.
async function readWeakPages(me, deck, pages, buffer, job) {
  const weak = pages.filter(p => p.route === "weak"); if (!weak.length) return;
  const keyOf = p => sha(`read\n${deck.fileHash}\n${p.n}`);
  const kept = new Map((await ChunkNote.find({ user: me._id, hash: mongoose.trusted({ $in: weak.map(keyOf) }) }).lean()).map(x => [x.hash, x.notes]));
  const todo = [], read = (p, text) => { Object.assign(p, { text, route: "model" }); delete p.why; delete p.held; };
  for (const p of weak) if (kept.has(keyOf(p))) read(p, kept.get(keyOf(p))); else todo.push(p);
  let done = weak.length - todo.length, failures = 0, last;
  const queue = groups(todo, LIMITS.readBatch).map(batch => ({ batch, cuts: 0 }));
  while (queue.length) {
    const { batch, cuts } = queue.shift(); job.emit("reading", { page: done + 1, of: weak.length });
    let found = new Map(), why = last ? pageReason(last) : "";
    if (failures < 2) try {
      const out = await agents(`/read-pages?ext=${deck.ext}&pages=${batch.map(p => p.n).join(",")}`, null, { ...job.meta, raw: buffer });
      found = new Map((out?.pages || []).map(p => [p.n, String(p.text || "")])); failures = 0; why = "the model found no text on it";
    } catch (e) {
      if (e instanceof LimitError) throw e;
      if (timedOut(e) && batch.length > 1 && cuts < 2) { const half = Math.ceil(batch.length / 2); queue.unshift({ batch: batch.slice(0, half), cuts: cuts + 1 }, { batch: batch.slice(half), cuts: cuts + 1 }); continue; }
      last = e; failures++; why = pageReason(e); fault("pages not read:", e, "warn");
    }
    for (const p of batch) {
      const text = found.get(p.n)?.trim();
      if (text) { read(p, text); await stillHere(me); await ChunkNote.updateOne({ user: me._id, hash: keyOf(p) }, { $set: { notes: text, deck: deck.id } }, { upsert: true }); }
      else if (p.held && !deck.handwritten) { p.route = p.held; delete p.held; delete p.why; }
      else { Object.assign(p, { route: "failed", why, ...(deck.handwritten && { text: "" }) }); delete p.held; } // a local reading of handwriting looks sure and is not
    }
    done += batch.length;
  }
  if (last && textLength(pages) < MIN_TEXT) throw last; // too little was read because the model did not answer, not because of the file
}
const timedOut = e => e instanceof ServiceError && e.last?.outcome === "timeout";

// Why one group of a long file has no notes, from how the last attempt on the model ended.
const NOT_SET_UP = "The study agents are not set up correctly.";
function groupReason(e) {
  if (e instanceof ConfigError) return NOT_SET_UP;
  const how = e instanceof ServiceError ? e.last?.outcome : null;
  if (how === "timeout") return "The model took too long to answer.";
  if (how === "429") return "The model refused the request for now.";
  if (/^(5\d\d|empty)$/.test(how || "")) return "The model was not available.";
  if (how === "no connection") return "The study agents could not be reached.";
  return "The answer could not be turned into notes and questions.";
}
// The same for a page the model was to read, as the end of "could not be read: ...".
function pageReason(e) {
  if (e instanceof ConfigError) return "the study agents are not set up correctly";
  const how = e instanceof ServiceError ? e.last?.outcome : null;
  return how === "timeout" ? "the model took too long to answer" : how === "429" ? "the model refused the request for now" : how === "no connection" ? "the study agents could not be reached"
    : /^(5\d\d|empty)$/.test(how || "") ? "the model was not available" : "the model could not read it";
}
// The cards of a file written again in part: a card that is already there keeps its id and review dates, as reviewed up to now.
async function studied(deck, cards) {
  const now = await (async () => (await Deck.findById(deck._id).select("cards").lean())?.cards)().catch(() => null), key = c => `${c.q}\n${c.a}`;
  const held = new Map((now || []).map(c => [key(c), c]));
  return cards.map(c => { const h = held.get(key(c)); if (!h) return c; held.delete(key(c)); const { _id, topicId, ease, interval, due, recheck, memory, lastReview } = h; return { ...c, _id, topicId, ease, interval, due, recheck, memory, lastReview }; });
}
// From pages of text to a finished set of cards. A file that would need more model calls than allowed waits for a choice of chapters.
const SMALLEST = 4000; // characters: a group shorter than this is not cut in half
const localFirst = pages => pages.map(({ held, ...p }) => (held ? { ...p, route: held, why: undefined } : p)); // the pages as they were read here, without the model
// The steps run as a graph with checkpoints (pipeline.js). read() gives the file's pages; it is not called again when the work goes on from a later step.
async function studyFile(me, deck, read, job) {
  const language = me.language || "English", exam = me.exam || "University semester", outs = []; let file, last;
  const open = async s => (file ||= { ...s.file, pages: (await Material.findOne({ user: me._id, deck: deck.id }).lean())?.pages || [] });
  const cutUp = () => (file.parts ||= groupChunks(chunkPages(file.pages, file.unit))), textOf = g => pieceOf(cutUp()[g.base]?.text || "", g.start, g.end);
  // What each finished call wrote is kept by the hash of what it was given, so a retry or a second upload of the same file does not pay for it again.
  const remember = async (hash, out) => { await stillHere(me); return ChunkNote.updateOne({ user: me._id, hash }, { $set: { notes: JSON.stringify(out), deck: deck.id } }, { upsert: true }); };
  const written = async keys => new Map((await ChunkNote.find({ user: me._id, hash: mongoose.trusted({ $in: keys }) }).lean()).map(x => [x.hash, JSON.parse(x.notes)]));
  const askFor = cards => ({ language, exam, cards, mcqs: cards / 2, check: false }), keyOf = (text, cards, sum) => sha(`group\n${language}\n${exam}\n${cards}\n${sum ? sum + "\n" : ""}${text}`);
  // The Summariser's part is kept on its own when the Quiz agent fails after it, so that only the quiz is asked for again. sum: where that part is kept, for a
  // half of a group whose quiz timed out; its summary is the whole group's.
  const groupOf = (base, start, end, cards, sum) => { const text = textOf({ base, start, end }); return { ...pagesIn(text), chars: text.length, base, start, end, cards, ...(sum && { sum }), key: keyOf(text, cards, sum), done: false }; };
  const sumOf = g => g.sum || sha(`summary\n${g.key}`);
  const halved = new Map(); // how often each group was cut in half in this run: at most twice
  // Puts together what the finished groups hold. A group that failed is named with its own reason, and "Try again" writes only the groups not yet done.
  const compose = async (s, failure) => {
    const { pages, unit, total, cut } = await open(s), many = s.groups.length > 1, source = { material: deck.id, unit, ...(deck.video && { video: deck.video }) }, missing = s.groups.filter((g, i) => g.done && !outs[i]).map(g => g.key);
    if (missing.length) { const got = await written(missing); s.groups.forEach((g, i) => { if (g.done) outs[i] ||= got.get(g.key); }); }
    const done = s.groups.map((g, i) => g.done && outs[i]).filter(Boolean), kept = await written(s.groups.filter(g => !g.done).map(sumOf)), seen = new Set();
    const told = s.groups.map((g, i) => { const id = sumOf(g), part = (g.done && outs[i]) || kept.get(id); if (!part || seen.has(id)) return null; seen.add(id); return part; }).filter(Boolean), first = told[0] || {};
    const failed = s.groups.flatMap((g, i) => (g.error && !g.done ? [{ group: i + 1, from: g.from, to: g.to, chars: g.chars, error: g.error }] : [])), coverage = accountOf(pages, total, unit, cut);
    Object.assign(deck, { summary: told.map(o => o.summary).filter(Boolean).join("\n\n"), outline: told.flatMap(o => o.outline || []), tree: headingTree(pages) || (many ? told.flatMap(o => o.tree || []) : first.tree),
      prequestions: first.prequestions, cards: await studied(deck, withSources(done.flatMap(o => o.cards || []), pages, source)), mcqs: withSources(done.flatMap(o => o.mcqs || []), pages, source), status: "ready", coverage, chapters: [],
      progress: { done: done.length, of: s.groups.length, ...(failed.length && { failed }), ...(failure && { error: failure }) } });
    const raw = done.flatMap(o => o.mcqs || []); return { raw, checkKey: sha(`check\n${JSON.stringify(raw)}`), pages, source };
  };
  // A question the learner has reported stays out when the file is read again.
  const keepOut = async () => { for (const x of await Report.find({ user: me._id, deck: String(deck._id) }).lean()) { const i = questionAt(deck.mcqs, x.qIndex, x.question); if (i !== null) deck.mcqs[i] = { ...deck.mcqs[i], hidden: true }; } };
  // The same with the second check's answers, as the upload is to be kept.
  const settle = async s => {
    const { raw, checkKey, pages, source } = await compose(s), held = raw.length && (await ChunkNote.findOne({ user: me._id, hash: checkKey }).lean()), check = held ? JSON.parse(held.notes) : null;
    if (check?.mcqs) Object.assign(deck, { mcqs: withSources(check.mcqs, pages, source), solver: check.solver });
    await keepOut();
  };
  const showSoFar = async (s, failure) => { await compose(s, failure); await keepOut(); await deck.save(); };

  // Whether the groups held from an earlier run are still cut from this text, in this language and for this exam.
  const sameCut = held => held.length > 0 && Math.max(...held.map(g => g.base ?? -1)) === cutUp().length - 1 && held.every(g => g.key === keyOf(textOf(g), g.cards, g.sum));
  const fits = async s => {
    if (!s.groups?.length) return true;
    await open(s); const done = s.groups.filter(g => g.done).map(g => g.key), same = sameCut(s.groups) && (await written(done)).size === new Set(done).size;
    if (!same) file = undefined; return same;
  };

  const graph = pipeline({
    async extract() {
      const { unit, pages, total, buffer, cut } = await read(), need = await callsFor(me, pages, unit);
      const keep = async () => { await stillHere(me); return Material.updateOne({ user: me._id, deck: deck.id }, { $set: { unit, pages, total } }, { upsert: true }); };
      await keep(); // per-page results are kept before any model call, so a pause or failure does not lose them
      if (deck.everyPage && !deck.agreed && pages.some(p => p.held)) { // the learner asked for the model on every page: say what that may cost, and wait for a yes
        const without = await callsFor(me, localFirst(pages), unit);
        Object.assign(deck, { status: "confirm", ask: { calls: need.total, without: without.total, pages: pages.length } }); await deck.save(); return { stopped: "confirm" };
      }
      if (need.total > LIMITS.calls) {
        const chapters = chaptersOf(pages, unit);
        Object.assign(deck, { status: "choose", chapters }); await deck.save(); return { stopped: "choose" };
      }
      await readWeakPages(me, deck, pages, buffer, job);
      await keep();
      const length = pages.reduce((n, p) => n + (p.text?.length || 0), 0);
      if (length > LIMITS.chars) throw new UserError(`That file holds ${length.toLocaleString("en-GB")} characters of text. The limit is ${LIMITS.chars.toLocaleString("en-GB")}. Split it, then add the parts.`);
      if (deck.handwritten && pages.some(p => !p.checked)) { deck.status = "check"; await deck.save(); return { stopped: "check" }; } // no card is written until the learner has compared each page with its text
      if (textLength(pages) < MIN_TEXT) throw new FileError(unreadReason(pages) || "There is too little text to study from. Try a longer file or a clearer picture.");
      file = { unit, pages, total, cut }; return { file: { unit, total, cut } };
    },
    async group(s) {
      await open(s); job.emit("summarising");
      const cut = sameCut(s.groups) ? s.groups : cutUp().map((g, i) => groupOf(i, 0, g.text.length, LIMITS.cardsPerCall)), kept = await written(cut.map(g => g.key));
      const groups = cut.map(g => ({ ...g, done: kept.has(g.key), error: null })); outs.length = 0; groups.forEach((g, i) => { if (g.done) outs[i] = kept.get(g.key); });
      if (groups.length > 1 && groups.some(g => g.done)) await showSoFar({ ...s, groups }); // what an earlier try wrote stays shown while the rest is written
      return { groups };
    },
    // One group: the Summariser, then the Quiz agent; or the Quiz agent alone, where the summary is kept from an earlier try. A group stands alone, so a failure is recorded and the next is still tried.
    async summarise_quiz(s, i) {
      await open(s); const g = s.groups[i], many = s.groups.length > 1, put = more => ({ groups: s.groups.map((x, k) => (k === i ? { ...x, ...more } : x)) }), sum = sumOf(g); let out, kept = (await written([sum])).get(sum);
      job.emit("group", { group: i + 1, groups: s.groups.length });
      const ask = { text: textOf(g), ...askFor(g.cards) };
      try { out = kept ? { ...kept, ...(await agents("/quiz", { ...ask, points: { summary: kept.summary, outline: kept.outline } }, job.meta)) } : await agents("/summarise", ask, job.meta); } catch (e) {
        if (e.kept) await remember(sum, (kept = e.kept));
        if (!(e instanceof UserError) || e instanceof LimitError || (e instanceof ConfigError && !s.groups.some(x => x.done))) throw e; // a spent allowance or a wrong setup would refuse the later groups as well
        fault(`group ${i + 1} of ${s.groups.length} not written:`, e, "warn"); last = e; const cuts = halved.get(g.base) || 0;
        if (timedOut(e) && cuts < 2 && g.chars >= SMALLEST) { // asked again at the same size it would time out again
          const middle = middleOf(cutUp()[g.base].text, g.start, g.end), halves = [[g.start, middle], [middle, g.end]].map(([a, b]) => groupOf(g.base, a, b, LIMITS.cardsPerCall, kept && sum)); // with the summary kept, the halves need only their quiz
          halved.set(g.base, cuts + 1); outs.splice(i, 1, undefined, undefined); return { groups: s.groups.toSpliced(i, 1, ...halves) };
        }
        return put({ done: false, error: groupReason(e) });
      }
      await remember(g.key, out); outs[i] = out; const now = put({ done: true, error: null });
      if (many && now.groups.filter(x => x.done).length === 1) { await showSoFar({ ...s, ...now }); job.emit("cards"); } // the first finished group is shown at once
      return now;
    },
    async check(s) {
      job.emit("checking"); const { raw, checkKey } = await compose(s); if (!raw.length || (await ChunkNote.findOne({ user: me._id, hash: checkKey }).lean())) return;
      const check = await agents("/check", { mcqs: raw }, job.meta).catch(e => { if (e instanceof LimitError) throw e; fault("second check:", e, "warn"); return null; });
      if (check?.mcqs) await remember(checkKey, check);
    },
    async tag(s) { job.emit("tagging"); await settle(s); await tagCards(me, deck, job.meta); return { tags: deck.cards.map(c => c.topicId || null) }; },
    async save(s) {
      await settle(s);
      deck.cards = deck.cards.map((c, i) => (s.tags?.[i] ? { ...(c.toObject?.() || c), topicId: s.tags[i] } : c)); await deck.save();
    },
  }, checkpoints());

  let end;
  try { end = await runPipeline(graph, deck.id, fits); } catch (e) {
    const s = (await graph.getState({ configurable: { thread_id: deck.id } })).values;
    if (!(e instanceof LimitError) || !s.groups?.some(g => g.done) || s.groups.every(g => g.done)) throw e; // with every group written, the file pauses before its check and goes on from there
    await showSoFar(s, PAUSED); return job.emit("ready"); // what was written stays shown; "Try again" goes on from the group that was refused
  }
  if (end.stopped) return job.emit(end.stopped);
  if (!end.groups.some(g => g.done) && (await written(end.groups.map(sumOf))).size) { await showSoFar(end); return job.emit("ready"); } // no quiz yet, but a summary: it is shown, and "Try again" asks for the quiz
  if (!end.groups.some(g => g.done)) { // nothing to show: the file is kept and can be tried again
    if (end.groups.length > 1) deck.progress = { done: 0, of: end.groups.length, failed: end.groups.map((g, i) => ({ group: i + 1, from: g.from, to: g.to, chars: g.chars, error: g.error })) };
    throw last;
  }
  if (!deck.cards?.length && !deck.mcqs?.length) throw new FileError("No cards or questions could be made from that file. Try a clearer or longer one.");
  await refreshStarter(me.id || String(me._id)).catch(e => fault("starter plan:", e)); job.emit("ready");
}
// A limit is not a fault in the file: the file and its text are kept, and it is read again once the allowance resets.
async function pauseDeck(deck, job, e) {
  const why = { status: "paused", pausedUntil: e.resetAt, pausedBy: e.by, pausedModels: e.models || [] }; Object.assign(deck, why);
  await deck.save().catch(() => Deck.updateOne({ _id: deck._id }, { $set: why }).catch(() => {}));
  job.emit("paused", { error: PAUSED, until: e.resetAt });
}
// Reads a paused or failed file again: from its kept text when there is one, otherwise from the stored file. What the model already did is not paid for twice.
// A page the learner left out while checking is read again only when they ask for the pages that failed (gaps).
function readAgain(me, deck, job, gaps = false) {
  return studyFile(me, deck, async () => {
    const m = await Material.findOne({ user: me._id, deck: deck.id }).lean();
    if (!m?.pages?.length) {
      if (!deck.fileKey) throw new UserError("The text of that upload is no longer held. Delete it and add it again.");
      return fileSource(deck, await readStored(deck.fileKey), job, me.language);
    }
    const buffer = deck.fileKey && m.pages.some(p => ["weak", "failed"].includes(p.route)) ? await readStored(deck.fileKey) : undefined;
    let pages = m.pages;
    const failed = pages.filter(p => p.route === "failed" && (gaps || !p.checked)).map(p => p.n);
    if (failed.length && buffer && deck.ext && !["txt", "md"].includes(deck.ext)) { // read again only the pages that failed; the rest are kept
      const again = new Map((await fileSource(deck, buffer, job, me.language, failed)).pages.map(p => [p.n, p]));
      pages = pages.map(p => again.get(p.n) || p);
    }
    return { unit: m.unit, pages, total: m.total || pages.length, buffer };
  }, job);
}
// Paused files whose reset time has passed start again: from the five-minute sweep, and when the learner opens Materials.
async function resumePaused(uid) {
  const now = new Date(), due = await Deck.find({ ...(uid && { user: uid }), status: "paused", pausedUntil: mongoose.trusted({ $lte: now }) }).select("_id user").lean();
  for (const { _id, user } of due) {
    const id = String(user); if ((working.get(id) || 0) >= MAX_BUSY || running.size >= MAX_JOBS_ALL || running.has(String(_id))) continue;
    const me = await User.findById(id); if (!me || (await allowance(id)).left < 1) continue;
    const deck = await Deck.findOneAndUpdate({ _id, status: "paused" }, { $set: { status: "stored", startedAt: now }, $unset: { pausedUntil: 1, pausedBy: 1, pausedModels: 1 } }, { returnDocument: "after" }); if (!deck) continue; // another sweep took it
    const release = holdSlot(id), job = jobFor({ uid: id }, deck);
    runJob(deck, job, release, () => readAgain(me, deck, job)).catch(e => fault("resume:", e));
  }
}
// Why a file failed is kept with it (failure): its class, the sentence for the learner, and how the last attempt ended (never sent to the browser).
async function failDeck(deck, job, e) {
  const cause = classOf(e);
  const error = cause === "not_configured" ? NOT_CONFIGURED : cause === "busy" ? NO_ANSWER : shown(e instanceof ServiceError ? new Error() : e, "This upload did not finish. Try again in a few minutes."), failure = { cause, error, ...(e.last && { last: e.last }) };
  if (e instanceof ServiceError) console.warn(`upload ${deck.id} not finished (${cause}): ${e.last ? `${e.last.outcome} after ${e.last.seconds} s (${e.last.model || "agents service"})` : "no attempt recorded"}`);
  Object.assign(deck, { status: "failed", failure }); await deck.save().catch(() => Deck.updateOne({ _id: deck._id }, { $set: { status: "failed", failure } }).catch(() => {})); // if even this fails, housekeeping() marks it at the next start
  job.emit("failed", { error, cause });
}

// The pages of one stored or newly uploaded file. TXT and MD are read here; the rest by the agents service.
// The pages of a stored or new file, through the reading cascade in the agents service (text layer, layout engine, local OCR; "weak" pages
// go to the model afterwards). only: page numbers to read again, when a retry redoes only the pages that failed.
async function fileSource(deck, buffer, job, language = "English", only = null) {
  if (deck.ext === "txt" || deck.ext === "md") return textSource(buffer.toString("utf8"));
  job.emit("reading");
  const every = deck.everyPage && PICTURED.includes(deck.ext); // "Read every page with the model", asked for at the upload and confirmed once the cost is known
  const query = new URLSearchParams({ ext: deck.ext, lang: language, ...(every && { every: "true" }), ...(only?.length && { only: only.join(",") }) });
  const out = await agents(`/extract?${query}`, null, { ...job.meta, raw: buffer, free: true, progress: at => job.emit("reading", at) });
  console.log(`read ${deck.id}: ${Object.entries(out.routes || {}).map(([k, v]) => `${k} ${v}`).join(", ")}`); // pages per route, for every upload
  return { unit: out.unit, pages: out.pages, total: out.pages.length, buffer, cut: out.cut };
}
const textSource = text => { const pages = partsOf(text.replace(/\u0000/g, "").slice(0, LIMITS.chars)); return { unit: "part", pages, total: pages.length }; };
// Runs one job to the end, whatever happens to the request that started it: closing the tab does not stop it.
async function runJob(deck, job, release, work) {
  running.add(deck.id);
  try { await work(); } catch (e) { await (e instanceof LimitError ? pauseDeck(deck, job, e) : failDeck(deck, job, e)); } finally { running.delete(deck.id); live.delete(deck.id); release(); }
  if (deck.status === "ready") indexSoon(deck._id); // in the background: a failure is kept with the upload and never fails it
}

// Multer holds a file in memory while it arrives, so what can be refused without the body is refused before multer runs: a body declared too large (a
// megabyte is left for the form around the file), a second file while the same account is still sending one, and more files than the server receives at a
// time. The two places are given back when the response ends or the connection is lost. They are counted in this process only (core/limits.js); the
// limit on files being worked on is a separate one, checked below.
const FORM_BYTES = 1024 * 1024, sending = places(1), arriving = places(whole(process.env.MAX_UPLOADS_IN_FLIGHT, 1, 1000, 4));
const sizeDeclared = (q, r, n) => (+q.headers["content-length"] > LIMITS.uploadMb * 1024 * 1024 + FORM_BYTES ? r.status(413).json({ error: tooLarge() }) : n());
const uploadPlace = (q, r, n) => {
  if (q.socket.destroyed) return; // gone before its turn: no end of the response would give the places back
  const own = sending.take(q.uid); if (!own) return r.status(429).json({ error: "A file is still being sent. Wait until it has arrived, then add the next." });
  const any = arriving.take("all"); if (!any) { own(); return r.status(429).json({ error: "Many files are being sent at the moment. Try again in a minute." }); }
  r.once("close", () => { own(); any(); }); n(); };
app.post("/api/upload", uploadByIp, guard, uploadLimit, sizeDeclared, uploadPlace, upload.single("file"), async (q, r) => {
  // Everything that can be refused is refused here, before a job exists.
  const file = q.file ? checkFile(q.file.originalname, q.file.buffer) : null;
  const link = q.file ? null : youtubeUrl(q.body.url), video = link ? videoLink(link) : null, url = video?.url, pasted = q.file ? "" : str(q.body.text, 100000);
  if (file?.error) return r.status(400).json({ error: file.error });
  if (video?.error) return r.status(400).json({ error: video.error });
  if (!q.file && q.body.url && !url) return r.status(400).json({ error: "Paste a YouTube link that starts with https://." });
  if (!q.file && !url && pasted.trim().length < MIN_TEXT) return r.status(400).json({ error: `Add a file or a YouTube link, or paste at least ${MIN_TEXT} characters of notes.` });
  // The same file again (the same bytes): the earlier results are shown and no model call is made.
  const byHand = q.body.handwritten === "1" && PICTURED.includes(file?.ext); // a file read as print before may be read again as handwriting
  const same = q.file && (await Deck.findOne({ user: q.uid, fileHash: sha(q.file.buffer), status: "ready", ...(byHand && { handwritten: true }) }).select("_id title").sort("_id").lean());
  if (same) return r.status(200).json({ id: String(same._id), duplicate: true, title: same.title });
  if (await Deck.countDocuments({ user: q.uid }) >= MAX_DECKS) return r.status(400).json({ error: `You have ${MAX_DECKS} uploads, which is the limit. Delete one to add another.` });
  const stored = (await Deck.find({ user: q.uid, status: "stored" }).select("_id").lean()).filter(d => Date.now() - d._id.getTimestamp() < 15 * 60e3).length;
  if (Math.max(stored, working.get(q.uid) || 0) >= MAX_BUSY) return r.status(429).json({ error: "Two files are still being read. Wait until one is ready, then add the next." });
  if (running.size >= MAX_JOBS_ALL) return r.status(503).json(FULL);
  const release = holdSlot(q.uid); // no await between the check above and this line, so two requests cannot both pass
  let deck; try { deck = await Deck.create({ user: q.uid, title: plain(q.file?.originalname || url || "Pasted text", 200), status: "stored", startedAt: new Date() }); } catch (e) { release(); throw e; }
  r.status(202).json({ id: deck.id });
  const job = jobFor(q, deck);
  await runJob(deck, job, release, async () => {
    const me = await User.findById(q.uid); let source;
    if (q.file) {
      const safe = q.file.originalname.replace(/[^\w.\- ]/g, "_").slice(0, 120), key = `${q.uid}/${deck.id}-${safe}`;
      Object.assign(deck, { ext: file.ext, fileHash: sha(q.file.buffer), everyPage: byHand || q.body.every === "1" || q.body.formulas === "1", ...(byHand && { handwritten: true }) });
      // The record names the file only once the file is there. If either cannot be written, neither is left behind.
      try {
        if (s3) await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: key, Body: q.file.buffer }));
        else { const f = path.join(UPLOAD_DIR, key); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, q.file.buffer); }
        deck.fileKey = key; await deck.save();
      } catch (e) {
        fault("upload not stored:", e); Object.assign(deck, { fileKey: undefined, fileHash: undefined }); await removeFile(key).catch(x => fault("stored file not removed:", x));
        throw new UserError("Your file could not be stored. Delete this upload, then add the file again.");
      }
      source = await fileSource(deck, q.file.buffer, job, me.language);
    } else if (url) {
      const rows = await withTimeout(YoutubeTranscript.fetchTranscript(url, { fetch: youtubeFetch }), 60_000, "Reading that transcript took too long.").catch(e => { if (noCaptions(e)) throw new CaptionsError(transcriptProblem(e)); throw new UserError(e instanceof UserError ? e.message : transcriptProblem(e)); });
      deck.video = video.id; await deck.save(); const pages = videoParts(rows.slice(0, 100_000)); source = { unit: "part", pages, total: pages.length };
    } else source = textSource(pasted);
    await studyFile(me, deck, async () => source, job);
  }); });

// A file whose job failed is read again from the stored copy. What the model already did is not paid for twice.
app.post("/api/decks/:id/retry", uploadByIp, guard, uploadLimit, async (q, r) => {
  if (!oid(q.params.id)) return r.sendStatus(404);
  const deck = await Deck.findOne({ _id: q.params.id, user: q.uid }); if (!deck) return r.sendStatus(404);
  if (deck.status === "paused" && deck.pausedUntil > new Date()) return r.status(409).json({ error: `That file is paused until today's allowance resets.` });
  if (running.has(deck.id)) return r.status(409).json({ error: "That file is still being read. Wait until it has finished." });
  const partly = deck.status === "ready" && ((deck.coverage?.routes?.failed > 0 && !!deck.fileKey) || deck.progress?.done < deck.progress?.of); // a finished file with pages that could not be read
  if (!(["failed", "paused"].includes(deck.status) || partly) || (!deck.fileKey && deck.status === "failed" && !(await Material.exists({ user: q.uid, deck: deck.id })))) return r.status(409).json({ error: "That upload cannot be tried again. Delete it and add it once more." });
  if ((working.get(q.uid) || 0) >= MAX_BUSY) return r.status(429).json({ error: "Two files are still being read. Wait until one is ready, then try again." });
  if (running.size >= MAX_JOBS_ALL) return r.status(503).json(FULL);
  const release = holdSlot(q.uid);
  Object.assign(deck, { status: "stored", startedAt: new Date(), failure: undefined }); await deck.save().catch(e => { release(); throw e; });
  r.status(202).json({ id: deck.id });
  const job = jobFor(q, deck);
  await runJob(deck, job, release, async () => readAgain(await User.findById(q.uid), deck, job, partly)); });

// The learner's choice of chapters for a file too long to read in one go.
app.post("/api/decks/:id/process", uploadByIp, guard, uploadLimit, async (q, r) => {
  if (!oid(q.params.id)) return r.sendStatus(404);
  const deck = await Deck.findOne({ _id: q.params.id, user: q.uid }); if (!deck) return r.sendStatus(404);
  if (deck.status !== "choose") return r.status(409).json({ error: "That file is not waiting for a choice of chapters." });
  const material = await Material.findOne({ user: q.uid, deck: deck.id }).lean(); if (!material) return r.status(410).json({ error: "The text of that file is no longer held. Delete it and upload it again." });
  const chosen = (Array.isArray(q.body.chapters) ? q.body.chapters : []).filter(i => Number.isInteger(i) && deck.chapters[i]);
  if (!chosen.length) return r.status(400).json({ error: "Choose at least one chapter." });
  const me = await User.findById(q.uid), pages = inChapters(material.pages, deck.chapters, chosen), need = await callsFor(me, pages, material.unit);
  if (need.total > LIMITS.calls) return r.status(400).json({ error: `Those chapters need about ${need.total} model calls; the limit for one file is ${LIMITS.calls}. Choose fewer chapters.` });
  await goOn(q, r, deck, me, { unit: material.unit, pages, total: material.total || material.pages.length }); });
// The learner's answer once the cost of reading every page with the model is known: yes, or the text already read here. Handwriting has no second answer, because
// the local reader is sure of handwriting that it misreads. A handwritten file that already waits for its check with such a text can still be given to the model: every
// page is then read again, and what was corrected so far is replaced.
const readHere = p => ["local", "layout", "ocr"].includes(p.route) && !!p.text?.trim();
app.post("/api/decks/:id/every", uploadByIp, guard, uploadLimit, async (q, r) => {
  if (!oid(q.params.id)) return r.sendStatus(404);
  const deck = await Deck.findOne({ _id: q.params.id, user: q.uid }); if (!deck) return r.sendStatus(404);
  const again = deck.status === "check" && q.body.every === true;
  if (!(deck.status === "confirm" || again) || typeof q.body.every !== "boolean") return r.status(409).json({ error: "That file is not waiting for an answer." });
  if (deck.handwritten && !q.body.every) return r.status(400).json({ error: "Handwriting is read by the model only." });
  const material = await Material.findOne({ user: q.uid, deck: deck.id }).lean(); if (!material) return r.status(410).json({ error: "The text of that file is no longer held. Delete it and upload it again." });
  if (again && !material.pages.some(readHere)) return r.status(409).json({ error: "That file is not waiting for an answer." });
  const toModel = ({ checked: _checked, blank: _blank, ...p }) => ({ ...p, held: p.held || p.route, route: "weak", why: "to be read by the model, as asked" });
  const release = claim("every", q.uid, deck.id); if (!release) return r.status(409).json({ error: "That file is not waiting for an answer." });
  Object.assign(deck, { agreed: q.body.every, everyPage: q.body.every, ask: undefined });
  try { await goOn(q, r, deck, await User.findById(q.uid), { unit: material.unit, pages: again ? material.pages.map(toModel) : q.body.every ? material.pages : localFirst(material.pages), total: material.total || material.pages.length }); } finally { release(); } });
// "Check what we read": the pages of a handwritten file, compared with their text by the learner before any card is written. Each page is kept as it is
// checked, so the work can be left and taken up again. The page as it looks is drawn by the agents service from the stored file; no model is asked.
const toCheck = async (q, r) => { const deck = oid(q.params.id) && await Deck.findOne({ _id: q.params.id, user: q.uid }); if (!deck) { r.sendStatus(404); return null; }
  if (deck.status !== "check") { r.status(409).json({ error: "That file is not waiting to be checked." }); return null; }
  const material = await Material.findOne({ user: q.uid, deck: deck.id }).lean(); if (!material) { r.status(410).json({ error: "The text of that file is no longer held. Delete it and upload it again." }); return null; }
  return { deck, material }; };
app.get("/api/decks/:id/check", guard, async (q, r) => { const held = await toCheck(q, r); if (!held) return;
  const here = held.material.pages.some(readHere);
  r.json({ title: held.deck.title, unit: held.material.unit, ...(here && { rereadCalls: Math.ceil(held.material.pages.length / LIMITS.readBatch) }), pages: held.material.pages.map(p => ({ n: p.n, checked: !!p.checked, problem: problemOf(p), ...(!p.text?.trim() && { empty: true }) })) }); });
app.put("/api/decks/:id/check", guard, checkLimit, async (q, r) => { const { page, text, rest } = q.body;
  if (!oid(q.params.id)) return r.sendStatus(404);
  // rest: every page not checked yet is used as the model read it, after the learner was asked once. Text from the simple reader is never taken unread.
  if (rest === true) { const held = await toCheck(q, r); if (!held) return; const left = held.material.pages.filter(p => !p.checked);
    if (left.some(readHere)) return r.status(409).json({ error: "This text comes from a simple reader, so each page has to be checked." });
    await Material.updateOne({ _id: held.material._id, user: q.uid }, { $set: { pages: held.material.pages.map(p => (p.checked ? p : correctedPage(p, p.text || ""))) } }); return r.json({ ok: true, pages: left.length }); }
  if (!Number.isInteger(page) || typeof text !== "string" || text.length > PAGE_CHARS) return r.status(400).json({ error: `The text of one page can have up to ${PAGE_CHARS.toLocaleString("en-GB")} characters.` });
  const held = await toCheck(q, r); if (!held) return;
  const old = held.material.pages.find(p => p.n === page); if (!old) return r.sendStatus(404);
  await Material.updateOne({ _id: held.material._id, user: q.uid, "pages.n": page }, { $set: { "pages.$": correctedPage(old, text) } });
  r.json({ ok: true }); });
app.post("/api/decks/:id/check", uploadByIp, guard, checkLimit, async (q, r) => { const held = await toCheck(q, r); if (!held) return; const { deck, material: { unit, pages, total } } = held;
  if (pages.some(p => !p.checked)) return r.status(409).json({ error: "Some pages have not been checked yet." });
  if (textLength(pages) < MIN_TEXT) return r.status(400).json({ error: `There is too little text to write cards from. Add the words of the pages, at least ${MIN_TEXT} characters in all.` });
  const release = claim("check", q.uid, deck.id); if (!release) return r.status(409).json({ error: "That file is not waiting to be checked." });
  try { await goOn(q, r, deck, await User.findById(q.uid), { unit, pages, total: total || pages.length }); } finally { release(); } });
app.get("/api/decks/:id/pages/:n/picture", guard, pictureLimit, async (q, r) => { const n = Number(q.params.n), deck = oid(q.params.id) && await Deck.findOne({ _id: q.params.id, user: q.uid }).select("fileKey ext").lean();
  if (!deck?.fileKey || !PICTURED.includes(deck.ext) || !Number.isInteger(n) || !(await Material.exists({ user: q.uid, deck: q.params.id, "pages.n": n }))) return r.sendStatus(404);
  try {
    const out = await fetch(`${AGENTS_URL}/page-picture?ext=${deck.ext}&page=${n}`, { method: "POST", headers: { "content-type": "application/octet-stream", "x-account": accountKey(q.uid), ...agentHeaders() }, body: await readStored(deck.fileKey), signal: AbortSignal.timeout(READ_MS) });
    if (!out.ok) throw Object.assign(new Error("refused"), { code: `HTTP ${out.status}` });
    r.type("image/jpeg").send(Buffer.from(await out.arrayBuffer()));
  } catch (e) { fault("page not shown:", e, "warn"); r.status(502).json({ error: "The picture of that page could not be shown." }); } });
// Starts the work on pages already held, after the learner's answer.
async function goOn(q, r, deck, me, { unit, pages, total }) {
  if ((working.get(q.uid) || 0) >= MAX_BUSY) return r.status(429).json({ error: "Two files are still being read. Wait until one is ready, then add the next." });
  if (running.size >= MAX_JOBS_ALL) return r.status(503).json(FULL);
  const release = holdSlot(q.uid);
  Object.assign(deck, { status: "stored", startedAt: new Date(), failure: undefined }); await deck.save().catch(e => { release(); throw e; });
  r.status(202).json({ id: deck.id });
  const job = jobFor(q, deck);
  await runJob(deck, job, release, async () => {
    const buffer = pages.some(p => p.route === "weak") ? await readStored(deck.fileKey) : undefined;
    await studyFile(me, deck, async () => ({ unit, pages, total, buffer }), job);
  });
}
// Removes one upload with its stored file, its text, its notes and its steps. d: the deck as it was before it was deleted.
async function removeDeck(d) {
  const user = d.user, deck = String(d._id);
  if (d.fileKey) await removeFile(d.fileKey).catch(e => fault("stored file not removed:", e));
  await forget(d._id);
  await Promise.all([Report.deleteMany({ user, deck }), Material.deleteMany({ user, deck }), ChunkNote.deleteMany({ user, deck }), CardCheck.deleteMany({ user, deck })]).catch(e => fault("file text not removed:", e));
  if (INDEXED) await notes.remove(user, deck).catch(e => fault("notes index not removed:", e));
  await AgentCall.updateMany({ user, deck }, { $unset: { output: 1 } }).catch(e => fault("stored result not removed:", e));
  await removeAnswers(user, deck).catch(e => fault("answers not removed:", e));
  await Paper.updateMany({ user }, { $pull: { questions: { deck }, answers: { deck } } }).catch(e => fault("papers not changed:", e)); // the time of a paper under way stays
  await Mistake.deleteMany({ userId: user, materialId: deck }).catch(e => fault("notebook entries not removed:", e));
}
// The answers that came from the deck go with it (answers.js), and the totals built from them are worked out again from the answers that stay.
// apply: false only reports what would change. scripts/sweep_orphans.mjs runs this for decks deleted earlier.
async function removeAnswers(user, deck, { apply = true, legacy = true } = {}) {
  const ids = list => mongoose.trusted({ $in: list });
  // Only what the deletion can touch is read: the answers to this deck (and older ones that name no deck), then everything else of the same attempts.
  const none = legacy ? [null, ""] : [], fields = "attempt topic deck qIndex right certainty kind outcome marks penalty", own = await Attempt.find({ user, deck: ids([deck, ...none].flat()) }).select(fields).lean();
  const touched = [...new Set(own.map(a => a.attempt).filter(Boolean))], [decks, rest, results, scores] = await Promise.all([Deck.find({ user }).select("cards.topic mcqs.topic mcqs.marks").lean(),
    Attempt.find({ user, attempt: ids(touched) }).select(fields).lean(), Result.find({ user, attempt: ids([...touched, ...none]) }).select("attempt topic").lean(), Score.find({ user, attempt: ids(touched) }).select("attempt rule").lean()]);
  const attempts = [...new Map([...own, ...rest].map(a => [String(a._id), a])).values()];
  const out = answersToDrop({ deck, attempts, results, scores, decks, legacy });
  if (!apply) return out;
  if (out.uncorrected.length) fault("scores not corrected: a rule that is no longer known", new Error("unknown rule"), "warn");
  await Promise.all([out.attempts.length && Attempt.deleteMany({ user, _id: ids(out.attempts) }), out.results.length && Result.deleteMany({ user, _id: ids(out.results) }), out.scores.length && Score.deleteMany({ user, _id: ids(out.scores) }),
    ...out.resultSet.map(x => Result.updateOne({ _id: x._id, user }, { $set: x.set })), ...out.scoreSet.map(x => Score.updateOne({ _id: x._id, user }, { $set: x.set }))]);
  return out;
}
app.delete("/api/decks/:id", guard, async (q, r) => { if (!oid(q.params.id)) return r.sendStatus(404);
  const d = await Deck.findOneAndDelete({ _id: q.params.id, user: q.uid }); if (!d) return r.sendStatus(404);
  await removeDeck(d); r.json({ deleted: true }); });
// Ask your notes. The uploads that may be searched are read from the database on every request; the browser can only narrow them. The model sees the
// passages found and nothing else, and an answer stands only on quotations that are in them. The question and the answer are not stored.
app.post("/api/ask", guard, askLimit, async (q, r) => {
  const { question, top, error } = readQuestion(q.body); if (error) return r.status(400).json({ error });
  const own = await Deck.find({ user: q.uid }).select("_id notesIndex").lean(), allowed = allowedFrom(own, q.body.decks); if (!allowed) return r.sendStatus(404);
  const none = { decks: 0, passages: 0 }; if (!allowed.length) return r.json(notFound(none));
  let held; try { held = await holdCall(q.uid); } catch (e) { if (!(e instanceof LimitError)) throw e; return r.status(429).json({ error: e.message, code: "allowance", until: e.resetAt }); }
  const release = once(held);
  try {
    const find = () => notesCall("/search", { account: accountKey(q.uid), question, allowed, top });
    let found = await find();
    // An index file that was lost is sent again from MongoDB, once.
    const lost = own.filter(d => d.notesIndex?.state === "ready" && found.missing?.includes(String(d._id)));
    if (lost.length) { for (const d of lost) await notes.load(q.uid, String(d._id), d.notesIndex.run); found = await find(); }
    const may = new Set(allowed), hits = found.hits.filter(h => may.has(h.deck)), searched = { decks: found.searched.decks, passages: found.searched.passages };
    if (hits.length !== found.hits.length) { fault("search returned a document outside its list:", new Error()); return r.status(500).json({ error: "Your notes could not be searched. Try again." }); }
    if (!hits.length || hits[0].score < MIN_SCORE) return r.json(notFound(searched));
    const me = await User.findById(q.uid).select("language").lean();
    const out = await agents("/answer", { question, language: me?.language || "English", passages: hits.map(h => h.text) }, { uid: q.uid, unkept: true, held: release });
    r.json(answerFrom(out, hits, searched));
  } catch (e) {
    if (e instanceof LimitError) return r.status(429).json({ error: e.message, code: "allowance", until: e.resetAt });
    r.status(e instanceof UserError ? 502 : 503).json({ error: shown(e, "Your notes could not be searched. Try again in a few minutes.") });
  } finally { await release(0, 0)?.catch(e => fault("allowance not corrected:", e)); } }); // when no model was asked, the call reserved is given back
// Files the cards of an upload made before its syllabus was chosen, in batches of what the tagger takes, each saved before the next. The agents service
// files what it can on this machine and asks the model about the rest. After a failed or refused model step, the other batches are filed locally only (no allowance used).
const refiling = new Set(); // refiling: uploads this process is filing now
async function refileDeck(uid, d) {
  const me = await User.findById(uid), id = filingFor(me); if (!id) return { filed: 0, unfiled: 0 };
  const units = loadSyllabus(id).units, known = new Set(units.map(u => u.id)), rest = d.cards.filter(c => !known.has(c.topicId));
  d.refile = rest.length > 0; await d.save();
  const topics = units.map(u => ({ id: u.id, title: u.title, topics: u.topics }));
  let filed = 0, localOnly = false, exhausted = false, failure = null;
  const size = await tagBatch(); if (rest.length && !size) throw new ServiceError("The cards could not be filed just now. Try again later.");
  for (const batch of groups(rest, size)) {
    const ask = () => agents("/tag", { topics, cards: batch.map(c => ({ topic: c.topic, q: c.q })), ...(localOnly && { localOnly }) }, { uid, deck: String(d._id), free: localOnly });
    let out;
    try { out = await ask().catch(e => { if (localOnly) throw e; fault("cards not filed under topics:", e, "warn"); failure = e; exhausted = e instanceof LimitError; localOnly = true; return ask(); }); }
    catch (e) { fault("cards not filed under topics:", e, "warn"); failure = e; break; }
    if (out.partial) { localOnly = true; exhausted ||= !!out.exhausted; }
    const found = (out.tags || []).filter(t => known.has(t.topicId) && batch[t.card]);
    for (const t of found) d.cards.id(batch[t.card]._id).topicId = t.topicId;
    filed += found.length; if (found.length) await d.save();
  }
  const unfiled = rest.length - filed; if (d.refile && !unfiled) { d.refile = false; await d.save(); }
  if (unfiled && failure?.by === "service") throw failure; // what could be filed on this machine is saved
  if (failure && !filed && !exhausted) throw failure;
  return { filed, unfiled, ...(unfiled && { partial: true }), ...(unfiled && exhausted && { exhausted }) };
}
app.post("/api/decks/:id/refile", modelByIp, guard, refileLimit, async (q, r) => { if (!oid(q.params.id)) return r.sendStatus(404);
  const d = await Deck.findOne({ _id: q.params.id, user: q.uid, status: "ready" }); if (!d) return r.sendStatus(404);
  const deck = String(d._id); if (refiling.has(deck)) return r.status(409).json({ error: "This upload is already being filed." });
  refiling.add(deck);
  try { r.json(await refileDeck(q.uid, d)); }
  catch (e) { r.status(e?.by === "service" ? 429 : 503).json({ error: e instanceof UserError ? e.message : "The cards could not be filed just now. Try again later." }); }
  finally { refiling.delete(deck); } });
// The pages of one upload that were not read, and what reading only those would cost in model calls. Nothing is sent until the learner confirms.
app.get("/api/decks/:id/gaps", guard, async (q, r) => { if (!oid(q.params.id) || !(await Deck.findOne({ _id: q.params.id, user: q.uid }).select("_id").lean())) return r.sendStatus(404);
  const m = await Material.findOne({ user: q.uid, deck: q.params.id }).lean(); r.json(gapCost(m?.pages || [], m?.unit || "page")); });
// What the model calls of one upload were: for each request the route, the model, how long it took and each attempt. No text of the file or of the answers.
app.get("/api/decks/:id/calls", guard, async (q, r) => { if (!oid(q.params.id) || !(await Deck.findOne({ _id: q.params.id, user: q.uid }).select("_id").lean())) return r.sendStatus(404);
  r.json(await AgentCall.find({ user: q.uid, deck: q.params.id, cached: false }).select("-_id route ok ms model fallback status attempts").sort("at").lean()); });
// The steps of one upload, as its checkpoints tell them.
app.get("/api/decks/:id/steps", guard, async (q, r) => { if (!oid(q.params.id) || !(await Deck.findOne({ _id: q.params.id, user: q.uid }).select("_id").lean())) return r.sendStatus(404);
  r.json((await timeline(checkpoints(), q.params.id)) || { steps: [], groups: [], stopped: null }); });
app.get("/api/decks", guard, async (q, r) => { await resumePaused(q.uid).catch(e => fault("resume:", e)); // a visit to Materials after the reset starts paused files again
  const decks = await Deck.find({ user: q.uid }).select("-cards.a -fileKey -fileHash").sort("-_id");
  r.json(decks.map(publicDeck).map(d => { const now = live.get(String(d._id)); return now ? { ...d, now: { ...now, began: undefined, seconds: Math.round((Date.now() - now.began) / 1000) } } : d; })); });
// What is left of today's allowance for the study agents, from the same count the limit uses.
app.get("/api/allowance", guard, async (q, r) => { const a = await allowance(q.uid), session = attemptId(q.query.attempt); r.json({ ...(session && { checks: await checksLeft(q.uid, session, a) }), left: a.left, total: a.total, used: a.used, tried: a.tried, cut: a.cut, resetAt: a.resetAt }); });

// 7. Daily plan; 8. review and mock test
const DUE_SHOWN = 40; // one day's worth: a long absence must not turn into a pile
app.get("/api/today", guard, async (q, r) => { const me = await User.findById(q.uid); await currentPlan(me);
  const view = todayView({ examDate: me.examDate, timezone: me.timezone, rollover: me.rolloverHour, stop: me.stopHour }), d = view.studyDate;
  const decks = await Deck.find({ user: q.uid, status: "ready" }), due = !view.newTasks ? [] : decks.flatMap(k => k.cards.filter(c => c.due <= new Date()).map(c => ({ deck: k.id, id: c.id, q: c.q, a: c.a, topic: c.topic, src: c.src, at: +c.due })))
    .sort((a, b) => a.at - b.at).slice(0, DUE_SHOWN).map(({ at, ...c }) => c);
  // The methods that suit this hour, from what the learner has to work on. Words for them are the screen's own.
  const chosen = choose({ days: view.daysToExam, hour: Math.floor(view.minutes / 60), stopHour: me.stopHour ?? undefined, mode: view.mode, on: prefsOf(me).methods, due: due.length, mistakes: await openMistakes(q.uid, decks), unseen: decks.reduce((n, k) => n + (k.mcqs || []).filter(m => !m.hidden && !m.seenAt).length, 0) });
  // A task is about a topic the learner has cards or questions on, or it is named here, so that the screen can leave it out and say what to do. The plan itself is not changed.
  const key = s => String(s ?? "").trim().toLowerCase(), held = new Set(decks.flatMap(k => [...k.cards.flatMap(c => [key(c.topic), c.topicId]), ...(k.mcqs || []).filter(m => !m.hidden).map(m => key(m.topic))]).filter(Boolean));
  const day = view.newTasks ? me.plan?.days?.find(x => x.date === d) || null : null, without = [...new Set((day?.tasks || []).filter(x => x.topic !== ALL_TOPICS && !held.has(x.topicId) && !held.has(key(x.topic))).map(x => x.topic))];
  // After the stop time no new tasks are offered: the plan day is withheld, and the screen says to stop.
  r.json({ day, without, ...(me.plan?.missedOn === d && { missed: true }), decks: decks.map(k => k.id), due, source: me.plan?.source || null, feasibility: me.plan?.feasibility || null, view, chosen }); });
app.post("/api/review", guard, async (q, r) => { const { deck, card, grade, certainty = 0 } = q.body; // grade 0 again, 1 hard, 2 good, 3 easy
  if (!oid(deck) || !oid(card) || !validGrade(grade) || ![0, 1, 2, 3].includes(certainty)) return r.status(400).json({ error: "That review could not be read." });
  const id = str(q.body.id, 80), release = claim("review", q.uid, id && `${card}:${id}`); // a double click, or a queued repeat, is one review
  if (!release) return r.status(409).json({ error: "That review is already being saved." });
  try {
  const k = await Deck.findOne({ _id: deck, user: q.uid }), c = k?.cards.id(card); if (!c) return r.sendStatus(404);
  if (id && c.lastReview === id) return r.json({ due: c.due, confidentError: grade === 0 && certainty >= 2, repeat: true });
  c.lastReview = id || undefined; const showing = readShowing(id);
  const now = Date.now(), wasRecheck = c.recheck && +c.recheck <= now, confidentError = grade === 0 && certainty >= 2;
  // FSRS keeps the memory state (stability and difficulty) of every card; the next date comes from the learner's own history.
  const state = c.memory ? { ...c.memory, due: new Date(c.memory.due), last_review: c.memory.last_review ? new Date(c.memory.last_review) : undefined } : createEmptyCard(new Date(c.due));
  const me = await User.findById(q.uid).select("examDate").lean();
  const next = schedulerFor(retentionFor(me?.examDate, now)).next(state, new Date(now), RATING_OF[grade]).card; // the target retention rises towards the exam date
  c.memory = JSON.parse(JSON.stringify(next)); c.interval = next.scheduled_days; c.due = new Date(next.due);
  // A card is never scheduled beyond the day before the exam, so the last days are for revision.
  const cap = me?.examDate ? +me.examDate - 864e5 : 0;
  if (cap > now && +c.due > cap) { c.due = new Date(cap); c.interval = Math.max(1, Math.round((cap - now) / 864e5)); }
  // A confident error is replayed tomorrow and again in a week. The week-long recheck is kept until it has itself been reviewed.
  if (confidentError) c.recheck = new Date(now + 7 * 864e5); else if (wasRecheck) c.recheck = undefined;
  await k.save();
  const book = showing ? await gradedCard(q.uid, { showing, deck, c, grade, certainty }).catch(e => { fault("card answer not kept:", e); return null; }) : null; // the review itself stands, and the end of the session sends the answer again
  r.json({ due: c.due, confidentError, ...(book && { book }) });
  } finally { release(); } });

// ---- The answers to cards. A typed answer is compared here first; only one that is not the same words or the same number is shown to the model, and at most CHECKS of those in a session.
const checksLeft = async (uid, attempt, a) => Math.max(0, Math.min(CHECKS - await CardCheck.countDocuments({ user: uid, attempt, asked: true }), (a || await allowance(uid)).left));
const bookView = e => ({ retryAt: e.retryAt, streak: e.correctStreak, cleared: !!e.clearedAt });
// One answer to a card, kept once for each session. insert: what is known when it is given; set: what the learner adds later.
async function keepCard(uid, { attempt, deck, c, insert, set = {} }) {
  const row = { user: uid, attempt, kind: "recall", deck: String(deck), card: String(c._id) };
  if (!(await Attempt.exists(row)) && !(await roomForAnswers(uid, 1))) return;
  await Attempt.updateOne(row, { $setOnInsert: { topic: plain(c.topic, 120) || "Other", qIndex: -1, at: new Date(), ...insert }, ...(Object.keys(set).length && { $set: set }) }, { upsert: true, runValidators: true });
}
// What an answer to a card does to the mistake book. It is the rule for questions: a wrong one enters or starts again, and two right ones in a row, each when the entry is due, clear it.
async function bookCard(uid, { deck, c, right, typed, missing, certainty, tryId }) {
  const questionId = cardIdOf(deck, c._id), [me, e] = await Promise.all([User.findById(uid).select("timezone rolloverHour stopHour").lean(), Mistake.findOne({ userId: uid, questionId }).lean()]);
  if (e?.lastTry === tryId) return bookView(e); if (!me) return null; const now = Date.now();
  if (!right) { const kept = await putMistake({ ...me, _id: uid }, questionId, { materialId: String(deck), topic: plain(c.topic, 120), question: String(c.q ?? "").slice(0, 600), typed: typed || "", missing: missing || "", certainty, wrongAt: new Date(now), correctStreak: 0, clearedAt: null, retryAt: retryAt(0, now, me), lastTry: tryId }); return kept ? bookView(kept) : { full: true }; }
  if (!e || e.clearedAt || +e.retryAt > now) return null;
  const next = await Mistake.findOneAndUpdate({ _id: e._id, userId: uid }, { $set: { ...afterAnswer(e, true, now, me), lastTry: tryId } }, { returnDocument: "after", runValidators: true }).lean(); return next && bookView(next);
}
const tryOf = showing => showing.id.replace(":", "-");
// The learner's own grade. With a verdict it only changes when the card returns; without one it is also the mark, and the answer says that the learner gave it.
async function gradedCard(uid, { showing, deck, c, grade, certainty }) {
  if (!(await roomForAttempt(uid, showing.attempt))) return null;
  const check = await CardCheck.findOne({ user: uid, showing: showing.id, card: String(c._id) }).lean(), marked = check?.verdict, right = marked ? marked === "right" : grade > 0;
  await keepCard(uid, { attempt: showing.attempt, deck, c, insert: { right, certainty, by: marked ? check.by : "you", ...(check && { typed: check.typed }), ...(marked && { verdict: marked, missing: check.missing, suggested: SUGGESTED[marked] }) }, set: { grade } });
  return bookCard(uid, { deck, c, right, typed: check?.typed, missing: check?.missing, certainty, tryId: tryOf(showing) });
}
const BUSY_CHECK = { error: "That answer is already being checked." };
app.post("/api/cards/:deck/:card/check", guard, writeLimit, async (q, r) => {
  const { deck, card } = q.params, showing = readShowing(q.body.id), typed = readTyped(q.body.typed), level = q.body.level ?? 0;
  if (!oid(deck) || !oid(card)) return r.sendStatus(404);
  if (!showing || !typed || ![0, 1, 2, 3].includes(level)) return r.status(400).json({ error: `Type an answer of up to ${TYPED_MAX.toLocaleString("en-GB")} characters.` });
  const c = cardAt((await Deck.findOne({ _id: deck, user: q.uid }).select("cards._id cards.topic cards.q cards.a").lean())?.cards, card); if (!c) return r.sendStatus(404);
  const release = claim("check", q.uid, showing.attempt); if (!release) return r.status(409).json(BUSY_CHECK); // one at a time in a session, so that the count holds
  const answer = async (x, book) => r.json({ verdict: x.verdict || null, missing: x.missing || "", by: x.verdict ? x.by : "you", ...(x.verdict ? { suggested: SUGGESTED[x.verdict] } : { why: x.why || "failed" }), left: await checksLeft(q.uid, showing.attempt), ...(book && { book }) });
  try {
    const old = await CardCheck.findOne({ user: q.uid, showing: showing.id }).lean(); if (old) return old.card === String(c._id) ? await answer(old) : r.status(409).json(BUSY_CHECK);
    if (!(await roomForAttempt(q.uid, showing.attempt))) return r.status(429).json(FULL_DAY); if (!(await roomForAnswers(q.uid, 1))) return r.status(409).json(FULL_ANSWERS);
    const row = { user: q.uid, showing: showing.id, attempt: showing.attempt, deck, card: String(c._id), typed }; let got = null;
    if (sameAnswer(typed, c.a)) got = { verdict: "right", missing: "", by: "app" };
    const ask = !got && await CardCheck.countDocuments({ user: q.uid, attempt: showing.attempt, asked: true }) < CHECKS;
    try { await CardCheck.create({ ...row, asked: ask, ...(got || { why: ask ? "failed" : "session" }) }); } catch (e) { if (dup(e)) return r.status(409).json(BUSY_CHECK); throw e; }
    let why = "session";
    if (ask) {
      const me = await User.findById(q.uid).select("language").lean(); why = "failed";
      try { const found = readVerdict(await agents("/check-answer", { question: String(c.q ?? "").slice(0, 4000), answer: String(c.a ?? "").slice(0, 4000), typed, language: me?.language || "English" }, { uid: q.uid, deck, unkept: true })); if (found) got = { ...found, by: "model" }; }
      catch (e) { if (e instanceof LimitError) why = "allowance"; else if (!(e instanceof UserError)) fault("answer not checked:", e); }
      // No call was made when the day's allowance was already spent, so it does not count towards the session's own.
      await CardCheck.updateOne({ user: q.uid, showing: showing.id }, { $set: got || { why, asked: why !== "allowance" }, ...(got && { $unset: { why: 1 } }) });
    }
    if (!got) return await answer({ why });
    // The answer has been marked, so it is kept now: leaving before the grade loses nothing.
    await keepCard(q.uid, { attempt: showing.attempt, deck, c, insert: { right: got.verdict === "right", certainty: level, by: got.by, typed, verdict: got.verdict, missing: got.missing, suggested: SUGGESTED[got.verdict] } });
    await answer(got, await bookCard(q.uid, { deck, c, right: got.verdict === "right", typed, missing: got.missing, certainty: level, tryId: tryOf(showing) }));
  } finally { release(); } });

// A session is sized by the minutes the student chooses (10, 15, 25 or 40). Late cards come first, topics are mixed, and questions seen longest ago come back first.
// The text of one page of an upload, so that a learner can check where a card came from.
app.get("/api/decks/:id/pages/:n", guard, async (q, r) => {
  if (!oid(q.params.id)) return r.sendStatus(404);
  const m = await Material.findOne({ user: q.uid, deck: q.params.id }).lean(), page = m?.pages.find(p => p.n === Number(q.params.n));
  if (!page) return r.status(404).json({ error: "That page is no longer held." });
  r.json({ n: page.n, unit: m.unit, text: page.text });
});
const TYPE_OF = { mcq: "mcq", several: "msq", number: "nat" };
app.get("/api/session", guard, async (q, r) => { const now = new Date();
  const { kind } = q.query; if (kind !== undefined && !KINDS.includes(kind)) return r.status(400).json({ error: "That kind of question is not known." });
  if (q.query.only === "mistakes") return r.json(await redoSession(q.uid, q.query.mistake));
  const decks = await Deck.find({ user: q.uid, status: "ready" });
  const budget = [10, 15, 25, 40].includes(+q.query.minutes) ? +q.query.minutes : 25, mode = ["recall", "mixed"].includes(q.query.mode) ? q.query.mode : "both";
  const share = mode === "both" ? [.4, .6] : mode === "recall" ? [1, 0] : [0, 1], nRecall = Math.floor(budget * share[0] / .8), nMixed = Math.floor(budget * share[1] / 2);
  const only = q.query.only === "returning"; // the evening before the exam: only the answers the learner was sure about and got wrong
  const due = decks.flatMap(k => k.cards.filter(c => only ? c.recheck : c.due <= now || (c.recheck && c.recheck <= now))
    .map(c => ({ deck: k.id, id: c.id, q: c.q, a: c.a, topic: c.topic, src: c.src, why: only || (c.recheck && c.recheck <= now) ? "sure" : "due", late: now - c.due }))).sort((a, b) => b.late - a.late);
  const returningIds = new Set(decks.flatMap(k => k.cards.filter(c => c.recheck).map(c => c.id))); // cards that came back after an answer the learner was sure of and got wrong
  const recall = interleaveTopics(due, c => c.topic, nRecall).map(({ late, ...c }) => c);
  const pool = decks.flatMap(k => (k.mcqs || []).map((m, i) => ({ deck: k.id, i, ...m, why: m.seenAt ? "oldest" : "unseen" }))).filter(m => !m.hidden).sort((a, b) => (a.seenAt ? +new Date(a.seenAt) : 0) - (b.seenAt ? +new Date(b.seenAt) : 0));
  if (q.query.only === "short") { // the ten-minute day: the same cards, questions and notebook, in a shorter session
    const book = (await notebookOf(q.uid)).entries.filter(x => x.due), short = shortDay({ mistakes: redoItems(book), cards: interleaveTopics(due, c => c.topic, due.length).map(({ late, ...c }) => c), pool: interleaveTopics(pool, m => m.topic, pool.length).map(({ seenAt, ...m }) => m) });
    return r.json({ ...short, dueCount: due.length, returning: 0, minutes: Math.max(1, Math.round(short.recall.length * .8 + (short.mistakes.length + short.mixed.length) * 2)) }); }
  const same = kind ? pool.filter(m => (m.type || "mcq") === TYPE_OF[kind]) : pool; // one kind of question, when there are enough of it to fill the time
  const mixed = interleaveTopics(same.length >= nMixed ? same : pool, m => m.topic, nMixed).map(({ seenAt, ...m }) => m);
  r.json({ recall, mixed, dueCount: due.length, returning: recall.filter(c => returningIds.has(c.id)).length, minutes: Math.max(1, Math.round(recall.length * .8 + mixed.length * 2)) }); });
// An attempt is stored once. Two requests with the same attempt id at the same moment (a double tap, a retry) must not both be stored: the second is refused with 409 while the first
// is running here, and a unique index on (user, attempt, topic) covers requests that reach different API processes.
const inFlight = new Set();
const claim = (route, uid, attempt) => { if (!attempt) return () => {}; const k = `${route}:${uid}:${attempt}`; if (inFlight.has(k)) return null; inFlight.add(k); return () => inFlight.delete(k); };
async function storeAttempt(uid, attempt, topics, answers, extra) { // "stored", "duplicate" if this attempt is already there, or "full" if the account may keep no more
  if (attempt && await Result.exists({ user: uid, attempt })) return "duplicate";
  if (!(await roomForAnswers(uid, cleanAnswers(answers).length, cleanTopics(topics).length))) return "full";
  try { await Result.insertMany(cleanTopics(topics).map(t => ({ ...t, user: uid, attempt }))); } catch (e) { if (attempt && dup(e)) return "duplicate"; throw e; }
  // An answer kept as it was given (POST /api/answers) stays as it is; only the learner's tag can be newer.
  const kept = new Set((attempt ? await Attempt.find({ user: uid, attempt }).select("deck qIndex kind card").lean() : []).filter(a => a.kind === "mixed" || a.card).map(a => `${a.deck}:${a.kind === "mixed" ? a.qIndex : a.card}`)), list = Array.isArray(answers) ? answers : [], is = a => a && kept.has(`${a.deck}:${a.kind === "recall" ? a.card : a.i}`);
  for (const a of cleanAnswers(list.filter(is)).filter(x => x.kind === "mixed")) if (a.errorType) await Attempt.updateOne({ user: uid, attempt, deck: a.deck, qIndex: a.qIndex, kind: "mixed" }, { $set: { errorType: a.errorType } });
  const rest = kept.size ? list.filter(a => !is(a)) : answers;
  await saveAnswers(uid, attempt, rest, extra); await noteWrong(uid, rest).catch(e => fault("notebook not updated:", e)); return "stored"; }
// The id of a session or a paper is chosen by the browser, so it has one form, and an account may begin only so many in 24 hours. One that is already stored can go on.
const ATTEMPT_ID = /^[A-Za-z0-9-]{1,64}$/, attemptId = v => (typeof v === "string" && ATTEMPT_ID.test(v) ? v : ""), BAD_ATTEMPT = { error: "That session could not be read." };
const MAX_ATTEMPTS = whole(process.env.ATTEMPTS_PER_DAY, 1, 1e5, 200), FULL_DAY = { error: `Your account has reached the limit of ${MAX_ATTEMPTS} sessions in 24 hours. Try again later.`, code: "full" };
const HELD_IN = [[Attempt, "user"], [Result, "user"], [Score, "user"], [Study, "userId"], [Paper, "user"], [CardCheck, "user"]];
async function roomForAttempt(uid, attempt) {
  if ((await Promise.all(HELD_IN.map(([M, who]) => M.exists({ [who]: uid, attempt })))).some(Boolean)) return true;
  const since = new Date(Date.now() - 864e5); return new Set((await Promise.all(HELD_IN.map(([M, who]) => M.distinct("attempt", { [who]: uid, at: mongoose.trusted({ $gte: since }) })))).flat().filter(Boolean)).size < MAX_ATTEMPTS;
}
const MAX_STUDY = whole(process.env.MAX_STUDY_TIMES, 1, 1e6, 5000), FULL_STUDY = { error: `Your account has reached the limit of ${MAX_STUDY} stored sessions, so this one could not be saved.`, code: "full" };
const BUSY_ATTEMPT = { error: "That submission is already being saved." }, SUBMITTED = { error: "That paper has already been submitted.", submitted: true };
const seconds = v => (Number.isFinite(v) && v >= 0 && v <= 86400 ? Math.floor(v) : undefined); // time spent on a paper, at most a day
app.post("/api/results", guard, async (q, r) => { const attempt = attemptId(q.body.attempt); if (!attempt) return r.status(400).json(BAD_ATTEMPT); const release = claim("results", q.uid, attempt);
  if (!release) return r.status(409).json(BUSY_ATTEMPT);
  try { const spent = seconds(q.body.elapsed); if (!(await roomForAttempt(q.uid, attempt))) return r.status(429).json(FULL_DAY);
    if (spent && await Study.countDocuments({ userId: q.uid }, { limit: MAX_STUDY }) >= MAX_STUDY && !(await Study.exists({ userId: q.uid, attempt })) && !(await Result.exists({ user: q.uid, attempt }))) return r.status(409).json(FULL_STUDY);
    const kept = await storeAttempt(q.uid, attempt, q.body.topics, q.body.answers); if (kept === "full") return r.status(409).json(FULL_ANSWERS); if (kept === "duplicate") return r.json({ ok: true, duplicate: true });
    if (spent) await Study.updateOne({ userId: q.uid, attempt }, { $setOnInsert: { seconds: spent, at: new Date() } }, { upsert: true }).catch(e => fault("time not stored:", e));
    await Promise.all((Array.isArray(q.body.seen) ? q.body.seen : []).slice(0, 50).filter(x => x && oid(x.deck) && Number.isInteger(x.i) && x.i >= 0).map(x => Deck.updateOne({ _id: x.deck, user: q.uid, [`mcqs.${x.i}`]: mongoose.trusted({ $exists: true }) }, { $set: { [`mcqs.${x.i}.seenAt`]: new Date() } }).catch(() => {})));
    r.json({ ok: true }); } finally { release(); } });
// One answer of a practice session, kept when it is given, so that a wrong one is in the notebook at once. It is marked here from the learner's own material.
// The first answer to a question in an attempt is the one that stands: a repeat, or a second try after the explanation was read, changes nothing.
app.post("/api/answers", guard, writeLimit, async (q, r) => { const attempt = attemptId(q.body.attempt), { deck, i, level } = q.body, BAD = { error: "That answer could not be read." };
  if (!attempt || !oid(deck) || !Number.isInteger(i) || i < 0 || ![1, 2, 3].includes(level)) return r.status(400).json(BAD);
  const m = (await Deck.findOne({ _id: deck, user: q.uid }).select("mcqs").lean())?.mcqs?.[i]; if (!m) return r.sendStatus(404);
  const chosen = readAnswer(m, q.body.chosen), [a] = cleanAnswers([{ topic: m.topic || "Other", deck: String(deck), i, level, kind: "mixed", type: m.type || "mcq", chosen }]); if (!a || chosen === undefined) return r.status(400).json(BAD);
  const release = claim("answer", q.uid, `${attempt}:${deck}:${i}`); if (!release) return r.status(409).json({ error: "That answer is already being saved." });
  try {
    const old = await Attempt.findOne({ user: q.uid, attempt, deck: a.deck, qIndex: i, kind: "mixed" }).lean(); if (old) return r.json({ right: old.right, repeat: true });
    if (!(await roomForAttempt(q.uid, attempt))) return r.status(429).json(FULL_DAY);
    if (!(await roomForAnswers(q.uid, 1))) return r.status(409).json(FULL_ANSWERS);
    const right = !wrongOn(m, a.chosen); await saveAnswers(q.uid, attempt, [{ ...a, i, level, right }]);
    if (!right) await noteWrong(q.uid, [{ ...a, i, level }]).catch(e => fault("notebook not updated:", e));
    r.json({ right });
  } finally { release(); } });
app.post("/api/reflections", guard, reflectLimit, async (q, r) => { const text = plain(q.body.text, 500); if (!text) return r.status(400).json({ error: "Write a sentence first." });
  await User.findByIdAndUpdate(q.uid, { $push: { reflections: { $each: [{ text }], $slice: -50 } } }); r.json({ ok: true }); });
// The look back on this study day, and the small step of this week. A second answer replaces the first.
const BAD_CHOICE = { error: "Choose one of the listed answers." };
app.post("/api/me/look-back", guard, writeLimit, reflectLimit, async (q, r) => { const { worked, change } = q.body; if (!WORKED.includes(worked) || !CHANGE.includes(change)) return r.status(400).json(BAD_CHOICE);
  const me = await User.findById(q.uid).select("timezone rolloverHour").lean(); if (!me) return r.sendStatus(401); const lookBack = { date: studyDate(Date.now(), me.timezone, me.rolloverHour ?? undefined), worked, change };
  const old = await User.updateOne({ _id: q.uid, "lookBacks.date": lookBack.date }, { $set: { "lookBacks.$": lookBack } }); if (!old.matchedCount) await User.updateOne({ _id: q.uid }, { $push: { lookBacks: { $each: [lookBack], $slice: -60 } } }); r.json({ lookBack }); });
app.post("/api/me/step", guard, writeLimit, reflectLimit, async (q, r) => { const { step } = q.body; if (!STEPS.includes(step)) return r.status(400).json(BAD_CHOICE);
  const me = await User.findById(q.uid).select("timezone rolloverHour").lean(); if (!me) return r.sendStatus(401); await User.updateOne({ _id: q.uid }, { $set: { step: { week: studyDate(weekStart(Date.now(), me), me.timezone, me.rolloverHour ?? undefined), id: step } } }); r.json({ ok: true }); });
// A finished session is counted from its totals, and one that was left early from the answers kept so far, so that an answer counts once and is never lost.
const unfinished = async uid => { const [given, done] = await Promise.all([Attempt.distinct("attempt", { user: uid }), Result.distinct("attempt", { user: uid })]), ended = new Set(done); return given.filter(a => a && !ended.has(a)); };
app.get("/api/progress", guard, async (q, r) => { const open = await unfinished(q.uid), rows = (await Promise.all([Result.aggregate(topicTotals(accountId(q.uid), new Date())), open.length ? Attempt.aggregate(openTotals(accountId(q.uid), new Date(), open)) : []])).flat(), by = new Map();
  rows.forEach(x => { const o = by.get(x.topic) || { topic: x.topic, correct: 0, total: 0, confidentWrong: 0, last: null, weeks: Array.from({ length: 8 }, () => ({ correct: 0, total: 0 })) }; by.set(x.topic, o);
    o.correct += x.correct; o.total += x.total; o.confidentWrong += x.confidentWrong || 0; if (!o.last || x.last > o.last) o.last = x.last; if (x.week >= 0) o.weeks[x.week] = { correct: o.weeks[x.week].correct + x.correct, total: o.weeks[x.week].total + x.total }; }); // weeks[0] is the last seven days
  r.json([...by.values()].sort((a, b) => a.topic.localeCompare(b.topic))); });

// How many answers were to questions and how many to cards, and who marked them: the app (with the model, for a typed answer), or the learner.
app.get("/api/progress/marks", guard, async (q, r) => { const rows = await Attempt.aggregate(markedTotals(accountId(q.uid))), of = f => rows.filter(f).reduce((a, x) => ({ n: a.n + x.n, right: a.right + (x.right ? x.n : 0) }), { n: 0, right: 0 }), self = x => x.kind === "recall" && !["app", "model"].includes(x.by);
  r.json({ questions: of(x => x.kind !== "recall"), cards: of(x => x.kind === "recall"), app: of(x => !self(x)), you: of(self) }); });
// Everything answered in one session, and what it shows. It is read from the stored answers, so it is the same after a reload.
app.get("/api/results/:attempt", guard, async (q, r) => { const attempt = attemptId(q.params.attempt), rows = attempt ? await Attempt.find({ user: q.uid, attempt }).sort({ at: 1, _id: 1 }).limit(PAPER_MAX * 2).lean() : []; if (!rows.length) return r.sendStatus(404);
  const own = await Deck.find({ user: q.uid, status: "ready" }).select("mcqs cards._id cards.topic cards.q cards.a cards.due").lean(), me = await User.findById(q.uid).select("timezone rolloverHour stopHour").lean(), now = new Date();
  const open = await Mistake.find({ userId: q.uid, clearedAt: null }).select("questionId retryAt clearedAt").lean(), book = new Map(open.map(e => [e.questionId, e])), items = resultItems(rows, own, book, { named: questionIdOf, cardNamed: cardIdOf });
  const { topics } = analyse(await Attempt.aggregate(answerTotals(accountId(q.uid), now)), now), lines = resultLines(rows.map(a => a.topic), topics);
  const entered = new Set(items.filter(x => x.verdict !== "right").map(x => (x.kind === "recall" ? cardIdOf(x.deck, x.card) : questionIdOf(x.deck, x.i)))), next = nextStep({ mistakes: open.filter(e => isDue(e, now, me)).length, cards: own.reduce((n, d) => n + (d.cards || []).filter(c => new Date(c.due) <= now).length, 0), questions: own.reduce((n, d) => n + (d.mcqs || []).filter(m => !m.hidden && !m.seenAt).length, 0), entered: [...entered].filter(k => book.has(k)).length });
  r.json({ items, ...lines, next }); });

// The last eight sessions or papers with questions, oldest first, and the certainty marks of this week's answers.
app.get("/api/progress/sessions", guard, async (q, r) => {
  const me = await User.findById(q.uid).select("timezone rolloverHour").lean(); if (!me) return r.sendStatus(401);
  const [sessions, week] = await Promise.all([lastQuizzes(q.uid, 8), Attempt.find({ user: q.uid, kind: "mixed", at: mongoose.trusted({ $gte: weekStart(Date.now(), me) }) }).select("right certainty").lean()]), said = week.filter(a => a.certainty > 0), { right, wrong } = RULES.generic.certainty;
  r.json({ sessions: sessions.reverse(), week: { questions: said.length, marks: said.reduce((s, a) => s + (a.right ? right : wrong)[a.certainty], 0) } }); });

// The saved exam as its profile gives it, and the marks of the latest mock test taken under that exam. An exam with no profile has no totals and no sections.
// A profile may list a subject once for each question type; here each subject appears once, with its marks added up (null where the profile does not give them).
const examSummary = exam => { const key = ruleIdFor(exam), p = Object.hasOwn(PROFILES, key) ? PROFILES[key] : null, by = new Map();
  for (const x of p?.sections || []) { const own = x.marks ?? (x.count != null && x.correct != null ? x.count * x.correct : null), sum = by.has(x.subject) ? by.get(x.subject) : 0; by.set(x.subject, own == null || sum == null ? null : sum + own); }
  return { key, name: p ? RULES[key].label : exam || "", totalMarks: p?.totalMarks ?? null, durationMinutes: p?.durationMin ?? null, sections: [...by].map(([name, marks]) => ({ name, marks })) }; };
app.get("/api/progress/exam", guard, async (q, r) => {
  const me = await User.findById(q.uid).select("exam").lean(), last = await Score.findOne({ user: q.uid, exam: me?.exam ?? null }).sort({ at: -1 }).select("at net maxMarks correct wrong unattempted").lean();
  r.json({ exam: examSummary(me?.exam), latestMock: last ? { takenAt: new Date(last.at).toISOString(), netMarks: Math.round(last.net * 1e4) / 1e4, maxMarks: last.maxMarks, correct: last.correct, wrong: last.wrong, unattempted: last.unattempted } : null }); });

// How sure the learner said they were, over the last seven days, from stored attempts only.
app.get("/api/confidence", guard, async (q, r) => r.json(confidenceSummary(await Attempt.find({ user: q.uid, at: mongoose.trusted({ $gt: new Date(Date.now() - 7 * 864e5) }) }).select("certainty right at").lean())));
app.post("/api/report", guard, reportLimit, async (q, r) => {
  const { deck, i, reason } = q.body;
  if (typeof deck !== "string" || !oid(deck) || !Number.isInteger(i) || i < 0 || !REPORT_REASONS.includes(reason)) return r.status(400).json({ error: "Choose what is wrong with the question." });
  const release = claim("report", q.uid, `${deck}:${i}`); // a double click is one report
  if (!release) return r.status(409).json({ error: "That report is already being saved." });
  try {
    const d = await Deck.findOne({ _id: deck, user: q.uid }), m = d?.mcqs?.[i]; if (!m) return r.sendStatus(404);
    const kept = await Report.findOneAndUpdate({ user: q.uid, deck, qIndex: i, question: String(m.q).slice(0, 600) }, { $set: { reason, at: new Date() } }, { upsert: true, returnDocument: "after" }).lean(); // reported again: the newer reason stands
    await Deck.updateOne({ _id: deck, user: q.uid }, { $set: { [`mcqs.${i}.hidden`]: true } });
    r.json({ reported: true, id: String(kept._id) });
  } finally { release(); } });
// The questions that are left out, the newest report first, and the way back. An older record that did not leave its question out is not listed.
app.get("/api/reports", guard, async (q, r) => {
  const rows = await Report.find({ user: q.uid }).sort({ at: -1 }).lean(), named = [...new Set(rows.map(x => x.deck))].filter(oid), decks = named.length ? await Deck.find({ user: q.uid, _id: mongoose.trusted({ $in: named }) }).select("title mcqs.q mcqs.hidden").lean() : [], by = new Map(decks.map(d => [String(d._id), d])), seen = new Set();
  r.json(rows.flatMap(x => { const d = by.get(x.deck), i = questionAt(d?.mcqs, x.qIndex, x.question), key = `${x.deck}:${i}`; if (!d || i === null || !d.mcqs[i].hidden || seen.has(key)) return []; seen.add(key);
    return [{ id: String(x._id), deck: x.deck, title: d.title, question: x.question, reason: REPORT_REASONS.includes(x.reason) ? x.reason : null, at: x.at }]; }).slice(0, 200)); });
app.delete("/api/reports/:id", guard, writeLimit, async (q, r) => {
  const x = oid(q.params.id) && await Report.findOne({ _id: q.params.id, user: q.uid }).lean(); if (!x) return r.sendStatus(404);
  const list = (await Deck.findOne({ _id: x.deck, user: q.uid }).select("mcqs.q").lean())?.mcqs, i = questionAt(list, x.qIndex, x.question);
  if (list && i !== null) await Deck.updateOne({ _id: x.deck, user: q.uid }, { $unset: { [`mcqs.${i}.hidden`]: 1 } });
  await Report.deleteMany({ user: q.uid, deck: x.deck, qIndex: x.qIndex, question: x.question }); r.json({ undone: true }); });
// ---- The mistake notebook. Whether an answer was wrong is decided here, from the stored answer and the key in the learner's own material, never from what the browser says.
const keyed = m => ({ type: m.type || "mcq", answer: m.answer }), wrongOn = (m, chosen) => !isCorrect(keyed(m).type, m.answer, chosen);
// The answer as it can be marked and kept, or undefined when it is blank or could not have been given to this question.
const readAnswer = (m, chosen) => { const { type } = keyed(m), there = x => Number.isInteger(x) && x >= 0 && x < (m.options || []).length;
  if (type === "msq") return Array.isArray(chosen) && chosen.length && chosen.every(there) ? [...new Set(chosen)].sort((a, b) => a - b) : undefined;
  if (type === "nat") { const x = typeof chosen === "number" || (typeof chosen === "string" && chosen.length <= 500 && chosen.trim()) ? Number(chosen) : NaN; return Number.isFinite(x) ? x : undefined; }
  return there(chosen) ? chosen : undefined; };
// How the notebook keeps that answer (see the schema), and how it is shown again. An entry made before this rule holds a list or a number, which is shown as it is.
const toKeep = (m, given) => (keyed(m).type === "msq" ? given.join(",") : keyed(m).type === "nat" ? String(given) : given);
const toShow = (m, kept) => (typeof kept !== "string" || !m ? kept : keyed(m).type === "msq" ? kept.split(",").map(Number) : keyed(m).type === "nat" ? Number(kept) : kept);
const left = chosen => chosen == null || chosen === -1 || (Array.isArray(chosen) && !chosen.length); // a question left blank is not a mistake
// How many entries one notebook may hold, and how many study times one account may have. An entry or a time that is already there can still change.
const MAX_MISTAKES = whole(process.env.MAX_MISTAKES, 1, 1e6, 5000), FULL_BOOK = { error: `Your mistake book is full: it holds ${MAX_MISTAKES} entries. Delete an upload to remove the entries made from it, then try again.`, code: "full" };
// Adds an entry, or starts an old one again; null when the notebook is full. A cause or note the learner gave stays unless a new one comes with the answer.
async function keepWrong(me, { deck, i, m, chosen, certainty, wrongAt, cause, note }) {
  const answer = readAnswer(m, chosen); if (answer === undefined) return null; // no answer to this question: nothing to keep
  const given = { ...(cause && { cause }), ...(note !== undefined && { note }) };
  const set = { materialId: deck, topic: plain(m.topic, 120), question: String(m.q ?? "").slice(0, 600), chosenAnswer: toKeep(m, answer), certainty, wrongAt, correctStreak: 0, clearedAt: null, retryAt: retryAt(0, Date.now(), me), ...given };
  return putMistake(me, questionIdOf(deck, i), set);
}
async function putMistake(me, questionId, set) {
  const entry = { userId: me._id, questionId };
  if (!(await Mistake.exists(entry)) && await Mistake.countDocuments({ userId: me._id }, { limit: MAX_MISTAKES }) >= MAX_MISTAKES) return null;
  const write = () => Mistake.findOneAndUpdate(entry, { $set: set, $setOnInsert: { createdAt: new Date() } }, { upsert: true, returnDocument: "after", runValidators: true }).lean();
  try { return await write(); } catch (e) { if (dup(e)) return write(); throw e; } // two requests made the same entry at once: the second updates it
}
async function noteWrong(uid, answers) { // every wrong answer of a stored session or test
  const list = cleanAnswers(answers).filter(a => a.kind === "mixed" && oid(a.deck) && a.qIndex >= 0 && !left(a.chosen)); if (!list.length) return;
  const [me, decks] = await Promise.all([User.findById(uid).select("timezone rolloverHour stopHour").lean(), Deck.find({ user: uid, _id: mongoose.trusted({ $in: [...new Set(list.map(a => a.deck))] }) }).select("mcqs").lean()]); if (!me) return;
  const by = new Map(decks.map(d => [String(d._id), d.mcqs || []])), now = new Date();
  for (const a of list) { const m = by.get(a.deck)?.[a.qIndex]; if (m && wrongOn(m, a.chosen)) await keepWrong({ ...me, _id: uid }, { deck: a.deck, i: a.qIndex, m, chosen: a.chosen, certainty: a.certainty, wrongAt: now, cause: CAUSE_OF_TAG[a.errorType] }); }
}
// How many entries are open, without those whose question the learner has reported.
async function openMistakes(uid, decks) {
  const open = { userId: uid, clearedAt: null }, total = await Mistake.countDocuments(open), by = new Map(decks.filter(k => (k.mcqs || []).some(m => m.hidden)).map(k => [String(k._id), k.mcqs])); if (!total || !by.size) return total;
  const rows = await Mistake.find({ ...open, materialId: mongoose.trusted({ $in: [...by.keys()] }) }).select("materialId questionId question").lean();
  return total - rows.filter(e => { if (cardIn(e.questionId)) return false; const list = by.get(e.materialId), i = questionAt(list, Number(e.questionId.split(":")[1]), e.question); return i !== null && list[i].hidden; }).length;
}
// The learner's entries with the question each is about. One whose question is gone, or has been reported, is left out.
async function notebookOf(uid) {
  const [me, rows] = await Promise.all([User.findById(uid).select("timezone rolloverHour stopHour").lean(), Mistake.find({ userId: uid }).sort({ clearedAt: 1, retryAt: 1 }).lean()]);
  const named = [...new Set(rows.map(e => e.materialId))].filter(oid), decks = named.length ? await Deck.find({ user: uid, _id: mongoose.trusted({ $in: named }) }).select(rows.some(e => cardIn(e.questionId)) ? "mcqs cards._id cards.topic cards.q cards.a cards.src" : "mcqs").lean() : []; // only the materials the entries are about
  const by = new Map(decks.map(d => [String(d._id), d.mcqs || []])), cards = new Map(decks.map(d => [String(d._id), d.cards || []])), now = Date.now();
  const entries = rows.flatMap(e => { const id = cardIn(e.questionId); if (id) { const c = cardAt(cards.get(e.materialId), id, e.question); return c ? [{ e, c, due: isDue(e, now, me) }] : []; }
    const list = by.get(e.materialId), i = questionAt(list, Number(e.questionId.split(":")[1]), e.question); return i === null || list[i].hidden ? [] : [{ e, m: list[i], i, due: isDue(e, now, me) }]; });
  return { me, entries };
}
const shownMistake = (e, due, m) => ({ id: String(e._id), questionId: e.questionId, topic: e.topic, question: e.question, chosenAnswer: toShow(m, e.chosenAnswer), certainty: e.certainty, cause: e.cause || null, note: e.note || "", retryAt: e.retryAt, correctStreak: e.correctStreak, clearedAt: e.clearedAt || null, createdAt: e.createdAt, due: !!due });
// Questions from the notebook for the session player: one entry, or every open one, the soonest first.
const redoItems = list => list.map(({ e, m, i, c }) => { const why = e.certainty >= 2 ? "sure" : "mistake"; if (c) return { kind: "recall", why, deck: e.materialId, id: String(c._id), q: c.q, a: c.a, topic: c.topic, src: c.src, mistake: String(e._id) }; const { seenAt: _seen, ...rest } = m; return { deck: e.materialId, i, ...rest, why, mistake: String(e._id) }; });
async function redoSession(uid, id) {
  const { entries } = await notebookOf(uid), open = entries.filter(x => !x.e.clearedAt), chosen = id === undefined ? open : open.filter(x => String(x.e._id) === id);
  const items = redoItems(chosen), recall = items.filter(x => x.kind === "recall"), mixed = items.filter(x => x.kind !== "recall");
  return { recall, mixed, dueCount: 0, returning: 0, minutes: Math.max(1, Math.round(recall.length * .8 + mixed.length * 2)) };
}
const NOT_WRONG = { error: "There is no wrong answer to that question on record." }, BAD_MISTAKE = { error: "That entry of the mistake book could not be read." };
app.post("/api/mistakes", guard, writeLimit, async (q, r) => { const id = readQuestionId(q.body.questionId), { cause } = q.body, note = readNote(q.body.note);
  if (!id || (cause !== undefined && !CAUSES.includes(cause))) return r.status(400).json(BAD_MISTAKE);
  if (note === null) return r.status(400).json({ error: "A note can have up to 200 characters." });
  const m = (await Deck.findOne({ _id: id.deck, user: q.uid }).select("mcqs").lean())?.mcqs?.[id.i]; if (!m) return r.sendStatus(404);
  const [me, old, last] = await Promise.all([User.findById(q.uid).select("timezone rolloverHour stopHour").lean(), Mistake.findOne({ userId: q.uid, questionId: questionIdOf(id.deck, id.i) }).lean(),
    Attempt.findOne({ user: q.uid, deck: id.deck, qIndex: id.i, kind: "mixed" }).sort({ at: -1 }).lean()]);
  const given = { ...(cause && { cause }), ...(note !== undefined && { note }) }, newer = last && readAnswer(m, last.chosen) !== undefined && wrongOn(m, last.chosen) && (!old || +last.at > +(old.wrongAt || 0));
  if (!old && !newer) return r.status(409).json(NOT_WRONG);
  // Naming the cause of an answer already in the notebook changes only the cause and the note.
  const e = newer ? await keepWrong({ ...me, _id: q.uid }, { deck: id.deck, i: id.i, m, chosen: last.chosen, certainty: last.certainty, wrongAt: last.at, ...given })
    : Object.keys(given).length ? await Mistake.findOneAndUpdate({ _id: old._id, userId: q.uid }, { $set: given }, { returnDocument: "after", runValidators: true }).lean() : old;
  if (!e) return newer ? r.status(409).json(FULL_BOOK) : r.sendStatus(404); r.json({ mistake: shownMistake(e, isDue(e, Date.now(), me), m) }); });
app.get("/api/mistakes", guard, async (q, r) => { const { cause, status } = q.query;
  if ((cause !== undefined && !CAUSES.includes(cause)) || (status !== undefined && !["open", "cleared"].includes(status))) return r.status(400).json(BAD_MISTAKE);
  const { me, entries } = await notebookOf(q.uid), week = weekStart(Date.now(), me), n = f => entries.filter(f).length;
  // The counts are of the whole notebook, whatever the filter.
  const counts = { total: entries.length, open: n(x => !x.e.clearedAt), due: n(x => x.due), clearedThisWeek: n(x => x.e.clearedAt && x.e.clearedAt >= week), byCause: Object.fromEntries(CAUSES.map(c => [c, n(x => x.e.cause === c)])) };
  r.json({ counts, items: entries.filter(({ e }) => (!cause || e.cause === cause) && (!status || !!e.clearedAt === (status === "cleared"))).map(({ e, m, i, c, due }) => (c ? { ...shownMistake(e, due), type: "card", deck: e.materialId, card: String(c._id), typed: e.typed || "", missing: e.missing || "", answer: c.a, src: c.src } : { ...shownMistake(e, due, m), deck: e.materialId, i, type: m.type || "mcq", options: m.options, answer: m.answer, src: m.src })) }); });
// One redo. It is marked here from the stored key, as a first answer is. Nothing else in the body is accepted, so the browser cannot say that it was right,
// and an entry that has not come back yet, or is cleared, stays as it is.
const TRY_ID = /^[A-Za-z0-9-]{1,80}$/, EARLY = { error: "This question is not due yet, so this answer does not count towards clearing it.", code: "early" };
app.post("/api/mistakes/:id/attempt", guard, writeLimit, async (q, r) => { const { id: tryId, chosen } = q.body;
  if (!oid(q.params.id)) return r.sendStatus(404); if (Object.keys(q.body).some(k => k !== "id" && k !== "chosen") || typeof tryId !== "string" || !TRY_ID.test(tryId)) return r.status(400).json(BAD_MISTAKE);
  const release = claim("mistake", q.uid, q.params.id); if (!release) return r.status(409).json({ error: "That answer is already being saved." });
  try {
    const [me, e] = await Promise.all([User.findById(q.uid).select("timezone rolloverHour stopHour").lean(), Mistake.findOne({ _id: q.params.id, userId: q.uid }).lean()]); if (!e) return r.sendStatus(404); if (cardIn(e.questionId)) return r.status(400).json(BAD_MISTAKE); // a card is answered in a session
    const list = (await Deck.findOne({ _id: e.materialId, user: q.uid }).select("mcqs").lean())?.mcqs, i = questionAt(list, Number(e.questionId.split(":")[1]), e.question); if (!list || i === null) return r.sendStatus(404);
    if (e.lastTry === tryId) return r.json({ mistake: shownMistake(e, isDue(e, Date.now(), me), list[i]), right: e.correctStreak > 0, repeat: true });
    const given = readAnswer(list[i], chosen); if (given === undefined) return r.status(400).json(BAD_MISTAKE);
    if (e.clearedAt || +e.retryAt > Date.now()) return r.status(409).json(EARLY);
    const right = !wrongOn(list[i], given), next = await Mistake.findOneAndUpdate({ _id: e._id, userId: q.uid }, { $set: { ...afterAnswer(e, right, Date.now(), me), ...(!right && { wrongAt: new Date(), chosenAnswer: toKeep(list[i], given) }), lastTry: tryId } }, { returnDocument: "after", runValidators: true }).lean();
    if (!next) return r.sendStatus(404); r.json({ mistake: shownMistake(next, isDue(next, Date.now(), me), list[i]), right });
  } finally { release(); } });
// The Analyst's count of the learner's own tags, topic by topic.
app.get("/api/mistakes/topics", guard, async (q, r) => { const me = await User.findById(q.uid), found = await analysisFor(me, syllabusOf(me));
  r.json(found.topics.filter(t => Object.keys(t.mistakes).length).map(t => ({ topic: found.units.find(u => u.id === t.id)?.title || t.id, mistakes: t.mistakes }))); });
app.get("/api/calibration", guard, async (q, r) => { const rows = await Attempt.aggregate(certaintyTotals(accountId(q.uid))), count = f => rows.filter(f).reduce((s, x) => s + x.n, 0);
  r.json([1, 2, 3].map(level => ({ level, n: count(x => x.certainty === level), right: count(x => x.certainty === level && x.right) }))); });
app.get("/api/plan", guard, async (q, r) => { const me = await User.findById(q.uid); await currentPlan(me); r.json(me.plan || null); });
// Every unit of the syllabus with its figures (accuracy is null where nothing has been answered), then any topic filed under no unit.
app.get("/api/analysis", guard, async (q, r) => { const me = await User.findById(q.uid), id = syllabusOf(me), found = await analysisFor(me, id), by = new Map(found.topics.map(t => [t.id, t]));
  const none = { attempts: 0, correct: 0, confidentErrors: 0, accuracy: null }, known = new Set(found.units.map(u => u.id));
  r.json({ syllabus: found.units.length ? id : null, subjects: found.units.length ? loadSyllabus(id).subjects : [],
    units: found.units.map(u => ({ id: u.id, subject: u.subject, title: u.title, ...none, ...by.get(u.id) })),
    other: found.topics.filter(t => !known.has(t.id)).map(t => ({ ...t, title: t.id })), weak: found.weak.map(t => ({ id: t.id, ...evidence(t, found.units) })) }); });
const NO_DEADLINE = { error: "Set your exam date first, or give a goal such as 6 hours." };
// The planner's routes. No model is called, so a rebuild costs nothing beyond the ordinary request limit.
const number = (v, lo, hi) => typeof v === "number" && v >= lo && v <= hi;
const ratingList = v => { if (v === undefined) return null; if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const list = Object.entries(v); return list.length > 200 || list.some(([k, x]) => k.length > 120 || reserved(k) || ![0, 1, 2, 3].includes(x)) ? false : list; };
const BAD_RATING = { error: "Rate each chapter from 0 to 3." };
// A chapter has one rating, and a new one replaces it, so only the number of chapters can grow. The longest syllabus here has fewer than 100; 500 leaves room for a learner's own topics.
const MAX_RATINGS = whole(process.env.MAX_SELF_RATINGS, 1, 1e5, 500), FULL_RATINGS = { error: `Your account can keep ratings for up to ${MAX_RATINGS} chapters, so these were not saved.`, code: "full" };
const addRatings = (me, list) => { const old = me.selfRatings || [], next = [...new Map([...old, ...list])]; if (next.length > MAX_RATINGS && next.length > old.length) return false; me.selfRatings = next; return true; };
// The exam date sent with a rebuild: a day, or the moment the date picker sends, read as the learner's calendar date. Only the day is kept.
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;
const examDay = (v, zone) => { if (typeof v !== "string" || !MOMENT.test(v)) return isoDate(v);
  const moment = new Date(v); return isoDate(v.slice(0, 10)) && !isNaN(moment) ? isoDate(calendarDate(moment, zone)) : null; };
app.post("/api/plan/rebuild", guard, rebuildLimit, async (q, r) => { const { within, at, hoursPerDay, hoursPerTopic, syllabus, selfRatings } = q.body;
  if (syllabus !== undefined && !["material", "none", ...SYLLABUS_IDS].includes(syllabus)) return r.status(400).json({ error: "Choose one of the listed syllabuses." });
  if (hoursPerDay !== undefined && !number(hoursPerDay, 0.5, 16)) return r.status(400).json({ error: "Give between half an hour and 16 hours a day." });
  if (hoursPerTopic !== undefined && !number(hoursPerTopic, 0.5, 50)) return r.status(400).json({ error: "Give between half an hour and 50 hours a topic." });
  const ratings = ratingList(selfRatings); if (ratings === false) return r.status(400).json(BAD_RATING);
  const me = await User.findById(q.uid), was = filingFor(me); let day = null;
  if (SYLLABUS_IDS.includes(syllabus) && !syllabusesFor(me).includes(syllabus)) return r.status(400).json({ error: "Choose one of the listed syllabuses." });
  if (at !== undefined) { day = examDay(at, me.timezone); if (!day) return r.status(400).json({ error: "Enter the exam date as a real day (year, month, day)." });
    const ahead = (day - isoDate(calendarDate(Date.now(), me.timezone))) / 864e5; // from yesterday, so that a date still current in another time zone is not refused
    if (ahead < -1) return r.status(400).json({ error: "Choose an exam date no earlier than yesterday." }); if (ahead > MAX_DAYS_AHEAD) return r.status(400).json({ error: "Choose an exam date within the next five years." }); }
  try {
    let deadline = null;
    if (within !== undefined) { const x = resolveDeadline({ within }, new Date()); deadline = { at: x.at.toISOString(), hourly: x.hourly }; }
    else if (day) deadline = { at: day.toISOString(), hourly: false };
    if (!deadline && !me.examDate) return r.status(400).json(NO_DEADLINE);
    if (ratings && !addRatings(me, ratings)) return r.status(409).json(FULL_RATINGS);
    me.planSettings = { syllabus, hoursPerDay, hoursPerTopic, deadline, within: within ?? null, at: day && day.toISOString().slice(0, 10) };
    const next = await replan(me, { syllabus, hoursPerDay, hoursPerTopic, deadline, studied: me.plan?.source === "planner" ? me.plan.input?.studied : [] });
    if (!next.feasibility.topics) return r.status(400).json({ error: "Add some study material first, so the plan has topics to schedule." });
    me.plan = next; await me.save(); r.json({ days: next.days, feasibility: next.feasibility, refile: !!filingFor(me) && filingFor(me) !== was });
  } catch (e) { if (e instanceof PlannerError) return r.status(400).json({ error: e.message }); throw e; } });
// What Settings shows: the saved choices, the syllabuses there are, and our default estimates.
app.get("/api/plan/settings", guard, async (q, r) => { const me = await User.findById(q.uid), s = me.planSettings || {};
  r.json({ syllabus: s.syllabus || SYLLABUS_FOR[me.exam] || "none", within: s.within || null, at: s.at || null, hoursPerDay: s.hoursPerDay || DEFAULTS.hoursPerDay, hoursPerTopic: s.hoursPerTopic || DEFAULTS.hoursPerTopic,
    defaults: { hoursPerDay: DEFAULTS.hoursPerDay, hoursPerTopic: DEFAULTS.hoursPerTopic }, ratings: table(me.selfRatings || []), syllabuses: syllabusesFor(me).map(id => ({ id, label: `${loadSyllabus(id).exam} ${loadSyllabus(id).year}` })) }); });
app.put("/api/plan/ratings", guard, async (q, r) => { const ratings = ratingList(q.body.ratings); if (!ratings) return r.status(400).json(BAD_RATING);
  const me = await User.findById(q.uid); if (!addRatings(me, ratings)) return r.status(409).json(FULL_RATINGS); await me.save(); r.json({ ok: true }); });
app.get("/api/syllabus/:id", guard, async (q, r) => { if (!SYLLABUS_IDS.includes(q.params.id)) return r.sendStatus(404);
  const s = loadSyllabus(q.params.id); r.json({ id: q.params.id, exam: s.exam, subjects: s.subjects, units: s.units.map(u => ({ id: u.id, subject: u.subject, title: u.title })) }); });
app.get("/api/plan/feasibility", guard, async (q, r) => { const me = await User.findById(q.uid);
  const out = await draft(me, me.plan?.source === "planner" ? me.plan.input : {}); if (!out) return r.status(400).json(NO_DEADLINE); r.json(out.feasibility); });
// Complete, defer, shorten or skip one day. The change is made by planday.js, in code, never by an agent.
// A short exchange between two agents: the Analyst names the weakest topics and the Planner puts them in an order for seven days. It runs when the learner asks, and from the result page
// after a mock test, when the marks and the code-made plan are already saved. The proposal is judged and applied in code (study/agreed.js): if any part of it is not allowed, the plan stays as it was.
const CHANGED = { error: "Your plan has been changed since it was sent to the Analyst and the Planner, so their order was not used." };
const agreedView = plan => ({ found: plan?.agents?.found || [], order: plan?.agents?.order || [] });
app.post("/api/plan/explain", modelByIp, guard, explainLimit, async (q, r) => {
  const attempt = q.body.attempt === undefined ? null : attemptId(q.body.attempt); if (attempt === "") return r.status(400).json(BAD_ATTEMPT);
  const release = claim("agents", q.uid, "plan"); if (!release) return r.status(409).json({ error: "The Analyst and the Planner are already at work on your plan." });
  try {
    await currentPlan(await User.findById(q.uid)); const me = await User.findById(q.uid); // read again, so that it can be compared with what is stored when the agents have answered
    if (attempt) { // one test changes the plan once, and only while the plan is the one made from it
      const paper = await Score.findOne({ user: me._id, attempt, planned: true }).select("agreed").lean(); if (!paper) return r.sendStatus(404);
      if (me.plan?.agents && me.plan.agents.attempt === attempt) return r.json({ ...agreedView(me.plan), repeat: true });
      if (paper.agreed || me.plan?.madeAfter !== attempt) return r.status(409).json(CHANGED);
    }
    if (me.plan?.source !== "planner") return r.status(400).json({ error: "Build your plan first, then ask the Analyst and the Planner." });
    const today = localDate(me), found = await analysisFor(me, syllabusOf(me)), weak = found.weak.slice(0, 8).map((t, i) => ({ ref: `t${i + 1}`, id: t.id, ...evidence(t, found.units) }));
    if (!weak.length) return r.status(400).json({ error: "No weak topic has been found in your answers yet." });
    const base = await replan(me, me.plan.input || {}), open = base ? openDays(base.days, today) : []; if (!open.length) return r.status(400).json({ error: "No day of the next seven can be changed." });
    // The topics go by a number of ours, so that neither a name nor the learner's own words can pass for an id.
    const body = { language: me.language || "English", weakTopics: weak.map(({ ref, id: _id, ...t }) => ({ id: ref, ...t })),
      days: open.map(d => ({ date: d.date, minutes: d.minutes || 0, places: placesOn(d), tasks: d.tasks.slice(0, 6).map(t => ({ topic: t.topic, kind: t.kind, minutes: t.minutes })) })) };
    const said = readProposal(await agents("/explain-plan", body, { uid: String(me._id) }), weak, open); if (!said) { await AgentCall.updateMany({ user: me._id, route: "/explain-plan" }, { $unset: { output: 1 } }); throw new UserError("The Analyst and the Planner gave an answer that could not be used."); } // not kept, so that asking again is a new request
    // The agents may have taken a minute. What the learner did meanwhile stays: the order is applied to the plan as it is now, and only if that is still the plan they were asked about.
    const now = await User.findById(q.uid); if (!now) return r.sendStatus(401);
    if (!isDeepStrictEqual(now.plan?.days, me.plan.days)) return r.status(409).json(CHANGED);
    const next = { ...now.plan, ...base, weakTopics: now.plan.weakTopics, days: applyOrder(base.days, said.order, today), agents: { on: today, ...(attempt && { attempt }), ...said } };
    const saved = await User.updateOne({ _id: q.uid, "plan.days": now.plan.days }, { $set: { plan: next } }); if (!saved.matchedCount) return r.status(409).json(CHANGED);
    if (attempt) await Score.updateOne({ user: me._id, attempt }, { $set: { agreed: true } });
    r.json(agreedView(next));
  } catch (e) { r.status(e?.by === "service" ? 429 : e instanceof UserError ? 502 : 500).json({ error: shown(e, "The Analyst and the Planner could not finish.") }); }
  finally { release(); }
});
app.patch("/api/plan/day", guard, async (q, r) => { const me = await User.findById(q.uid);
  try { me.plan = changeDay(me.plan, { date: str(q.body.date, 10), action: str(q.body.action, 12), today: localDate(me), examDate: me.examDate?.toISOString().slice(0, 10) }); }
  catch (e) { if (e instanceof PlanError) return r.status(400).json({ error: e.message }); throw e; }
  me.markModified("plan"); await me.save(); r.json(me.plan); });

// The time of a mock test is kept here and never in the browser. The start is stored once for each paper, so a reload, a second tab or a changed clock adds nothing.
const paperView = p => ({ attempt: p.attempt, minutes: p.minutes ?? null, left: p.endsAt ? Math.max(0, Math.ceil((p.endsAt - Date.now()) / 1000)) : null }); // seconds left, so the clock of the device is not asked
const BAD_PAPER = { error: "That paper could not be read." };
// The questions of a paper as its page shows them: the options in the order of this paper, the right answer moved with them, and why each was chosen. One whose file has gone is left out.
async function paperQuestions(uid, paper) {
  const decks = await Deck.find({ user: uid, _id: mongoose.trusted({ $in: [...new Set(paper.questions.map(x => x.deck))] }) }).select("mcqs").lean(), by = new Map(decks.map(d => [String(d._id), d.mcqs || []]));
  return paper.questions.flatMap(x => { const m = by.get(x.deck)?.[x.i]; if (!m) return []; const { seenAt: _seen, ...rest } = onPage(m, x.order); return [{ ...rest, deck: x.deck, i: x.i, ...(x.why && { why: x.why }) }]; });
}
// The paper is chosen here (study/paper.js), from the learner's own questions, and kept, so that a reload gives the same one.
async function newPaper(uid, exam) {
  const now = new Date(), [decks, totals, before] = await Promise.all([Deck.find({ user: uid, status: "ready" }).select("mcqs").lean(), Attempt.aggregate(answerTotals(accountId(uid), now)), Paper.find({ user: uid }).sort({ at: -1 }).limit(5).select("questions").lean()]);
  const pool = decks.flatMap(d => (d.mcqs || []).map((m, i) => ({ ...m, deck: String(d._id), i }))).filter(m => !m.hidden), name = x => `${x.deck}:${x.i}`, held = new Map(pool.map(m => [name(m), m])), rand = () => crypto.randomInt(2 ** 32) / 2 ** 32;
  const orders = new Map(before.slice().reverse().flatMap(p => p.questions.map(x => [name(x), x.order])));
  return choosePaper({ pool, exam, weak: analyse(totals, now).weak.map(t => t.id), recent: new Set((before[0]?.questions || []).map(name)), rand }).map(x => { const order = optionOrder(held.get(name(x)), orders.get(name(x)), rand); return order ? { ...x, order } : x; });
}
// With choose: the server chooses the questions and sends them back. With questions: those are the paper, as in one begun before the server chose them.
app.post("/api/test/start", guard, async (q, r) => {
  const attempt = attemptId(q.body.attempt), list = q.body.questions, own = q.body.choose === true && list === undefined; if (!attempt) return r.status(400).json(BAD_ATTEMPT);
  const view = async p => ({ ...paperView(p), ...(own && { questions: await paperQuestions(q.uid, p) }) });
  if (!own && (!Array.isArray(list) || !list.length || list.length > PAPER_MAX || !list.every(x => x && typeof x.deck === "string" && oid(x.deck) && Number.isInteger(x.i) && x.i >= 0))) return r.status(400).json(BAD_PAPER);
  const held = await Paper.findOne({ user: q.uid, attempt }).lean(); if (held) return held.closed ? r.status(409).json(SUBMITTED) : r.json(await view(held));
  if (await Score.exists({ user: q.uid, attempt, planned: true })) return r.status(409).json(SUBMITTED);
  if (!(await roomForAttempt(q.uid, attempt))) return r.status(429).json(FULL_DAY);
  const me = await User.findById(q.uid).select("exam").lean(), decks = own ? [] : await Deck.find({ user: q.uid, _id: mongoose.trusted({ $in: [...new Set(list.map(x => x.deck))] }) }).select("mcqs.topic mcqs.type").lean(), byId = new Map(decks.map(d => [String(d._id), d.mcqs || []]));
  const questions = own ? await newPaper(q.uid, me?.exam) : list.map(({ deck, i }) => { const m = byId.get(deck)?.[i]; return m && { deck, i, topic: m.topic, type: m.type || "mcq" }; }); if (!questions.every(Boolean)) return r.status(404).json({ error: "A question of this paper is no longer in your material." }); if (!questions.length) return r.json({ attempt, minutes: null, left: null, questions: [] });
  const at = new Date(), minutes = paperMinutes(me?.exam, questions.length), paper = { user: q.uid, attempt, at, minutes, endsAt: minutes ? new Date(+at + minutes * 60e3) : null, questions, answers: [] };
  try { await Paper.create(paper); r.json(await view(paper)); }
  catch (e) { if (!dup(e)) throw e; r.json(await view(await Paper.findOne({ user: q.uid, attempt }).lean())); } }); // begun by another request at the same moment
// The answers so far, as they are given. A paper sent in too late is marked from these alone.
const orderIn = paper => new Map(paper.questions.map(x => [`${x.deck}:${x.i}`, x.order]));
const inPaper = (paper, list) => { const own = orderIn(paper); return (Array.isArray(list) ? list : []).filter(a => a && typeof a === "object" && own.has(`${a.deck}:${a.i}`)).map(a => ({ ...a, chosen: toStored(own.get(`${a.deck}:${a.i}`), a.chosen) })); }; // the options stood in this paper's own order
app.put("/api/test/answers", guard, checkLimit, async (q, r) => {
  const attempt = attemptId(q.body.attempt), list = q.body.answers; if (!attempt) return r.status(400).json(BAD_ATTEMPT); if (!Array.isArray(list) || list.length > PAPER_MAX) return r.status(400).json(BAD_PAPER);
  const paper = await Paper.findOne({ user: q.uid, attempt }).lean(); if (!paper) return r.status(404).json({ error: "That paper was not found." }); if (paper.closed) return r.status(409).json(SUBMITTED);
  if (isLate(paper)) return r.status(409).json({ error: "The time for this paper has ended.", code: "over" });
  const answers = cleanAnswers(inPaper(paper, list)).map(a => ({ topic: a.topic, deck: a.deck, i: a.qIndex, type: a.type, chosen: a.chosen, right: a.right, level: a.certainty, kind: "mixed" }));
  await Paper.updateOne({ user: q.uid, attempt, closed: false }, { $set: { answers } }); r.json(paperView(paper)); });
const isLate = paper => !!paper.endsAt && Date.now() > +paper.endsAt + PAPER_GRACE;
const isBlankAnswer = a => a.chosen === null || a.chosen === -1;
// What is marked: the answers sent in time, or for a paper that is late the ones held here, with every other question left unattempted. Totals of a late paper are counted here too.
async function answersOf(me, paper, body) {
  if (!paper) return { answers: body.answers, topics: body.topics, seconds: seconds(body.elapsed), marked: await scoreAnswers(me, body.answers) };
  const late = isLate(paper), spent = paper.endsAt ? Math.floor((Math.min(Date.now(), +paper.endsAt) - +paper.at) / 1000) : seconds(body.elapsed);
  if (!late) { const answers = inPaper(paper, body.answers); return { answers, topics: body.topics, seconds: spent, marked: await scoreAnswers(me, answers) }; }
  const orders = orderIn(paper), held = new Map((paper.answers || []).map(a => [`${a.deck}:${a.i}`, a])), answers = paper.questions.map(x => held.get(`${x.deck}:${x.i}`) || { ...x, chosen: x.type === "mcq" ? -1 : null, right: false, level: 0, kind: "mixed" });
  const marked = await scoreAnswers(me, answers), by = new Map();
  marked.list.forEach((a, k) => { if (isBlankAnswer(a)) return; const { right } = marked.extra[k], o = by.get(a.topic) || { topic: a.topic, correct: 0, total: 0, confidentWrong: 0 }; by.set(a.topic, o); o.total++; o.correct += right ? 1 : 0; o.confidentWrong += !right && a.certainty >= 2 ? 1 : 0; });
  return { answers, topics: [...by.values()], seconds: spent, marked, late: marked.list.filter(a => !isBlankAnswer(a)).map(a => ({ deck: a.deck, i: a.qIndex, chosen: toPage(orders.get(`${a.deck}:${a.qIndex}`), a.chosen), level: a.certainty })) };
}

// 9-10. The Analyst (analyst.js) finds weak topics; the planner (planner.js) reschedules. Both are code.
app.post("/api/test/submit", modelByIp, guard, planLimit, async (q, r) => { const attempt = attemptId(q.body.attempt); if (!attempt) return r.status(400).json(BAD_ATTEMPT); const release = claim("test", q.uid, attempt); // a repeated submit of the same paper is not counted twice
  if (!release) return r.status(409).json(BUSY_ATTEMPT);
  try {
    const me = await User.findById(q.uid); if (!me?.examDate) return r.status(400).json({ error: "Set your exam date first." });
    // A paper whose plan was built is finished: sending it again is refused. One whose plan failed can be sent again, to build the plan.
    if (attempt && await Score.exists({ user: me._id, attempt, planned: true })) return r.status(409).json(SUBMITTED);
    if (!(await roomForAttempt(q.uid, attempt))) return r.status(429).json(FULL_DAY);
    const paper = await Paper.findOne({ user: me._id, attempt }).lean(), { answers, topics, seconds: spent, marked, late } = await answersOf(me, paper, q.body);
    const stored = await storeAttempt(q.uid, attempt, topics, answers, marked.extra); if (stored === "full") return r.status(409).json(FULL_ANSWERS);
    const { questions: _perQuestion, ...total } = marked.score;
    if (stored === "stored") await Score.updateOne({ user: me._id, attempt }, { $setOnInsert: { ...total, exam: me.exam, user: me._id, attempt, seconds: spent, at: new Date() } }, { upsert: true });
    const found = await analysisFor(me, syllabusOf(me)), weak = found.weak.map(t => evidence(t, found.units));
    // The timetable is rebuilt in code (planner.js) and saved here. No model is asked: the result page asks the Analyst and the Planner afterwards (/api/plan/explain).
    const next = await replan(me, planInput(me));
    next.weakTopics = weak; next.madeAfter = attempt; // the agents may change this plan once, for this test
    me.plan = next; await me.save(); if (attempt) await Score.updateOne({ user: me._id, attempt }, { $set: { planned: true } }); if (paper) await Paper.updateOne({ user: me._id, attempt }, { $set: { closed: true, answers: [] } });
    const shownMarks = Object.fromEntries(["marks", "penalty", "net"].map(k => [k, Math.round(total[k] * 1e4) / 1e4])); // thirds are kept exact in storage and shortened only for the screen
    r.json({ ...me.plan, score: stored === "stored" ? { ...total, ...shownMarks, line: marked.rule.line } : null, ...(late && { late }) });
  } catch (e) { r.status(e instanceof UserError ? 502 : 500).json({ error: shown(e, "The test could not be saved or the plan could not be rebuilt. Try again.") }); }
  finally { release(); } });

// Study-room invite codes. The code is the key to a room; a name is only a label. A person creates a room or joins one by code over HTTP (signed in, CSRF header, rate limits),
// and is given a ticket that the socket redeems within a minute. A ticket is a different kind of token from a sign-in: it has an audience, is tied to one user and one room,
// and the sign-in check refuses it, as the ticket check refuses a sign-in. A wrong code, an unknown room and a full room all give the same answer. The code is never logged.
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", CODE_LENGTH = 10, ROOM_AUD = "focusflow-room", ROOM_TTL = 86400e3, NO_ROOM = "That room code was not recognised.";
const known = roomCodes({ max: 2000, ttl: ROOM_TTL, occupied: code => rooms.has(code) }); // an empty room's code is kept for an hour, so it can be joined before anyone connects, or again after all have left
known.start(5 * 60e3);
const ticketFor = (uid, room) => jwt.sign({ uid: String(uid), room }, SECRET, { algorithm: "HS256", audience: ROOM_AUD, expiresIn: 60 });
const redeem = (s, raw) => { try { const p = jwt.verify(String(raw), SECRET, { algorithms: ["HS256"], audience: ROOM_AUD }); return p.uid === s.uid && known.has(p.room) ? p.room : null; } catch { return null; } };
const makeRoom = () => { for (;;) { const code = Array.from({ length: CODE_LENGTH }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join(""); if (!known.has(code)) return code; } };
const roomCreateLimit = limiter(60 * 60e3, 10, "Many rooms were created in the last hour. Try again later.", byUser);
const roomJoinLimit = [limiter(15 * 60e3, 20, WAIT, byUser), limiter(15 * 60e3, 200, WAIT, byIp)];
const roomCreateByIp = limiter(60 * 60e3, 100, "Many rooms were created in the last hour. Try again later.", byIp); // higher than one person's, for a shared connection
app.post("/api/rooms", ...guard, roomCreateLimit, roomCreateByIp, (q, r) => {
  const code = makeRoom(), name = plain(q.body?.name, 40);
  if (!known.add(code, name)) return r.status(503).json({ error: "No more rooms can be made just now. Try again later." });
  r.json({ code, name, ticket: ticketFor(q.uid, code) }); });
app.post("/api/rooms/join", ...guard, ...roomJoinLimit, (q, r) => {
  const code = typeof q.body?.code === "string" ? q.body.code.trim().toUpperCase() : "", k = ROOM_NAME.test(code) ? known.get(code) : null;
  const inside = accountsIn(code); if (!k || (!inside.has(q.uid) && inside.size >= MAX_MEMBERS)) return r.status(404).json({ error: NO_ROOM }); r.json({ name: k.name, ticket: ticketFor(q.uid, code) }); });

// A failing route answers with a message; it must never take the server down.
app.use((e, q, r, n) => {
  if (r.headersSent) return;
  if (e instanceof multer.MulterError) return r.status(e.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: e.code === "LIMIT_FILE_SIZE" ? tooLarge() : "The upload could not be read." });
  if (e?.type === "entity.too.large") return r.status(413).json({ error: "That request is too large." });
  if (e?.type === "entity.parse.failed") return r.status(400).json({ error: "That request could not be read." });
  fault("request failed", e); r.status(500).json({ error: "Something went wrong on the server. Try again." }); });
process.on("unhandledRejection", e => fault("unhandled rejection", e));

// Study rooms (Socket.io). Membership lives on the server, so everyone sees the same people. Progress is shared inside the room only, and members are listed alphabetically, never ranked.
const rooms = new Map(), timers = new Map(); // room -> Map(socket.id -> { name, done, total }); room -> when its shared timer ends
const roster = room => [...(rooms.get(room)?.values() || [])].map(m => ({ ...m })).sort((a, b) => a.name.localeCompare(b.name));
// What a room is told: who is there, and the seconds left on the shared timer (seconds, not a time of day, so that clocks need not agree).
const roomState = room => ({ room, name: known.get(room)?.name || "", members: roster(room), timer: Math.max(0, Math.round(((timers.get(room) || 0) - Date.now()) / 1000)) });
const announce = room => io.to("room:" + room).emit("room:state", roomState(room));
// Limits belong to the account, so that more connections earn no more. The counters are per process: with more than one API process they need shared storage (core/limits.js).
const PER_ACCOUNT = whole(process.env.SOCKETS_PER_ACCOUNT, 1, 1000, 5), PER_ADDRESS = whole(process.env.SOCKETS_PER_ADDRESS, 1, 100000, 20);
const ofAccount = places(PER_ACCOUNT), ofAddress = places(PER_ADDRESS);
// Messages and timer changes: at most eight from one account in ten seconds. Progress reports: thirty a minute; one above that is dropped, and the next brings the count up to date.
const talk = rate(8, 10_000), reports = rate(whole(process.env.ROOM_PROGRESS_PER_MINUTE, 1, 6000, 30), 60_000);
setInterval(() => { talk.prune(); reports.prune(); }, 60_000).unref();
const within = s => { if (talk.allow(s.uid)) return true; s.emit("room:limit"); return false; };
// The caller's address as Express works it out, so that TRUST_PROXY means the same for a socket as for a request.
const addressOf = q => byIp({ ip: Object.create(app.request, { headers: { value: q.headers }, socket: { value: q.socket } }).ip });
// Takes the connection's two places, or says which limit was reached. They are given back when the socket or the connection under it ends, whichever is first.
function admit(s) {
  const account = ofAccount.take(s.uid); if (!account) return "Too many connections are open for this account. Close another tab, then reload this page.";
  const address = ofAddress.take(addressOf(s.request)); if (!address) { account(); return "Too many connections are open from this network. Try again in a few minutes."; }
  const give = () => { account(); address(); }; s.once("disconnect", give); s.conn.once("close", give); if (s.conn.readyState !== "open") give();
  return null;
}
const leave = (s, room) => { const m = rooms.get(room); if (!m) return; m.delete(s.id); if (!m.size) { rooms.delete(room); timers.delete(room); known.emptied(room); } s.leave("room:" + room); announce(room); };
const ROOM_NAME = new RegExp(`^[${CODE_CHARS}]{${CODE_LENGTH}}$`), MAX_MEMBERS = 40, MAX_ROOMS_EACH = 2, MAX_ROOMS = 2000;
// A connection is allowed in with the sign-in cookie (a browser) or a token (a script). It lasts no longer than the sign-in does, and a room action after that is refused.
io.use(async (s, n) => { try { const given = s.handshake.auth?.token, w = await who(typeof given === "string" && given ? given : cookie(s.handshake.headers.cookie, COOKIE)); s.uid = w.uid; s.exp = w.exp;
  const u = await User.findById(s.uid).select("name").lean(); s.display = plain(u?.name, 40) || "Student"; } catch { return n(new Error("auth")); }
  const refused = admit(s); if (!refused) return n();
  n(new Error(refused)); setTimeout(() => s.conn.close(), 1000).unref(); }); // never an email address: a member without a name is shown as "Student"
// An account counts once in a room, however many connections it has there, and its connections share one limit on rooms.
const accountsIn = room => new Set([...(rooms.get(room)?.keys() || [])].map(id => io.sockets.sockets.get(id)?.uid));
const roomsOf = uid => new Set([...(io.sockets.adapter.rooms.get(uid) || [])].flatMap(id => [...(io.sockets.sockets.get(id)?.rooms || [])]).filter(x => x.startsWith("room:")));
const alive = s => { if (now_s() < s.exp) return true; s.disconnect(true); return false; };
// What a browser sends over a socket is untrusted: each value has its type and length checked before use, and anything else is dropped without an answer.
const text = (v, max) => typeof v === "string" && v.length <= max, isRoom = v => text(v, CODE_LENGTH) && ROOM_NAME.test(v), count = v => v === undefined || Number.isFinite(v);
io.on("connection", s => {
  // Every handler is registered here. Express does not see an error thrown in one, and Node would end the process: it is logged with the socket's id, and only that event is lost.
  const on = (event, f) => s.on(event, (...args) => { try { f(...args); } catch (e) { fault(`socket ${s.id} ${event}`, e); } });
  s.join(s.uid); const timer = setTimeout(() => s.disconnect(true), Math.min(Math.max(0, s.exp * 1000 - Date.now()), 2 ** 31 - 1)); on("disconnect", () => clearTimeout(timer));
  on("room:join", ticket => { if (!text(ticket, 2000) || !alive(s)) return; const room = redeem(s, ticket); if (!room) return void s.emit("room:refused");
    const members = rooms.get(room), inside = accountsIn(room), mine = roomsOf(s.uid);
    if (!members && rooms.size >= MAX_ROOMS) return;           // a limit on rooms
    if (!inside.has(s.uid) && inside.size >= MAX_MEMBERS) return; // a limit on people in one room
    if (!mine.has("room:" + room) && mine.size >= MAX_ROOMS_EACH) return;     // a limit on rooms one account can hold
    if (!members) rooms.set(room, new Map());
    rooms.get(room).set(s.id, { k: s.id.slice(0, 8), name: s.display, done: 0, total: 0 }); s.join("room:" + room); known.joined(room); announce(room); });
  on("room:leave", room => { if (isRoom(room)) leave(s, room); });
  on("room:progress", (room, p) => { if (!isRoom(room) || !p || typeof p !== "object" || !count(p.done) || !count(p.total) || !alive(s)) return; const me = rooms.get(room)?.get(s.id); if (!me || !reports.allow(s.uid)) return;
    me.done = Math.min(1000, Math.max(0, Math.floor(p.done || 0))); me.total = Math.min(1000, Math.max(me.done, Math.floor(p.total || 0))); announce(room); });
  // A short message to the room. It is passed on and not stored.
  on("room:message", (room, words) => { if (!isRoom(room) || !text(words, 2000) || !alive(s)) return; const me = rooms.get(room)?.get(s.id); if (!me) return;
    const said = plain(words, 200); if (!said || !within(s)) return; io.to("room:" + room).emit("room:message", { room, k: me.k, name: me.name, text: said }); });
  // One timer for the room: 1 to 90 minutes, or 0 to stop it. Anyone in the room may set it.
  on("room:timer", (room, m) => { if (!isRoom(room) || !Number.isInteger(m) || m < 0 || m > 90 || !alive(s)) return; if (!rooms.get(room)?.has(s.id) || !within(s)) return; if (m) timers.set(room, Date.now() + m * 60_000); else timers.delete(room); announce(room); });
  on("disconnecting", () => { for (const r of s.rooms) if (r.startsWith("room:")) leave(s, r.slice(5)); }); });

// Housekeeping once the database is connected. No step stops the server from starting.
async function housekeeping() {
  try { // Addresses saved before they were lowercased: bring them in line, and report (by id, not address) any two that now clash.
    for await (const u of User.find({}).select("email").lean().cursor()) { const low = normEmail(u.email); if (low && low !== u.email)
      await User.updateOne({ _id: u._id }, { $set: { email: low } }).catch(e => fault(`Account ${u._id} has an address that matches another once lowercased; sign-in for it may fail until one is changed`, e, "warn")); }
  } catch (e) { fault("Address clean-up skipped:", e, "warn"); }
  try { await Result.createIndexes(); } catch (e) {
    if (prod) { console.error(`Production start-up refused: the unique index on results could not be built (${e.code || e.name}). Two results for one attempt exist. Remove the duplicates, then start again.`); process.exit(1); }
    console.warn(`The unique index on results could not be built, so a duplicate submission is only caught inside one process. Probably some attempts were stored twice before it existed. (${e.code || e.name})`); }
  for (const e of (await checkpoints().setup?.()) || []) fault("An index on the upload steps could not be built:", e, "warn");
  try { // An upload that was running when the server stopped stays "stored" for ever. Mark those as failed so the person can retry.
    await requeueRunning();
    await sweepStuck();
    setInterval(() => { sweepStuck().catch(e => fault("sweep:", e)); resumePaused().catch(e => fault("resume:", e)); if (INDEXING) notes.sweep().catch(e => fault("notes sweep:", e)); }, 5 * 60e3).unref();
    if (INDEXING) await notes.sweep(); // uploads whose indexing a restart cut short, and those from before there was an index
  } catch (e) { fault("Upload clean-up skipped:", e, "warn"); }
}

export { OPEN_EXAMS, SESSION_MAX, app, server, io, known, User, Deck, Material, ChunkNote, Report, Result, Attempt, Score, Paper, CardCheck, Mistake, Study, AgentCall, Allowance, Passage, Removal, notes, accountKey, keyOfPerson, agents, who, issue, housekeeping, requeueRunning, removeDeck, removeAnswers, removeUnderPrefix, storage, sweepStuck, headingTree, allowance, resumePaused, LimitError, PAUSED, running };
if (!TEST) {
  if (prod) { const bad = productionProblems(process.env); if (bad.length) { console.error("Production start-up refused:\n - " + bad.join("\n - ")); process.exit(1); } }
  server.listen(PORT, HOST, () => console.log(`API on ${HOST}:${PORT}`));
  for (;;) {
    try { await mongoose.connect(MONGO_URL, { serverSelectionTimeoutMS: 5000 }); console.log("MongoDB connected"); break; }
    catch (e) { console.error(`MongoDB connection failed: ${e.name} ${e.code ?? ""}\nCheck MONGO_URL (for Atlas, also the network access list and the password encoding). Retrying in 5 seconds.`);
      await new Promise(r => setTimeout(r, 5000)); }
  }
  await housekeeping();
}
