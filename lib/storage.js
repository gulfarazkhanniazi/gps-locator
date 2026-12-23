import {
  BlobAccessError,
  get as blobGet,
  list as blobList,
  put as blobPut,
} from "@vercel/blob";
import crypto from "crypto";
import fs from "fs/promises";
import { MongoClient } from "mongodb";
import os from "os";
import path from "path";

const PREFERRED_DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(process.cwd(), "data");
const FALLBACK_DATA_DIR = path.join(os.tmpdir(), "pinshare-data");
const BLOB_PATHNAME = "pinshare/records.json";
const DEFAULT_MONGO_DB = process.env.MONGODB_DB || "pinshare";

const EMPTY_STORE = {
  links: [],
  submissions: [],
};

// In-process queue to prevent concurrent file/blob writes from clobbering records.
let writeQueue = Promise.resolve();
let resolvedStorage = null;
let preferredBlobAccess =
  process.env.BLOB_ACCESS === "public" ? "public" : "private";

function getMongoUri() {
  const raw =
    process.env.db_url ||
    process.env.MONGODB_URI ||
    process.env.MONGO_URL ||
    process.env.DATABASE_URL ||
    "";
  const trimmed = raw.trim();
  return trimmed.startsWith("mongodb") ? trimmed : "";
}

function hasBlobToken() {
  return Boolean(
    process.env.BLOB_READ_WRITE_TOKEN &&
      process.env.BLOB_READ_WRITE_TOKEN.trim()
  );
}

async function getMongoDb() {
  const uri = getMongoUri();
  if (!uri) {
    throw new Error("MongoDB connection string is not configured.");
  }

  if (!globalThis._pinshareMongoPromise || globalThis._pinshareMongoUri !== uri) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    globalThis._pinshareMongoUri = uri;
    globalThis._pinshareMongoPromise = client
      .connect()
      .then(async (connected) => {
        // Use DB from URI path if specified (e.g. mongodb+srv://.../mydb), otherwise DEFAULT_MONGO_DB.
        const dbFromUri = connected.options?.dbName;
        const dbName =
          dbFromUri && dbFromUri !== "test" ? dbFromUri : DEFAULT_MONGO_DB;
        const db = connected.db(dbName);

        // Ensure indexes once per process.
        await Promise.all([
          db.collection("links").createIndex({ token: 1 }, { unique: true }),
          db.collection("links").createIndex({ id: 1 }, { unique: true }),
          db.collection("submissions").createIndex({ id: 1 }, { unique: true }),
          db.collection("submissions").createIndex({ token: 1 }),
          db.collection("submissions").createIndex({ submittedAt: -1 }),
        ]);

        return db;
      })
      .catch((err) => {
        globalThis._pinshareMongoPromise = null;
        throw err;
      });
  }

  return globalThis._pinshareMongoPromise;
}

function isReadOnlyFsError(err) {
  return (
    err &&
    (err.code === "EROFS" || err.code === "EACCES" || err.code === "EPERM")
  );
}

async function isDirWritable(dir) {
  try {
    await fs.mkdir(dir, { recursive: true });
    const probe = path.join(dir, `.write-test-${process.pid}-${Date.now()}`);
    await fs.writeFile(probe, "", "utf8");
    await fs.unlink(probe).catch(() => {});
    return true;
  } catch (err) {
    if (isReadOnlyFsError(err)) {
      return false;
    }
    throw err;
  }
}

