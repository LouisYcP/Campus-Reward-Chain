require("../env");

function readNumber(value, fallback) {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return parsed;
}

const runtime = {
  appName: process.env.APP_NAME || "Campus Reward Chain",
  baseUrl: process.env.APP_BASE_URL || "http://127.0.0.1:3000",
  host: process.env.HOST || "127.0.0.1",
  port: readNumber(process.env.PORT, 3000),
  authSecret: process.env.JWT_SECRET || "change-this-before-real-deploy",
  authTokenTtlMs: readNumber(process.env.AUTH_TOKEN_TTL_MS, 1000 * 60 * 60 * 8),
  auth: {
    googleClientId: process.env.GOOGLE_CLIENT_ID || ""
  },
  chain: {
    mode: process.env.BLOCKCHAIN_MODE || "simulated",
    name: process.env.CHAIN_NAME || "sepolia",
    id: readNumber(process.env.CHAIN_ID, 11155111),
    rpcUrl: process.env.RPC_URL || "",
    explorerUrl: process.env.BLOCK_EXPLORER_URL || "https://sepolia.etherscan.io",
    receiptTimeoutMs: readNumber(process.env.CHAIN_RECEIPT_TIMEOUT_MS, 15000),
    syncIntervalMs: readNumber(process.env.CHAIN_SYNC_INTERVAL_MS, 8000)
  },
  contracts: {
    usdtTokenAddress: process.env.USDT_TOKEN_ADDRESS || "",
    missionRewardContractAddress: process.env.MISSION_REWARD_CONTRACT_ADDRESS || "",
    stableTokenSymbol: process.env.STABLE_TOKEN_SYMBOL || "USDT",
    stableTokenDecimals: readNumber(process.env.STABLE_TOKEN_DECIMALS, 6)
  },
  wallets: {
    platformPayoutAddress: process.env.PLATFORM_PAYOUT_WALLET_ADDRESS || "",
    platformPayoutPrivateKey: process.env.PLATFORM_PAYOUT_PRIVATE_KEY || "",
    advertiserDemoAddress: process.env.ADVERTISER_DEMO_WALLET_ADDRESS || "",
    studentDemoAddress: process.env.STUDENT_DEMO_WALLET_ADDRESS || "",
    adminDemoAddress: process.env.ADMIN_DEMO_WALLET_ADDRESS || ""
  }
};

module.exports = {
  runtime
};
