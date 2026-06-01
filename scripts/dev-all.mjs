import { spawn } from "node:child_process";
import { networkInterfaces } from "node:os";
import path from "node:path";
import process from "node:process";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const mobileDir = path.join(rootDir, "apps", "mobile");
const args = new Set(process.argv.slice(2));
const nodeBinDir = path.dirname(process.execPath);

function readOption(name, fallback) {
  const prefix = `${name}=`;
  const value = process.argv.slice(2).find((argument) => argument.startsWith(prefix));
  return value ? value.slice(prefix.length) : fallback;
}

function isNodeVersionReady(version) {
  const [majorRaw, minorRaw, patchRaw] = String(version || "")
    .replace(/^v/, "")
    .split(".");
  const major = Number.parseInt(majorRaw || "0", 10);
  const minor = Number.parseInt(minorRaw || "0", 10);
  const patch = Number.parseInt(patchRaw || "0", 10);

  return major > 22 || (major === 22 && (minor > 12 || (minor === 12 && patch >= 0)));
}

function detectLanIp() {
  const interfaces = networkInterfaces();
  const preferredNames = ["en0", "en1"];

  for (const name of preferredNames) {
    const match = interfaces[name]?.find((entry) => entry.family === "IPv4" && !entry.internal);
    if (match) {
      return match.address;
    }
  }

  for (const entries of Object.values(interfaces)) {
    const match = entries?.find((entry) => entry.family === "IPv4" && !entry.internal);
    if (match) {
      return match.address;
    }
  }

  return "127.0.0.1";
}

function prefixStream(name, stream) {
  const lines = readline.createInterface({ input: stream });
  lines.on("line", (line) => {
    console.log(`[${name}] ${line}`);
  });
}

function startProcess(name, command, commandArgs, options = {}) {
  const child = spawn(command, commandArgs, {
    cwd: options.cwd || rootDir,
    env: {
      ...process.env,
      PATH: `${nodeBinDir}${path.delimiter}${process.env.PATH || ""}`,
      ...options.env
    },
    stdio: ["inherit", "pipe", "pipe"]
  });

  prefixStream(name, child.stdout);
  prefixStream(name, child.stderr);

  child.on("exit", (code, signal) => {
    if (stopping) {
      return;
    }

    const reason = signal || code;
    console.error(`[${name}] exited (${reason})`);
    stopAll();
    process.exitCode = code || 1;
  });

  children.push(child);
  return child;
}

function stopAll() {
  if (stopping) {
    return;
  }

  stopping = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  }
}

const children = [];
let stopping = false;

if (!isNodeVersionReady(process.version)) {
  console.error(`Node 22.12+ is required. Current version: ${process.version}`);
  console.error("Run `nvm use` or start this script with Node 22+.");
  process.exit(1);
}

const lanIp = readOption("--host-ip", detectLanIp());
const apiPort = readOption("--api-port", "8787");
const webPort = readOption("--web-port", "3100");
const mobilePort = readOption("--mobile-port", "8081");
const apiBaseUrl = readOption("--api-url", `http://${lanIp}:${apiPort}`);
const webBaseUrl = readOption("--web-url", `http://${lanIp}:${webPort}`);

console.log("Campus Reward Chain dev servers");
console.log(`Workspace: ${rootDir}`);
console.log(`Node: ${process.version}`);
console.log(`LAN IP: ${lanIp}`);
console.log(`Web: http://127.0.0.1:${webPort}/advertiser`);
console.log(`Web on iPhone/Wi-Fi: ${webBaseUrl}/advertiser`);
console.log(`API on iPhone/Wi-Fi: ${apiBaseUrl}`);
console.log(`Mobile Metro: http://${lanIp}:${mobilePort}`);
console.log("");

if (rootDir.includes("/Documents/")) {
  console.log("Note: if this workspace feels slow, run `npm run dev:demo:prepare -- --install` and start from /tmp.");
  console.log("");
}

if (!args.has("--no-api")) {
  startProcess("api", "npm", ["--workspace", "@crc/api", "run", "dev"]);
}

if (!args.has("--no-web")) {
  startProcess("web", "npm", [
    "--workspace",
    "@crc/web",
    "run",
    "dev",
    "--",
    "--host",
    "0.0.0.0",
    "--port",
    webPort
  ]);
}

if (!args.has("--no-mobile")) {
  startProcess(
    "mobile",
    "node",
    ["../../node_modules/expo/bin/cli", "start", "--host", "lan", "--clear", "--port", mobilePort],
    {
      cwd: mobileDir,
      env: {
        EXPO_NO_TELEMETRY: "1",
        EXPO_PUBLIC_API_BASE_URL: apiBaseUrl,
        EXPO_PUBLIC_WEB_BASE_URL: webBaseUrl
      }
    }
  );
}

process.on("SIGINT", () => {
  stopAll();
  process.exit(130);
});

process.on("SIGTERM", () => {
  stopAll();
  process.exit(143);
});