async function resolveStorage() {
  if (getMongoUri()) {
    return {
      mode: "mongodb",
      dir: null,
      file: `MongoDB (${DEFAULT_MONGO_DB})`,
      isTemporary: false,
      reason: null,
    };
  }

  if (hasBlobToken()) {
    return {
      mode: "vercel-blob",
      dir: null,
      file: `vercel-blob://${BLOB_PATHNAME}`,
      isTemporary: false,
      reason: null,
    };
  }

  if (resolvedStorage) {
    return resolvedStorage;
  }

  const preferredWritable = await isDirWritable(PREFERRED_DATA_DIR);
  if (preferredWritable) {
    resolvedStorage = {
      mode: "local-fs",
      dir: PREFERRED_DATA_DIR,
      file: path.join(PREFERRED_DATA_DIR, "records.json"),
      isTemporary: false,
      reason: null,
    };
    return resolvedStorage;
  }

  await fs.mkdir(FALLBACK_DATA_DIR, { recursive: true });
  resolvedStorage = {
    mode: "tmp-fs",
    dir: FALLBACK_DATA_DIR,
    file: path.join(FALLBACK_DATA_DIR, "records.json"),
    isTemporary: true,
    reason: `Read-only filesystem at ${PREFERRED_DATA_DIR}; using temporary storage at ${FALLBACK_DATA_DIR}.`,
  };
  return resolvedStorage;
}

async function ensureLocalStoreFile(storage) {
  await fs.mkdir(storage.dir, { recursive: true });

  try {
    await fs.access(storage.file);
  } catch {
    const tmpFile = path.join(
      storage.dir,
      `records.${process.pid}.${crypto.randomUUID()}.tmp`
    );
    await fs.writeFile(tmpFile, JSON.stringify(EMPTY_STORE, null, 2), "utf8");
    try {
      await fs.link(tmpFile, storage.file);
    } catch (err) {
      if (err && err.code !== "EEXIST") {
        await fs.rename(tmpFile, storage.file);
        return;
      }
    }
    await fs.unlink(tmpFile).catch(() => {});
  }
}

function normalizeStore(parsed) {
  return {
    links: Array.isArray(parsed?.links) ? parsed.links : [],
    submissions: Array.isArray(parsed?.submissions) ? parsed.submissions : [],
  };
}

function isAccessMismatchError(err) {
  if (!err) return false;
  if (err instanceof BlobAccessError || err.name === "BlobAccessError") {
    return true;
  }
  const msg = String(err.message || "");
  return /private|public|access|403/i.test(msg);
}

async function withBlobAccessRetry(fn) {
  try {
    return await fn(preferredBlobAccess);
  } catch (err) {
    if (isAccessMismatchError(err)) {
      const alt = preferredBlobAccess === "private" ? "public" : "private";
      preferredBlobAccess = alt;
      return await fn(alt);
    }
    throw err;
  }
}

async function readBlobStore() {
  const { blobs } = await blobList({ prefix: BLOB_PATHNAME, limit: 10 });
  const existing = blobs.find((item) => item.pathname === BLOB_PATHNAME);

  if (!existing) {
    return { links: [], submissions: [] };
  }

  const detectedAccess = existing.url.includes(".private.")
    ? "private"
    : "public";
  preferredBlobAccess = detectedAccess;

  let raw = "";
  if (detectedAccess === "public") {
    const cacheBustedUrl = new URL(existing.url);
    cacheBustedUrl.searchParams.set("t", String(Date.now()));
    const res = await fetch(cacheBustedUrl.toString(), {
      method: "GET",
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
    });
    if (res.status === 404) {
      return { links: [], submissions: [] };
    }
    if (!res.ok) {
      throw new Error(
        `Failed to read Vercel Blob: ${res.status} ${res.statusText}`
      );
    }
    raw = await res.text();
  } else {
    const result = await blobGet(existing.url, {
      access: "private",
      useCache: false,
      headers: { "Cache-Control": "no-cache" },
    });

    if (!result || result.statusCode === 304 || !result.stream) {
      return { links: [], submissions: [] };
    }
    raw = await new Response(result.stream).text();
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { links: [], submissions: [] };
  }

  try {
    return normalizeStore(JSON.parse(trimmed));
  } catch {
    throw new Error(
      `Vercel Blob ${BLOB_PATHNAME} contains invalid JSON. Refusing to overwrite existing data.`
    );
  }
}

async function writeBlobStore(store) {
  const content = JSON.stringify(store, null, 2) + "\n";
  await withBlobAccessRetry((access) =>
    blobPut(BLOB_PATHNAME, content, {
      access,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      cacheControlMaxAge: 0,
    })
  );
}

