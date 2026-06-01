import { networkInterfaces } from "node:os";
import process from "node:process";

const DEFAULT_TIMEOUT_MS = 5000;

function readOption(name, fallback) {
  const prefix = `${name}=`;
  const value = process.argv.slice(2).find((argument) => argument.startsWith(prefix));
  return value ? value.slice(prefix.length) : fallback;
}

function detectLanIp() {
  for (const entries of Object.values(networkInterfaces())) {
    const match = entries?.find((entry) => entry.family === "IPv4" && !entry.internal);
    if (match) {
      return match.address;
    }
  }

  return "127.0.0.1";
}

async function check(name, url, validate = () => true) {
  const timeoutMs = Number.parseInt(readOption("--timeout", String(DEFAULT_TIMEOUT_MS)), 10);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { signal: controller.signal });
    const body = await response.text();
    const ok = response.ok && validate(body, response);
    console.log(`${ok ? "OK  " : "FAIL"} ${name} - ${url}`);

    if (!ok) {
      process.exitCode = 1;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "request failed";
    console.log(`FAIL ${name} - ${url} (${message})`);
    process.exitCode = 1;
  } finally {
    clearTimeout(timeout);
  }
}

const lanIp = readOption("--host-ip", detectLanIp());
const apiUrl = readOption("--api-url", "http://127.0.0.1:8787");
const webUrl = readOption("--web-url", "http://127.0.0.1:3100/advertiser");
const mobileUrl = readOption("--mobile-url", "http://127.0.0.1:8081/status");

console.log("Campus Reward Chain health check");
console.log(`LAN IP: ${lanIp}`);
console.log("");

await check("API config", `${apiUrl.replace(/\/+$/, "")}/api/config`, (body) => body.includes('"success":true'));
await check("Advertiser web", webUrl, (body) => body.includes("<!doctype html>"));
await check("Mobile Metro", mobileUrl, (body) => body.includes("packager-status:running"));

console.log("");
console.log(`Web on Wi-Fi: http://${lanIp}:3100/advertiser`);
console.log(`API on Wi-Fi: http://${lanIp}:8787`);
console.log(`Metro on Wi-Fi: http://${lanIp}:8081`);
