export type Env = {
  DB: D1Database;
  APP_NAME?: string;
  APP_BASE_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  SESSION_SECRET?: string;
  ADMIN_EMAIL_ALLOWLIST?: string;
  ADMIN_GOOGLE_SUB_ALLOWLIST?: string;
  CHAIN_NAME?: string;
  CHAIN_ID?: string;
  STABLE_TOKEN_SYMBOL?: string;
  BLOCKCHAIN_MODE?: string;
};

export function parseAllowlist(value?: string) {
  return String(value || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function matchesAdminAllowlist(env: Env, email: string, googleSub: string) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedGoogleSub = String(googleSub || "").trim().toLowerCase();

  if (!normalizedEmail && !normalizedGoogleSub) {
    return false;
  }

  return (
    parseAllowlist(env.ADMIN_EMAIL_ALLOWLIST).includes(normalizedEmail) ||
    parseAllowlist(env.ADMIN_GOOGLE_SUB_ALLOWLIST).includes(normalizedGoogleSub)
  );
}

export function hasDatabaseBinding(env: Env) {
  return Boolean((env as Partial<Env>).DB);
}

export function hasSessionSecret(env: Env) {
  return Boolean(String(env.SESSION_SECRET || "").trim());
}

export function readPublicConfig(env: Env) {
  const adminAllowlistEnabled =
    parseAllowlist(env.ADMIN_EMAIL_ALLOWLIST).length > 0 ||
    parseAllowlist(env.ADMIN_GOOGLE_SUB_ALLOWLIST).length > 0;

  return {
    appName: env.APP_NAME || "K-AD",
    appBaseUrl: env.APP_BASE_URL || "http://127.0.0.1:5173",
    auth: {
      googleEnabled: Boolean(env.GOOGLE_CLIENT_ID),
      googleClientId: env.GOOGLE_CLIENT_ID || "",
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
    admin: {
      allowlistEnabled: adminAllowlistEnabled
    },
    setup: {
      databaseReady: hasDatabaseBinding(env),
      sessionSecretReady: hasSessionSecret(env),
      googleClientReady: Boolean(env.GOOGLE_CLIENT_ID),
      adminAllowlistReady: adminAllowlistEnabled
    }
  };
}
