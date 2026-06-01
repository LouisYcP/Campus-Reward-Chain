import process from "node:process";

function readOption(name, fallback) {
  const prefix = `${name}=`;
  const value = process.argv.slice(2).find((argument) => argument.startsWith(prefix));
  return value ? value.slice(prefix.length) : fallback;
}

function createClient(apiUrl) {
  let cookie = "";

  return async function request(path, options = {}) {
    const response = await fetch(`${apiUrl.replace(/\/+$/, "")}${path}`, {
      method: options.method || "GET",
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      },
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const setCookie = response.headers.get("set-cookie");

    if (setCookie) {
      cookie = setCookie
        .split(",")
        .map((part) => part.split(";")[0].trim())
        .filter(Boolean)
        .join("; ");
    }

    const payload = await response.json();

    if (!response.ok || !payload.success) {
      throw new Error(payload.error || `${options.method || "GET"} ${path} failed`);
    }

    return payload.data;
  };
}

function pickAvailableMission(missions) {
  const mission = missions.find((item) => item.status === "available");

  if (!mission) {
    throw new Error("No available mission found.");
  }

  return mission;
}

function pickSubmittedSubmission(submissions) {
  const submission = submissions.find((item) => item.status === "submitted");

  if (!submission) {
    throw new Error("No submitted proof found.");
  }

  return submission;
}

const apiUrl = readOption("--api-url", "http://127.0.0.1:8787");
const skipReset = process.argv.includes("--no-reset");
const advertiser = createClient(apiUrl);
const student = createClient(apiUrl);
const publicClient = createClient(apiUrl);

console.log("Campus Reward Chain demo flow");
console.log(`API: ${apiUrl}`);

if (!skipReset) {
  const reset = await publicClient("/api/dev/demo/reset", { method: "POST" });
  console.log(`OK  reset demo data (removed ${reset.removed})`);
}

await advertiser("/api/dev/login", { method: "POST", body: { role: "advertiser" } });
const { campaigns } = await advertiser("/api/advertiser/campaigns");
console.log(`OK  advertiser campaigns (${campaigns.length})`);

await student("/api/dev/login", { method: "POST", body: { role: "student" } });
const { missions } = await student("/api/mobile/missions");
const mission = pickAvailableMission(missions);
console.log(`OK  mobile mission selected: ${mission.title}`);

await student(`/api/mobile/missions/${encodeURIComponent(mission.id)}/join`, { method: "POST" });
await student(`/api/mobile/missions/${encodeURIComponent(mission.id)}/submit`, {
  method: "POST",
  body: {
    proofText: "Demo proof submission",
    proofUrl: "https://example.com/demo-proof"
  }
});
console.log("OK  student submitted proof");

const submissionsBeforeReview = await advertiser("/api/advertiser/submissions");
const submission = pickSubmittedSubmission(submissionsBeforeReview.submissions);
await advertiser(`/api/advertiser/submissions/${encodeURIComponent(submission.id)}`, {
  method: "PATCH",
  body: {
    status: "approved",
    reviewNote: "Demo approved"
  }
});
console.log("OK  advertiser approved proof");

const rewardsBeforeWithdraw = await student("/api/mobile/rewards");
console.log(
  `OK  reward summary before withdraw: earned=${rewardsBeforeWithdraw.summary.totalEarned}, withdrawable=${rewardsBeforeWithdraw.summary.withdrawable}`
);

const withdrawalAmount = rewardsBeforeWithdraw.summary.withdrawable;
const { withdrawal } = await student("/api/mobile/rewards/withdrawals", {
  method: "POST",
  body: {
    amount: withdrawalAmount
  }
});
console.log(`OK  student requested withdrawal: ${withdrawal.amount} USDC`);

const txHash = "0x5555555555555555555555555555555555555555555555555555555555555555";
await advertiser(`/api/dev/withdrawals/${encodeURIComponent(withdrawal.id)}`, {
  method: "PATCH",
  body: {
    status: "sent",
    txHash,
    note: "Demo settlement complete"
  }
});
console.log("OK  withdrawal settled");

const rewardsAfterWithdraw = await student("/api/mobile/rewards");
console.log(
  `OK  reward summary after withdraw: withdrawn=${rewardsAfterWithdraw.summary.withdrawn}, withdrawable=${rewardsAfterWithdraw.summary.withdrawable}`
);
console.log("DONE demo flow is ready.");
