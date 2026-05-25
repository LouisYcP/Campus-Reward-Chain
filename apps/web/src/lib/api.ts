import type { AuthResult, PendingRegistration, PublicConfig, PublicUser, RegisterPayload } from "./types";

type AuthSurface = "web" | "mobile";
type SurfaceOptions = {
  surface?: AuthSurface;
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T | null;
  error: string | null;
};

type ApiRequestInit = Omit<RequestInit, "body"> & {
  body?: unknown;
};

async function apiRequest<T>(path: string, init?: ApiRequestInit) {
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {})
    },
    body:
      init?.body === undefined
        ? init?.body
        : typeof init.body === "string"
          ? init.body
          : JSON.stringify(init.body)
  });
  const payload = (await response.json()) as ApiEnvelope<T>;

  if (!response.ok || !payload.success || !payload.data) {
    throw new Error(payload.error || "요청 처리에 실패했습니다.");
  }

  return payload.data;
}

export function getPublicConfig() {
  return apiRequest<PublicConfig>("/api/config");
}

function getAuthPath(surface: AuthSurface | undefined, path: string) {
  return surface === "mobile" ? `/api/mobile/auth${path}` : `/api/auth${path}`;
}

export async function getCurrentUser(options: SurfaceOptions = {}) {
  const response = await fetch(getAuthPath(options.surface, "/me"), {
    credentials: "include"
  });

  if (response.status === 401 || (options.surface === "mobile" && response.status === 403)) {
    return null;
  }

  const payload = (await response.json()) as ApiEnvelope<{ user: PublicUser }>;

  if (!response.ok || !payload.success || !payload.data) {
    throw new Error(payload.error || "세션을 불러오지 못했습니다.");
  }

  return payload.data.user;
}

export function logout(options: SurfaceOptions = {}) {
  return apiRequest<{ ok: true }>(getAuthPath(options.surface, "/logout"), {
    method: "POST"
  });
}

export function devLogin(role: "student" | "advertiser" = "student") {
  return apiRequest<{ user: PublicUser }>("/api/dev/login", {
    method: "POST",
    body: { role }
  });
}

export function verifyGoogleCredential(credential: string) {
  return apiRequest<AuthResult>("/api/auth/google/verify", {
    method: "POST",
    body: { credential }
  });
}

export function verifyGoogleAccessToken(accessToken: string, options: SurfaceOptions = {}) {
  return apiRequest<AuthResult>(getAuthPath(options.surface, "/google/oauth/verify"), {
    method: "POST",
    body: { accessToken }
  });
}

export function resetGoogleTestData(accessToken: string) {
  return apiRequest<{
    removed: boolean;
    email: string;
  }>("/api/dev/google/reset", {
    method: "POST",
    body: { accessToken }
  });
}

export function resetRegistrationTestData(input: { email?: string; walletAddress?: string }) {
  return apiRequest<{
    removed: number;
    email: string;
    walletAddress: string;
  }>("/api/dev/registration/reset", {
    method: "POST",
    body: input
  });
}

export function requestWalletNonce(walletAddress: string) {
  return apiRequest<{
    walletAddress: string;
    nonce: string;
    message: string;
    expiresAt: string;
  }>("/api/auth/wallet/nonce", {
    method: "POST",
    body: { walletAddress }
  });
}

export function verifyWalletSignature(input: {
  walletAddress: string;
  nonce: string;
  signature: string;
}, options: SurfaceOptions = {}) {
  return apiRequest<AuthResult>(getAuthPath(options.surface, "/wallet/verify"), {
    method: "POST",
    body: input
  });
}

export function linkWalletIdentity(input: {
  walletAddress: string;
  nonce: string;
  signature: string;
}) {
  return apiRequest<{ user: PublicUser }>("/api/account/wallet/link", {
    method: "POST",
    body: input
  });
}

export function unlinkWalletIdentity() {
  return apiRequest<{ user: PublicUser }>("/api/account/wallet/unlink", {
    method: "POST"
  });
}

export function resetWalletTestData(input: {
  walletAddress: string;
  nonce: string;
  signature: string;
}) {
  return apiRequest<{
    removed: boolean;
    walletAddress: string;
    mode: "none" | "unlinked" | "deleted";
  }>("/api/dev/wallet/reset", {
    method: "POST",
    body: input
  });
}

export function registerAccount(payload: RegisterPayload, options: SurfaceOptions = {}) {
  return apiRequest<{ user: PublicUser }>(getAuthPath(options.surface, "/register"), {
    method: "POST",
    body: payload
  });
}

export function toPendingRegistration(result: Extract<AuthResult, { registrationRequired: true }>): PendingRegistration {
  return {
    ticket: result.ticket,
    authMethod: result.profile.walletAddress ? "wallet" : "google",
    profile: result.profile
  };
}