function parseSelfContainedToken(token) {
  if (!token || typeof token !== "string" || !token.startsWith("ps_")) {
    return null;
  }
  const body = token.slice(3);
  const dotIdx = body.indexOf(".");
  const idPart = dotIdx >= 0 ? body.slice(0, dotIdx) : body;
  if (!idPart || idPart.length < 6 || !/^[A-Za-z0-9_-]+$/.test(idPart)) {
    return null;
  }

  let label = "";
  if (dotIdx >= 0) {
    const encodedLabel = body.slice(dotIdx + 1);
    if (encodedLabel && /^[A-Za-z0-9_-]+$/.test(encodedLabel)) {
      try {
        const decoded = Buffer.from(encodedLabel, "base64url").toString("utf8");
        if (decoded && decoded.length <= 120) {
          label = decoded;
        }
      } catch {
        return null;
      }
    }
  }

  return {
    id: `serverless-${idPart}`,
    token,
    label,
    createdAt: new Date().toISOString(),
  };
}

function buildToken(label, isTemporary) {
  const randomId = crypto.randomBytes(9).toString("base64url");
  if (!isTemporary) {
    return randomId;
  }
  const cleanLabel = String(label || "").trim().slice(0, 120);
  if (!cleanLabel) {
    return `ps_${randomId}`;
  }
  const encoded = Buffer.from(cleanLabel, "utf8").toString("base64url");
  return `ps_${randomId}.${encoded}`;
}

function buildVisitRecord(link, data) {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    token: link.token,
    linkId: link.id,
    linkLabel: link.label || "",
    gpsGranted: false,
    latitude: null,
    longitude: null,
    accuracy: null,
    altitude: null,
    altitudeAccuracy: null,
    heading: null,
    speed: null,
    visitedAt: now,
    submittedAt: now,
    clientTimestamp: null,
    ipAddress: data.ipAddress || null,
    device: data.device,
    browser: data.browser,
    os: data.os,
    userAgent: data.userAgent || "",
    platform: data.platform || null,
    screen: data.screen || null,
    viewport: data.viewport || null,
    timezone: data.timezone || null,
    language: data.language || null,
    acceptLanguage: data.acceptLanguage || null,
    referer: data.referer || null,
    hardwareConcurrency: data.hardwareConcurrency ?? null,
    deviceMemory: data.deviceMemory ?? null,
    maxTouchPoints: data.maxTouchPoints ?? null,
    pixelRatio: data.pixelRatio ?? null,
    connection: data.connection || null,
  };
}

function buildSubmissionRecord(link, data, existingVisit = null) {
  const now = new Date().toISOString();
  return {
    id: existingVisit?.id || crypto.randomUUID(),
    token: link.token,
    linkId: link.id,
    linkLabel: link.label || "",
    gpsGranted: true,
    latitude: data.latitude,
    longitude: data.longitude,
    accuracy: data.accuracy,
    altitude: data.altitude ?? null,
    altitudeAccuracy: data.altitudeAccuracy ?? null,
    heading: data.heading ?? null,
    speed: data.speed ?? null,
    visitedAt: existingVisit?.visitedAt || now,
    submittedAt: now,
    clientTimestamp: data.clientTimestamp || null,
    ipAddress: data.ipAddress || existingVisit?.ipAddress || null,
    device: data.device || existingVisit?.device,
    browser: data.browser || existingVisit?.browser,
    os: data.os || existingVisit?.os,
    userAgent: data.userAgent || existingVisit?.userAgent || "",
    platform: data.platform || existingVisit?.platform || null,
    screen: data.screen || existingVisit?.screen || null,
    viewport: data.viewport || existingVisit?.viewport || null,
    timezone: data.timezone || existingVisit?.timezone || null,
    language: data.language || existingVisit?.language || null,
    acceptLanguage: data.acceptLanguage || existingVisit?.acceptLanguage || null,
    referer: data.referer || existingVisit?.referer || null,
    hardwareConcurrency:
      data.hardwareConcurrency ?? existingVisit?.hardwareConcurrency ?? null,
    deviceMemory: data.deviceMemory ?? existingVisit?.deviceMemory ?? null,
    maxTouchPoints:
      data.maxTouchPoints ?? existingVisit?.maxTouchPoints ?? null,
    pixelRatio: data.pixelRatio ?? existingVisit?.pixelRatio ?? null,
    connection: data.connection || existingVisit?.connection || null,
  };
}

