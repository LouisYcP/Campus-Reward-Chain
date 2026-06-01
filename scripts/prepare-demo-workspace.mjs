import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const targetDir = readOption("--target", "/tmp/campus-reward-chain-demo");
const install = process.argv.includes("--install");
const useWorkingTree = process.argv.includes("--working-tree");

function readOption(name, fallback) {
  const prefix = `${name}=`;
  const value = process.argv.slice(2).find((argument) => argument.startsWith(prefix));
  return value ? value.slice(prefix.length) : fallback;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd || rootDir,
    env: process.env,
    stdio: "inherit"
  });

  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function readCommand(command, args) {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    encoding: "utf8"
  });

  if (result.status !== 0) {
    return "";
  }

  return result.stdout.trim();
}

fs.rmSync(targetDir, { recursive: true, force: true });

if (useWorkingTree) {
  fs.mkdirSync(targetDir, { recursive: true });
  run("rsync", [
    "-a",
    "--delete",
    "--exclude",
    ".git",
    "--exclude",
    ".codex",
    "--exclude",
    "node_modules",
    "--exclude",
    "apps/*/node_modules",
    "--exclude",
    "apps/api/.wrangler",
    "--exclude",
    "apps/web/dist",
    `${rootDir}/`,
    `${targetDir}/`
  ]);
} else {
  const remote = readCommand("git", ["config", "--get", "remote.origin.url"]);
  const branch = readCommand("git", ["branch", "--show-current"]) || "main";

  if (!remote) {
    console.error("No git remote.origin.url found. Use --working-tree to copy local files instead.");
    process.exit(1);
  }

  run("git", ["clone", "--depth", "1", "--branch", branch, remote, targetDir]);

  const devVarsPath = path.join(rootDir, "apps", "api", ".dev.vars");
  const targetDevVarsPath = path.join(targetDir, "apps", "api", ".dev.vars");

  if (fs.existsSync(devVarsPath)) {
    fs.copyFileSync(devVarsPath, targetDevVarsPath);
  }
}

console.log(`Prepared demo workspace: ${targetDir}`);
console.log(`Source: ${useWorkingTree ? "working tree copy" : "git clone"}`);

if (install) {
  run("npm", ["ci"], { cwd: targetDir });
}

console.log("");
console.log("Next commands");
console.log(`cd ${targetDir}`);
if (!install) {
  console.log("npm ci");
}
console.log("npm run dev:all");
console.log("npm run dev:health");
