import type { PublicConfig } from "../lib/types";

export const APP_DISPLAY_NAME = "K-AD";

export const fallbackConfig: PublicConfig = {
  appName: APP_DISPLAY_NAME,
  appBaseUrl: "http://127.0.0.1:3100",
  auth: {
    googleEnabled: false,
    googleClientId: "",
    googleIosClientId: "",
    appleEnabled: false,
    kakaoEnabled: false,
    lineEnabled: false,
    walletEnabled: true
  },
  chain: {
    name: "sepolia",
    id: 11155111,
    mode: "testnet",
    blockExplorerUrl: "https://sepolia.etherscan.io",
    tokenSymbol: "USDC",
    tokenDecimals: 6,
    escrowAddress: "",
    tokenAddress: ""
  },
  setup: {
    databaseReady: true,
    sessionSecretReady: true,
    googleClientReady: false
  }
};