export async function readStore() {
  const storage = await resolveStorage();

  if (storage.mode === "mongodb") {
    const db = await getMongoDb();
    const [links, submissions] = await Promise.all([
      db.collection("links").find({}, { projection: { _id: 0 } }).toArray(),
      db
        .collection("submissions")
        .find({}, { projection: { _id: 0 } })
        .toArray(),
    ]);
    return { links, submissions };
  }

  if (storage.mode === "vercel-blob") {
    return readBlobStore();
  }

  await ensureLocalStoreFile(storage);
  const raw = await fs.readFile(/*turbopackIgnore: true*/ storage.file, "utf8");
  const trimmed = raw.trim();
  if (!trimmed) {
    return { links: [], submissions: [] };
  }

  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error(
      `${storage.file} contains invalid JSON. Refusing to overwrite existing data.`
    );
  }

  return normalizeStore(parsed);
}

async function writeStoreAtomic(storage, store) {
  if (storage.mode === "vercel-blob") {
    await writeBlobStore(store);
    return;
  }

  await fs.mkdir(storage.dir, { recursive: true });
  const tmpFile = path.join(
    storage.dir,
    `records.${process.pid}.${crypto.randomUUID()}.tmp`
  );
  const content = JSON.stringify(store, null, 2) + "\n";
  await fs.writeFile(tmpFile, content, "utf8");
  await fs.rename(tmpFile, storage.file);
}

function enqueueMutation(mutator) {
  const task = writeQueue.then(async () => {
    const storage = await resolveStorage();
    const current = await readStore();
    const result = await mutator(current, storage);
    await writeStoreAtomic(storage, current);
    return result;
  });
  // Keep the queue alive even if a single mutation rejects.
  writeQueue = task.catch(() => {});
  return task;
}

export async function getStorageInfo() {
  const storage = await resolveStorage();
  return {
    mode: storage.mode,
    file: storage.file,
    isTemporary: storage.isTemporary,
    reason: storage.reason,
  };
}

export async function createLink({ label = "" } = {}) {
  const cleanLabel = String(label || "").trim().slice(0, 120);
  const storage = await resolveStorage();

  if (storage.mode === "mongodb") {
    const db = await getMongoDb();
    const linksCol = db.collection("links");
    let token = buildToken(cleanLabel, false);
    while (await linksCol.findOne({ token }, { projection: { _id: 1 } })) {
      token = buildToken(cleanLabel, false);
    }

    const link = {
      id: crypto.randomUUID(),
      token,
      label: cleanLabel,
      createdAt: new Date().toISOString(),
    };
    await linksCol.insertOne({ ...link });
    return link;
  }

  return enqueueMutation(async (store, st) => {
    let token = buildToken(cleanLabel, st.isTemporary);
    while (store.links.some((item) => item.token === token)) {
      token = buildToken(cleanLabel, st.isTemporary);
    }

    const link = {
      id: crypto.randomUUID(),
      token,
      label: cleanLabel,
      createdAt: new Date().toISOString(),
    };

    store.links.push(link);
    return link;
  });
}

export async function getLinkByToken(token) {
  if (!token || typeof token !== "string") return null;
  const storage = await resolveStorage();

  if (storage.mode === "mongodb") {
    const db = await getMongoDb();
    const link = await db
      .collection("links")
      .findOne({ token }, { projection: { _id: 0 } });
    if (!link) return null;
    const submissionCount = await db
      .collection("submissions")
      .countDocuments({ token });
    return { ...link, submissionCount };
  }

  const store = await readStore();
  let link = store.links.find((item) => item.token === token);

  // On serverless /tmp storage, recognize self-contained links across cold instances.
  if (!link && storage.isTemporary) {
    link = parseSelfContainedToken(token);
  }

  if (!link) return null;
  const submissionCount = store.submissions.filter(
    (sub) => sub.token === token
  ).length;
  return { ...link, submissionCount };
}

