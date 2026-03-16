const fs = require("fs/promises");
const path = require("path");

const { createSeedState } = require("./seed");

const dataDir = path.join(__dirname, "..", "data");
const dataFile = path.join(dataDir, "db.json");

async function ensureStore() {
  await fs.mkdir(dataDir, { recursive: true });

  try {
    await fs.access(dataFile);
  } catch (error) {
    await resetStore();
  }
}

async function readStore() {
  await ensureStore();
  const raw = await fs.readFile(dataFile, "utf8");
  const parsed = JSON.parse(raw);

  if (!Array.isArray(parsed.authNonces)) {
    parsed.authNonces = [];
  }

  if (!Array.isArray(parsed.users)) {
    parsed.users = [];
  }

  if (!Array.isArray(parsed.campaigns)) {
    parsed.campaigns = [];
  }

  if (!Array.isArray(parsed.missions)) {
    parsed.missions = [];
  }

  if (!Array.isArray(parsed.participations)) {
    parsed.participations = [];
  }

  if (!Array.isArray(parsed.withdrawals)) {
    parsed.withdrawals = [];
  }

  if (!Array.isArray(parsed.transactions)) {
    parsed.transactions = [];
  }

  return parsed;
}

async function writeStore(data) {
  await fs.writeFile(dataFile, JSON.stringify(data, null, 2), "utf8");
}

async function resetStore() {
  const seed = createSeedState();
  await writeStore(seed);
  return seed;
}

module.exports = {
  readStore,
  resetStore,
  writeStore
};
