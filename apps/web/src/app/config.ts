import type { PublicConfig } from "../lib/types";

export const APP_DISPLAY_NAME = "K-AD";

export const fallbackConfig: PublicConfig = {
  appName: APP_DISPLAY_NAME,
  appBaseUrl: "http://127.0.0.1:5173",
  auth: {
    googleEnabled: false,
    googleClientId: "",
    appleEnabled: false,
    kakaoEnabled: false,
    lineEnabled: false,
    walletEnabled: true
  },
  chain: {
    name: "sepolia",
    id: 11155111,
    mode: "testnet",
    tokenSymbol: "USDC"
  },
  admin: {
    allowlistEnabled: false
  },
  setup: {
    databaseReady: true,
    sessionSecretReady: true,
    googleClientReady: false,
    adminAllowlistReady: false
  }
};