export async function recordVisit(token, data) {
  const storage = await resolveStorage();

  if (storage.mode === "mongodb") {
    const db = await getMongoDb();
    const link = await db
      .collection("links")
      .findOne({ token }, { projection: { _id: 0 } });
    if (!link) return null;

    const visit = buildVisitRecord(link, data);
    await db.collection("submissions").insertOne({ ...visit });
    return visit;
  }

  return enqueueMutation(async (store, st) => {
    let link = store.links.find((item) => item.token === token);

    if (!link && st.isTemporary) {
      const recovered = parseSelfContainedToken(token);
      if (recovered) {
        link = recovered;
        store.links.push(link);
      }
    }

    if (!link) {
      return null;
    }

    const visit = buildVisitRecord(link, data);
    store.submissions.push(visit);
    return visit;
  });
}

export async function addSubmission(token, data) {
  const storage = await resolveStorage();
  const visitId =
    typeof data.visitId === "string" && data.visitId.trim()
      ? data.visitId.trim()
      : null;

  if (storage.mode === "mongodb") {
    const db = await getMongoDb();
    const link = await db
      .collection("links")
      .findOne({ token }, { projection: { _id: 0 } });
    if (!link) return null;

    const subsCol = db.collection("submissions");
    let existingVisit = null;
    if (visitId) {
      existingVisit = await subsCol.findOne(
        { id: visitId, token: link.token },
        { projection: { _id: 0 } }
      );
    }

    const submission = buildSubmissionRecord(link, data, existingVisit);
    if (existingVisit) {
      await subsCol.replaceOne({ id: existingVisit.id }, { ...submission });
    } else {
      await subsCol.insertOne({ ...submission });
    }
    return submission;
  }

  return enqueueMutation(async (store, st) => {
    let link = store.links.find((item) => item.token === token);

    if (!link && st.isTemporary) {
      const recovered = parseSelfContainedToken(token);
      if (recovered) {
        link = recovered;
        store.links.push(link);
      }
    }

    if (!link) {
      return null;
    }

    const existingIdx = visitId
      ? store.submissions.findIndex(
          (item) => item.id === visitId && item.token === link.token
        )
      : -1;
    const existingVisit =
      existingIdx >= 0 ? store.submissions[existingIdx] : null;

    const submission = buildSubmissionRecord(link, data, existingVisit);
    if (existingIdx >= 0) {
      store.submissions[existingIdx] = submission;
    } else {
      store.submissions.push(submission);
    }
    return submission;
  });
}

export async function deleteLinkById(id, { deleteSubmissions = false } = {}) {
  if (!id || typeof id !== "string") {
    return { deleted: false, removedSubmissions: 0 };
  }

  const storage = await resolveStorage();
  if (storage.mode === "mongodb") {
    const db = await getMongoDb();
    const removed = await db
      .collection("links")
      .findOneAndDelete({ id }, { projection: { _id: 0 } });
    if (!removed) {
      return { deleted: false, removedSubmissions: 0 };
    }
    let removedSubmissions = 0;
    if (deleteSubmissions && removed.token) {
      const res = await db
        .collection("submissions")
        .deleteMany({ token: removed.token });
      removedSubmissions = res.deletedCount || 0;
    }
    return { deleted: true, removed, removedSubmissions };
  }

  return enqueueMutation(async (store) => {
    const idx = store.links.findIndex((item) => item.id === id);
    if (idx === -1) {
      return { deleted: false, removedSubmissions: 0 };
    }

    const [removed] = store.links.splice(idx, 1);
    let removedSubmissions = 0;

    if (deleteSubmissions && removed?.token) {
      const before = store.submissions.length;
      store.submissions = store.submissions.filter(
        (sub) => sub.token !== removed.token
      );
      removedSubmissions = before - store.submissions.length;
    }

    return { deleted: true, removed, removedSubmissions };
  });
}

