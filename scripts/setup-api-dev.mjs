import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const apiDir = path.join(rootDir, "apps", "api");
const wranglerTomlPath = path.join(apiDir, "wrangler.toml");
const devVarsExamplePath = path.join(apiDir, ".dev.vars.example");
const devVarsPath = path.join(apiDir, ".dev.vars");
const checkOnly = process.argv.includes("--check");

function toInt(value) {
  return Number.parseInt(String(value || "0"), 10) || 0;
}

function isNodeVersionReady(version) {
  const normalized = String(version || "").replace(/^v/, "");
  const [majorRaw, minorRaw, patchRaw] = normalized.split(".");
  const major = toInt(majorRaw);
  const minor = toInt(minorRaw);
  const patch = toInt(patchRaw);

  if (major > 22) {
    return true;
  }

  return major === 22 && (minor > 12 || (minor === 12 && patch >= 0));
}

function parseEnvFile(contents) {
  return contents
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .reduce((accumulator, line) => {
      const separatorIndex = line.indexOf("=");

      if (separatorIndex === -1) {
        return accumulator;
      }

      const key = line.slice(0, separatorIndex).trim();
      const value = line.slice(separatorIndex + 1).trim();
      accumulator[key] = value;
      return accumulator;
    }, {});
}

function findDatabaseId(wranglerToml) {
  return wranglerToml.match(/database_id\s*=\s*"([^"]+)"/)?.[1] || "";
}

function printStatus(label, ready, detail) {
  const icon = ready ? "OK" : "TODO";
  console.log(`${icon.padEnd(4)} ${label}${detail ? ` - ${detail}` : ""}`);
}

async function ensureDevVarsFile() {
  try {
    await fs.access(devVarsPath);
    return false;
  } catch {
    const template = await fs.readFile(devVarsExamplePath, "utf8");
    await fs.writeFile(devVarsPath, template, "utf8");
    return true;
  }
}

async function main() {
  const wranglerToml = await fs.readFile(wranglerTomlPath, "utf8");
  const createdDevVars = checkOnly ? false : await ensureDevVarsFile();
  const devVarsContents = await fs.readFile(devVarsPath, "utf8").catch(() => "");
  const devVars = parseEnvFile(devVarsContents);
  const databaseId = findDatabaseId(wranglerToml);
  const nodeReady = isNodeVersionReady(process.version);
  const databaseReady = Boolean(databaseId && !databaseId.includes("REPLACE_WITH"));
  const sessionSecretReady =
    Boolean(devVars.SESSION_SECRET) &&
    devVars.SESSION_SECRET !== "replace-with-a-long-random-string";
  const googleClientReady = Boolean(devVars.GOOGLE_CLIENT_ID);
  const googleIosClientReady = Boolean(devVars.GOOGLE_IOS_CLIENT_ID);

  console.log("Campus Reward Chain API setup");
  console.log(`Workspace: ${apiDir}`);
  console.log("");

  if (createdDevVars) {
    console.log("Created apps/api/.dev.vars from .dev.vars.example");
    console.log("");
  }

  printStatus("Node 22.12+", nodeReady, `current ${process.version}`);
  printStatus("D1 database_id in wrangler.toml", databaseReady, databaseId || "missing");
  printStatus(
    "SESSION_SECRET in .dev.vars",
    sessionSecretReady,
    sessionSecretReady ? "configured" : "missing"
  );
  printStatus(
    "GOOGLE_CLIENT_ID in .dev.vars",
    googleClientReady,
    googleClientReady ? "configured" : "missing"
  );
  printStatus(
    "GOOGLE_IOS_CLIENT_ID in .dev.vars",
    googleIosClientReady,
    googleIosClientReady ? "configured" : "needed for iPhone Google login"
  );

  console.log("");
  console.log("Next steps");
  console.log("1. wrangler d1 create campus-reward-chain-db");
  console.log("2. Put the returned database_id into apps/api/wrangler.toml");
  console.log("3. Fill apps/api/.dev.vars");
  console.log("4. wrangler d1 migrations apply campus-reward-chain-db --local");
  console.log("5. npm run dev:api");
  console.log("6. npm run dev:web");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "API setup check failed.");
  process.exitCode = 1;
});
