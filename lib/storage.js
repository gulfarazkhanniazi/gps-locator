import crypto from "crypto";
import fs from "fs/promises";
import os from "os";
import path from "path";

const PREFERRED_DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(process.cwd(), "data");
const FALLBACK_DATA_DIR = path.join(os.tmpdir(), "pinshare-data");

const EMPTY_STORE = {
  links: [],
  submissions: [],
};

// In-process queue to prevent concurrent writes from clobbering records.
let writeQueue = Promise.resolve();
let resolvedStorage = null;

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
  if (resolvedStorage) {
    return resolvedStorage;
  }

  const preferredWritable = await isDirWritable(PREFERRED_DATA_DIR);
  if (preferredWritable) {
    resolvedStorage = {
      dir: PREFERRED_DATA_DIR,
      file: path.join(PREFERRED_DATA_DIR, "records.json"),
      isTemporary: false,
      reason: null,
    };
    return resolvedStorage;
  }

  await fs.mkdir(FALLBACK_DATA_DIR, { recursive: true });
  resolvedStorage = {
    dir: FALLBACK_DATA_DIR,
    file: path.join(FALLBACK_DATA_DIR, "records.json"),
    isTemporary: true,
    reason: `Read-only filesystem at ${PREFERRED_DATA_DIR}; using temporary storage at ${FALLBACK_DATA_DIR}.`,
  };
  return resolvedStorage;
}

async function ensureStoreFile() {
  const storage = await resolveStorage();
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
        return storage;
      }
    }
    await fs.unlink(tmpFile).catch(() => {});
  }

  return storage;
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

export async function readStore() {
  const storage = await ensureStoreFile();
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

  return {
    links: Array.isArray(parsed.links) ? parsed.links : [],
    submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
  };
}

async function writeStoreAtomic(store) {
  const storage = await resolveStorage();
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
    const storage = await ensureStoreFile();
    const current = await readStore();
    const result = await mutator(current, storage);
    await writeStoreAtomic(current);
    return result;
  });
  // Keep the queue alive even if a single mutation rejects.
  writeQueue = task.catch(() => {});
  return task;
}

export async function getStorageInfo() {
  const storage = await resolveStorage();
  return {
    file: storage.file,
    isTemporary: storage.isTemporary,
    reason: storage.reason,
  };
}

export async function createLink({ label = "" } = {}) {
  const cleanLabel = String(label || "").trim().slice(0, 120);

  return enqueueMutation(async (store, storage) => {
    let token = buildToken(cleanLabel, storage.isTemporary);
    while (store.links.some((item) => item.token === token)) {
      token = buildToken(cleanLabel, storage.isTemporary);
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

export async function addSubmission(token, data) {
  return enqueueMutation(async (store, storage) => {
    let link = store.links.find((item) => item.token === token);

    if (!link && storage.isTemporary) {
      const recovered = parseSelfContainedToken(token);
      if (recovered) {
        link = recovered;
        store.links.push(link);
      }
    }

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
    storage: {
      isTemporary: storage.isTemporary,
      file: storage.file,
      reason: storage.reason,
    },
  };
}
