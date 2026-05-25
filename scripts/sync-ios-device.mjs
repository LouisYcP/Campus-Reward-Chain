import { networkInterfaces } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { patchGoogleIosUrlScheme } from "./google-ios-oauth.mjs";

const rootDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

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

function getLanAddress() {
  const preferredInterfaces = ["en0", "en1"];
  const interfaces = networkInterfaces();

  for (const name of preferredInterfaces) {
    const entry = interfaces[name]?.find((address) => address.family === "IPv4" && !address.internal);

    if (entry) {
      return entry.address;
    }
  }

  for (const entries of Object.values(interfaces)) {
    const entry = entries?.find((address) => address.family === "IPv4" && !address.internal);

    if (entry) {
      return entry.address;
    }
  }

  throw new Error("LAN IP 주소를 찾지 못했습니다. Mac과 iPhone이 같은 Wi-Fi에 연결되어 있는지 확인해 주세요.");
}

if (!isNodeVersionReady(process.version)) {
  console.error(`Node ${process.version} is too old. Run nvm install && nvm use, then try again.`);
  process.exit(1);
}

const host = process.env.CAPACITOR_DEV_HOST || getLanAddress();
const port = process.env.CAPACITOR_DEV_PORT || "5173";
const serverUrl = process.env.CAPACITOR_SERVER_URL || `http://${host}:${port}`;

console.log(`Syncing iOS app with CAPACITOR_SERVER_URL=${serverUrl}`);

const result = spawnSync("npm", ["run", "ios:sync", "--workspace", "@crc/web"], {
  stdio: "inherit",
  env: {
    ...process.env,
    CAPACITOR_SERVER_URL: serverUrl
  }
});

if (result.status !== 0) {
  process.exitCode = result.status ?? 1;
} else {
  try {
    patchGoogleIosUrlScheme({ rootDir });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Failed to register Google iOS URL scheme.");
    process.exitCode = 1;
  }
}
