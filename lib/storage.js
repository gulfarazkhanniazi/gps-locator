import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "records.json");

const EMPTY_STORE = {
  links: [],
  submissions: [],
};

// In-process queue to prevent concurrent writes from clobbering records.
let writeQueue = Promise.resolve();

async function ensureStoreFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch {
    const tmpFile = path.join(
      DATA_DIR,
      `records.${process.pid}.${crypto.randomUUID()}.tmp`
    );
    await fs.writeFile(tmpFile, JSON.stringify(EMPTY_STORE, null, 2), "utf8");
    try {
      await fs.link(tmpFile, DATA_FILE);
    } catch (err) {
      if (err && err.code !== "EEXIST") {
        await fs.rename(tmpFile, DATA_FILE);
        return;
      }
    }
    await fs.unlink(tmpFile).catch(() => {});
  }
}

export async function readStore() {
  await ensureStoreFile();
  const raw = await fs.readFile(DATA_FILE, "utf8");
  const trimmed = raw.trim();
  if (!trimmed) {
    return { links: [], submissions: [] };
  }

  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error(
      "data/records.json contains invalid JSON. Refusing to overwrite existing data."
    );
  }

  return {
    links: Array.isArray(parsed.links) ? parsed.links : [],
    submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
  };
}

async function writeStoreAtomic(store) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = path.join(
    DATA_DIR,
    `records.${process.pid}.${crypto.randomUUID()}.tmp`
  );
  const content = JSON.stringify(store, null, 2) + "\n";
  await fs.writeFile(tmpFile, content, "utf8");
  await fs.rename(tmpFile, DATA_FILE);
}

function enqueueMutation(mutator) {
  const task = writeQueue.then(async () => {
    const current = await readStore();
    const result = await mutator(current);
    await writeStoreAtomic(current);
    return result;
  });
  // Keep the queue alive even if a single mutation rejects.
  writeQueue = task.catch(() => {});
  return task;
}

export async function createLink({ label = "" } = {}) {
  const cleanLabel = String(label || "").trim().slice(0, 120);

  return enqueueMutation(async (store) => {
    let token = crypto.randomBytes(9).toString("base64url");
    while (store.links.some((item) => item.token === token)) {
      token = crypto.randomBytes(9).toString("base64url");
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
  const store = await readStore();
  const link = store.links.find((item) => item.token === token);
  if (!link) return null;
  const submissionCount = store.submissions.filter(
    (sub) => sub.token === token
  ).length;
  return { ...link, submissionCount };
}

export async function addSubmission(token, data) {
  return enqueueMutation(async (store) => {
    const link = store.links.find((item) => item.token === token);
    if (!link) {
      return null;
    }

    const submission = {
      id: crypto.randomUUID(),
      token: link.token,
      linkId: link.id,
      linkLabel: link.label || "",
      latitude: data.latitude,
      longitude: data.longitude,
      accuracy: data.accuracy,
      altitude: data.altitude ?? null,
      altitudeAccuracy: data.altitudeAccuracy ?? null,
      heading: data.heading ?? null,
      speed: data.speed ?? null,
      submittedAt: new Date().toISOString(),
      clientTimestamp: data.clientTimestamp || null,
      device: data.device,
      browser: data.browser,
      os: data.os,
      userAgent: data.userAgent,
      platform: data.platform || null,
      screen: data.screen || null,
      language: data.language || null,
    };

    store.submissions.push(submission);
    return submission;
  });
}

export async function getDashboardData() {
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

  return { links, submissions };
}

export function getDataFilePath() {
  return DATA_FILE;
}