export async function deleteSubmissionById(id) {
  if (!id || typeof id !== "string") return { deleted: false };

  const storage = await resolveStorage();
  if (storage.mode === "mongodb") {
    const db = await getMongoDb();
    const removed = await db
      .collection("submissions")
      .findOneAndDelete({ id }, { projection: { _id: 0 } });
    if (!removed) return { deleted: false };
    return { deleted: true, removed };
  }

  return enqueueMutation(async (store) => {
    const idx = store.submissions.findIndex((item) => item.id === id);
    if (idx === -1) {
      return { deleted: false };
    }
    const [removed] = store.submissions.splice(idx, 1);
    return { deleted: true, removed };
  });
}

export async function resetAllData() {
  const storage = await resolveStorage();
  if (storage.mode === "mongodb") {
    const db = await getMongoDb();
    const [linksRes, subsRes] = await Promise.all([
      db.collection("links").deleteMany({}),
      db.collection("submissions").deleteMany({}),
    ]);
    return {
      clearedLinks: linksRes.deletedCount || 0,
      clearedSubmissions: subsRes.deletedCount || 0,
    };
  }

  return enqueueMutation(async (store) => {
    const clearedLinks = store.links.length;
    const clearedSubmissions = store.submissions.length;
    store.links = [];
    store.submissions = [];
    return { clearedLinks, clearedSubmissions };
  });
}

