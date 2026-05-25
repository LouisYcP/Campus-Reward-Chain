import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const defaultTargetDir = path.join(os.homedir(), "CampusRewardChainIOS");
const targetDir = path.resolve(process.env.IOS_XCODE_COPY_DIR || defaultTargetDir);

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

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    stdio: "inherit",
    ...options
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function ensureSafeTarget() {
  if (targetDir === rootDir) {
    throw new Error("Xcode copy target cannot be the repository root.");
  }

  if (!targetDir.startsWith(os.homedir())) {
    throw new Error("Xcode copy target must be inside the current user's home directory.");
  }

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
    return;
  }

  const packageJsonPath = path.join(targetDir, "package.json");

  if (!fs.existsSync(packageJsonPath)) {
    throw new Error(`Refusing to overwrite non-project directory: ${targetDir}`);
  }

  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));

  if (packageJson.name !== "campus-reward-chain") {
    throw new Error(`Refusing to overwrite unrelated project: ${targetDir}`);
  }
}

function ensureTargetNodeModules() {
  const requiredPackages = [
    "@capacitor/core",
    "@capacitor/ios",
    "@capacitor/app",
    "@capacitor/app-launcher",
    "@capacitor/browser",
    "@metamask/connect-evm"
  ];
  const missingPackage = requiredPackages.find((packageName) => {
    return !fs.existsSync(path.join(targetDir, "node_modules", ...packageName.split("/")));
  });

  if (!missingPackage) {
    return;
  }

  console.log("");
  console.log(`Installing Xcode project dependencies because ${missingPackage} is missing.`);
  run("npm", ["install"], { cwd: targetDir });
}

async function main() {
  if (!isNodeVersionReady(process.version)) {
    console.error(`Node ${process.version} is too old. Run nvm install && nvm use, then try again.`);
    process.exit(1);
  }

  ensureSafeTarget();

  run("npm", ["run", "sync:ios:device"]);

  run("rsync", [
    "-a",
    "--delete",
    "--exclude",
    ".git",
    "--exclude",
    "node_modules",
    "--exclude",
    "apps/api/.wrangler",
    `${rootDir}/`,
    `${targetDir}/`
  ]);

  ensureTargetNodeModules();

  console.log("");
  console.log("iOS Xcode project is ready:");
  console.log(path.join(targetDir, "apps", "web", "ios", "App", "App.xcodeproj"));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Failed to prepare iOS project.");
  process.exitCode = 1;
});
