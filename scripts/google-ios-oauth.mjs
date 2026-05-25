import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const GOOGLE_IOS_CLIENT_KEYS = ["GOOGLE_IOS_CLIENT_ID", "VITE_GOOGLE_IOS_CLIENT_ID"];
const ENV_FILES = [".env", "apps/web/.env", "apps/api/.dev.vars", "apps/api/wrangler.toml"];

function cleanConfigValue(value) {
  return String(value || "")
    .trim()
    .replace(/^['"]|['"]$/g, "")
    .trim();
}

function parseKeyValueConfig(text) {
  const values = new Map();

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("[") || trimmed.startsWith("[[")) {
      continue;
    }

    const match = trimmed.match(/^([A-Za-z0-9_]+)\s*=\s*(.*)$/);

    if (match) {
      values.set(match[1], cleanConfigValue(match[2]));
    }
  }

  return values;
}

export function deriveGoogleIosUrlScheme(clientId) {
  const trimmedClientId = cleanConfigValue(clientId);
  const suffix = ".apps.googleusercontent.com";

  if (!trimmedClientId.endsWith(suffix)) {
    throw new Error("GOOGLE_IOS_CLIENT_ID must end with .apps.googleusercontent.com");
  }

  return `com.googleusercontent.apps.${trimmedClientId.slice(0, -suffix.length)}`;
}

export function readGoogleIosClientId(rootDir) {
  for (const key of GOOGLE_IOS_CLIENT_KEYS) {
    const value = cleanConfigValue(process.env[key]);

    if (value) {
      return value;
    }
  }

  for (const envFile of ENV_FILES) {
    const envPath = path.join(rootDir, envFile);

    if (!fs.existsSync(envPath)) {
      continue;
    }

    const values = parseKeyValueConfig(fs.readFileSync(envPath, "utf8"));

    for (const key of GOOGLE_IOS_CLIENT_KEYS) {
      const value = cleanConfigValue(values.get(key));

      if (value) {
        return value;
      }
    }
  }

  return "";
}

function readPlistJson(plistPath) {
  const result = spawnSync("plutil", ["-convert", "json", "-o", "-", plistPath], {
    encoding: "utf8"
  });

  if (result.status !== 0) {
    throw new Error(result.stderr || "Failed to read Info.plist.");
  }

  return JSON.parse(result.stdout);
}

function writePlistJson(plistPath, plist) {
  const tempPath = `${plistPath}.tmp.json`;

  try {
    fs.writeFileSync(tempPath, `${JSON.stringify(plist, null, 2)}\n`);

    const result = spawnSync("plutil", ["-convert", "xml1", "-o", plistPath, tempPath], {
      encoding: "utf8"
    });

    if (result.status !== 0) {
      throw new Error(result.stderr || "Failed to write Info.plist.");
    }
  } finally {
    fs.rmSync(tempPath, { force: true });
  }
}

export function patchGoogleIosUrlScheme({ rootDir, logger = console.log } = {}) {
  if (!rootDir) {
    throw new Error("rootDir is required.");
  }

  const clientId = readGoogleIosClientId(rootDir);

  if (!clientId) {
    logger("Skipping Google iOS URL scheme: GOOGLE_IOS_CLIENT_ID is not set.");
    return null;
  }

  const scheme = deriveGoogleIosUrlScheme(clientId);
  const plistPath = path.join(rootDir, "apps", "web", "ios", "App", "App", "Info.plist");

  if (!fs.existsSync(plistPath)) {
    throw new Error(`Info.plist not found: ${plistPath}`);
  }

  const plist = readPlistJson(plistPath);
  const urlTypes = Array.isArray(plist.CFBundleURLTypes) ? plist.CFBundleURLTypes : [];
  const hasScheme = urlTypes.some((entry) => {
    const schemes = Array.isArray(entry?.CFBundleURLSchemes) ? entry.CFBundleURLSchemes : [];
    return schemes.includes(scheme);
  });

  if (hasScheme) {
    logger(`Google iOS URL scheme already registered: ${scheme}`);
    return { clientId, scheme, plistPath, changed: false };
  }

  urlTypes.push({
    CFBundleTypeRole: "Editor",
    CFBundleURLName: "com.devchanpark.campusrewardchain.google",
    CFBundleURLSchemes: [scheme]
  });

  plist.CFBundleURLTypes = urlTypes;
  writePlistJson(plistPath, plist);
  logger(`Registered Google iOS URL scheme: ${scheme}`);

  return { clientId, scheme, plistPath, changed: true };
}
