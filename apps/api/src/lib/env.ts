export type Env = {
  DB: D1Database;
  APP_NAME?: string;
  APP_BASE_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_IOS_CLIENT_ID?: string;
  SESSION_SECRET?: string;
  CHAIN_NAME?: string;
  CHAIN_ID?: string;
  STABLE_TOKEN_SYMBOL?: string;
  BLOCKCHAIN_MODE?: string;
};

export function hasDatabaseBinding(env: Env) {
  return Boolean((env as Partial<Env>).DB);
}

export function hasSessionSecret(env: Env) {
  return Boolean(String(env.SESSION_SECRET || "").trim());
}

export function readPublicConfig(env: Env) {
  const googleClientId = env.GOOGLE_CLIENT_ID || "";
  const googleIosClientId = env.GOOGLE_IOS_CLIENT_ID || "";

  return {
    appName: env.APP_NAME || "K-AD",
    appBaseUrl: env.APP_BASE_URL || "http://127.0.0.1:5173",
    auth: {
      googleEnabled: Boolean(googleClientId || googleIosClientId),
      googleClientId,
      googleIosClientId,
      appleEnabled: false,
      kakaoEnabled: false,
      lineEnabled: false,
      walletEnabled: true
    },
    chain: {
      mode: env.BLOCKCHAIN_MODE || "testnet",
      name: env.CHAIN_NAME || "sepolia",
      id: Number(env.CHAIN_ID || "11155111"),
      tokenSymbol: env.STABLE_TOKEN_SYMBOL || "USDC"
    },
    setup: {
      databaseReady: hasDatabaseBinding(env),
      sessionSecretReady: hasSessionSecret(env),
      googleClientReady: Boolean(googleClientId || googleIosClientId)
    }
  };
}