export async function importRecords(payload) {
  const incomingLinks = Array.isArray(payload?.links) ? payload.links : [];
  const incomingSubs = Array.isArray(payload?.submissions)
    ? payload.submissions
    : [];

  const storage = await resolveStorage();
  if (storage.mode === "mongodb") {
    const db = await getMongoDb();
    const linksCol = db.collection("links");
    const subsCol = db.collection("submissions");

    const [existingLinks, existingSubs] = await Promise.all([
      linksCol.find({}, { projection: { _id: 0, id: 1, token: 1 } }).toArray(),
      subsCol.find({}, { projection: { _id: 0, id: 1 } }).toArray(),
    ]);

    const existingLinkTokens = new Set(existingLinks.map((l) => l.token));
    const existingLinkIds = new Set(existingLinks.map((l) => l.id));
    const existingSubIds = new Set(existingSubs.map((s) => s.id));

    const linksToInsert = [];
    for (const item of incomingLinks) {
      if (
        !item ||
        typeof item !== "object" ||
        typeof item.token !== "string" ||
        !item.token.trim()
      ) {
        continue;
      }
      if (existingLinkTokens.has(item.token) || existingLinkIds.has(item.id)) {
        continue;
      }
      const normalized = {
        id:
          typeof item.id === "string" && item.id.trim()
            ? item.id
            : crypto.randomUUID(),
        token: item.token.trim(),
        label: typeof item.label === "string" ? item.label.slice(0, 120) : "",
        createdAt:
          typeof item.createdAt === "string"
            ? item.createdAt
            : new Date().toISOString(),
      };
      linksToInsert.push(normalized);
      existingLinkTokens.add(normalized.token);
      existingLinkIds.add(normalized.id);
    }

    const subsToInsert = [];
    for (const sub of incomingSubs) {
      if (
        !sub ||
        typeof sub !== "object" ||
        typeof sub.latitude !== "number" ||
        !Number.isFinite(sub.latitude) ||
        sub.latitude < -90 ||
        sub.latitude > 90 ||
        typeof sub.longitude !== "number" ||
        !Number.isFinite(sub.longitude) ||
        sub.longitude < -180 ||
        sub.longitude > 180 ||
        typeof sub.accuracy !== "number" ||
        !Number.isFinite(sub.accuracy) ||
        sub.accuracy < 0
      ) {
        continue;
      }
      const subId =
        typeof sub.id === "string" && sub.id.trim()
          ? sub.id
          : crypto.randomUUID();
      if (existingSubIds.has(subId)) {
        continue;
      }
      subsToInsert.push({
        ...sub,
        id: subId,
        token: typeof sub.token === "string" ? sub.token : "imported",
        submittedAt:
          typeof sub.submittedAt === "string"
            ? sub.submittedAt
            : new Date().toISOString(),
      });
      existingSubIds.add(subId);
    }

    if (linksToInsert.length > 0) {
      await linksCol.insertMany(linksToInsert);
    }
    if (subsToInsert.length > 0) {
      await subsCol.insertMany(subsToInsert);
    }

    return {
      addedLinks: linksToInsert.length,
      addedSubmissions: subsToInsert.length,
    };
  }

  return enqueueMutation(async (store) => {
    const existingLinkTokens = new Set(store.links.map((l) => l.token));
    const existingLinkIds = new Set(store.links.map((l) => l.id));
    const existingSubIds = new Set(store.submissions.map((s) => s.id));

    let addedLinks = 0;
    for (const item of incomingLinks) {
      if (
        !item ||
        typeof item !== "object" ||
        typeof item.token !== "string" ||
        !item.token.trim()
      ) {
        continue;
      }
      if (existingLinkTokens.has(item.token) || existingLinkIds.has(item.id)) {
        continue;
      }
      const normalized = {
        id:
          typeof item.id === "string" && item.id.trim()
            ? item.id
            : crypto.randomUUID(),
        token: item.token.trim(),
        label: typeof item.label === "string" ? item.label.slice(0, 120) : "",
        createdAt:
          typeof item.createdAt === "string"
            ? item.createdAt
            : new Date().toISOString(),
      };
      store.links.push(normalized);
      existingLinkTokens.add(normalized.token);
      existingLinkIds.add(normalized.id);
      addedLinks += 1;
    }

    let addedSubmissions = 0;
    for (const sub of incomingSubs) {
      if (
        !sub ||
        typeof sub !== "object" ||
        typeof sub.latitude !== "number" ||
        !Number.isFinite(sub.latitude) ||
        sub.latitude < -90 ||
        sub.latitude > 90 ||
        typeof sub.longitude !== "number" ||
        !Number.isFinite(sub.longitude) ||
        sub.longitude < -180 ||
        sub.longitude > 180 ||
        typeof sub.accuracy !== "number" ||
        !Number.isFinite(sub.accuracy) ||
        sub.accuracy < 0
      ) {
        continue;
      }
      const subId =
        typeof sub.id === "string" && sub.id.trim()
          ? sub.id
          : crypto.randomUUID();
      if (existingSubIds.has(subId)) {
        continue;
      }
      store.submissions.push({
        ...sub,
        id: subId,
        token: typeof sub.token === "string" ? sub.token : "imported",
        submittedAt:
          typeof sub.submittedAt === "string"
            ? sub.submittedAt
            : new Date().toISOString(),
      });
      existingSubIds.add(subId);
      addedSubmissions += 1;
    }

    return { addedLinks, addedSubmissions };
  });
}

export async function getDashboardData() {
  const storage = await resolveStorage();
  const store = await readStore();

  const countByToken = new Map();
  const latestByToken = new Map();

  for (const sub of store.submissions) {
    countByToken.set(sub.token, (countByToken.get(sub.token) || 0) + 1);
    const prev = latestByToken.get(sub.token);
    if (!prev || sub.submittedAt > prev) {
      latestByToken.set(sub.token, sub.submittedAt);
    }
  }

  const links = [...store.links]
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))
    .map((link) => ({
      ...link,
      submissionCount: countByToken.get(link.token) || 0,
      lastSubmissionAt: latestByToken.get(link.token) || null,
    }));

  const submissions = [...store.submissions].sort((a, b) =>
    (b.submittedAt || "").localeCompare(a.submittedAt || "")
  );

  return {
    links,
    submissions,
    rawStore: {
      links: store.links,
      submissions: store.submissions,
    },
    storage: {
      mode: storage.mode,
      isTemporary: storage.isTemporary,
      file: storage.file,
      reason: storage.reason,
    },
  };
}
