import { spawnSync } from "node:child_process";
import process from "node:process";

const ports = process.argv
  .slice(2)
  .filter((argument) => /^\d+$/.test(argument));

if (ports.length === 0) {
  ports.push("8787", "3100", "8081");
}

for (const label of ["crc-demo-api", "crc-demo-web", "crc-demo-mobile"]) {
  spawnSync("launchctl", ["remove", label], { stdio: "ignore" });
}

for (const port of ports) {
  const result = spawnSync("lsof", ["-tiTCP:" + port, "-sTCP:LISTEN"], {
    encoding: "utf8"
  });
  const pids = result.stdout
    .split(/\s+/)
    .map((pid) => pid.trim())
    .filter(Boolean);

  if (pids.length === 0) {
    console.log(`OK   port ${port} already free`);
    continue;
  }

  spawnSync("kill", pids, { stdio: "ignore" });
  console.log(`OK   stopped port ${port}: ${pids.join(", ")}`);
}
