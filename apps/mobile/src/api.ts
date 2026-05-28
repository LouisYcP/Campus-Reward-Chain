import type { AuthResult, MobileMission, MobileRewards, PendingRegistration, PublicConfig, PublicUser, RegisterPayload } from "./types";

type ApiEnvelope<T> = {
  success: boolean;
  data: T | null;
  error: string | null;
};

type ApiRequestInit = Omit<RequestInit, "body"> & {
  body?: unknown;
};

const FALLBACK_API_BASE_URL = "http://192.168.219.120:8787";
const FALLBACK_WEB_BASE_URL = "http://192.168.219.120:3100";
const REQUEST_TIMEOUT_MS = 4500;

export function getApiBaseUrl() {
  return (process.env.EXPO_PUBLIC_API_BASE_URL || FALLBACK_API_BASE_URL).replace(/\/+$/, "");
}

export function getWebBaseUrl() {
  return (process.env.EXPO_PUBLIC_WEB_BASE_URL || FALLBACK_WEB_BASE_URL).replace(/\/+$/, "");
}

function toApiUrl(path: string) {
  return `${getApiBaseUrl()}${path}`;
}

function createTimeoutSignal() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  return { controller, timeout };
}

async function apiRequest<T>(path: string, init?: ApiRequestInit) {
  const { controller, timeout } = createTimeoutSignal();

  let response: Response;

  try {
    response = await fetch(toApiUrl(path), {
      ...init,
      credentials: "include",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {})
      },
      body:
        init?.body === undefined
          ? undefined
          : typeof init.body === "string"
            ? init.body
            : JSON.stringify(init.body)
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error("API 연결 시간이 초과되었습니다. iPhone Wi-Fi/API 주소를 확인해 주세요.");
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }

  const payload = (await response.json()) as ApiEnvelope<T>;

  if (!response.ok || !payload.success || !payload.data) {
    throw new Error(payload.error || "요청 처리에 실패했습니다.");
  }

  return payload.data;
}

export function getPublicConfig() {
  return apiRequest<PublicConfig>("/api/config");
}

export async function getCurrentStudent() {
  const { controller, timeout } = createTimeoutSignal();

  let response: Response;

  try {
    response = await fetch(toApiUrl("/api/mobile/auth/me"), {
      credentials: "include",
      signal: controller.signal
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error("API 연결 시간이 초과되었습니다. iPhone Wi-Fi/API 주소를 확인해 주세요.");
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 401 || response.status === 403) {
    return null;
  }

  const payload = (await response.json()) as ApiEnvelope<{ user: PublicUser }>;

  if (!response.ok || !payload.success || !payload.data) {
    throw new Error(payload.error || "세션을 불러오지 못했습니다.");
  }

  return payload.data.user;
}

export function verifyGoogleAccessToken(accessToken: string) {
  return apiRequest<AuthResult>("/api/mobile/auth/google/oauth/verify", {
    method: "POST",
    body: { accessToken }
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

export function verifyMobileWalletSignature(input: {
  walletAddress: string;
  nonce: string;
  signature: string;
}) {
  return apiRequest<AuthResult>("/api/mobile/auth/wallet/verify", {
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

export function registerStudent(payload: RegisterPayload) {
  return apiRequest<{ user: PublicUser }>("/api/mobile/auth/register", {
    method: "POST",
    body: payload
  });
}

export function logoutStudent() {
  return apiRequest<{ ok: true }>("/api/mobile/auth/logout", {
    method: "POST"
  });
}

export function devLoginStudent() {
  return apiRequest<{ user: PublicUser }>("/api/dev/login", {
    method: "POST",
    body: { role: "student" }
  });
}

export function resetGoogleTestData(accessToken: string) {
  return apiRequest<{ removed: boolean; email: string }>("/api/dev/google/reset", {
    method: "POST",
    body: { accessToken }
  });
}

export function resetRegistrationTestData(input: { email?: string; walletAddress?: string }) {
  return apiRequest<{ removed: number; email: string; walletAddress: string }>("/api/dev/registration/reset", {
    method: "POST",
    body: input
  });
}

export function resetMobileStudentTestData() {
  return apiRequest<{ removed: number }>("/api/dev/mobile/reset-students", {
    method: "POST"
  });
}

export function listStudentMissions(input: { query?: string; category?: string; status?: string } = {}) {
  const params = new URLSearchParams();

  if (input.query) {
    params.set("query", input.query);
  }

  if (input.category && input.category !== "전체") {
    params.set("category", input.category);
  }

  if (input.status) {
    params.set("status", input.status);
  }

  const query = params.toString();

  return apiRequest<{
    missions: MobileMission[];
    filters: {
      categories: string[];
      statuses: string[];
    };
  }>(`/api/mobile/missions${query ? `?${query}` : ""}`);
}

export function getRecommendedMissions() {
  return apiRequest<{ missions: MobileMission[] }>("/api/mobile/missions/recommended");
}

export function getStudentMission(missionId: string) {
  return apiRequest<{ mission: MobileMission }>(`/api/mobile/missions/${encodeURIComponent(missionId)}`);
}

export function joinStudentMission(missionId: string) {
  return apiRequest<{ mission: MobileMission }>(`/api/mobile/missions/${encodeURIComponent(missionId)}/join`, {
    method: "POST"
  });
}

export function submitStudentMission(input: { missionId: string; proofText: string; proofUrl?: string }) {
  return apiRequest<{ mission: MobileMission }>(`/api/mobile/missions/${encodeURIComponent(input.missionId)}/submit`, {
    method: "POST",
    body: {
      proofText: input.proofText,
      proofUrl: input.proofUrl || ""
    }
  });
}

export function getStudentRewards() {
  return apiRequest<MobileRewards>("/api/mobile/rewards");
}

export function getStudentRewardTransactions(limit = 50) {
  return apiRequest<{ transactions: MobileRewards["transactions"] }>(
    `/api/mobile/rewards/transactions?limit=${encodeURIComponent(String(limit))}`
  );
}

export function requestStudentWithdrawal(amount?: number) {
  return apiRequest<{ withdrawal: MobileRewards["withdrawals"][number] | null }>("/api/mobile/rewards/withdrawals", {
    method: "POST",
    body: amount === undefined ? {} : { amount }
  });
}

export function toPendingRegistration(result: Extract<AuthResult, { registrationRequired: true }>): PendingRegistration {
  return {
    ticket: result.ticket,
    authMethod: result.profile.walletAddress ? "wallet" : "google",
    profile: result.profile
  };
}
