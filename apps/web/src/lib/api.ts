import type {
  AdvertiserCampaignDto,
  AdvertiserCampaignPayload,
  AdvertiserDepositData,
  AdvertiserSubmissionDto,
  AdvertiserSubmissionReviewPayload,
  AuthResult,
  DevWithdrawalDto,
  DevWithdrawalSettlementPayload,
  PendingRegistration,
  PublicConfig,
  PublicUser,
  RegisterPayload
} from "./types";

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

export async function getCurrentUser() {
  const response = await fetch("/api/auth/me", {
    credentials: "include"
  });

  if (response.status === 401 || response.status === 403) {
    return null;
  }

  const payload = (await response.json()) as ApiEnvelope<{ user: PublicUser }>;

  if (!response.ok || !payload.success || !payload.data) {
    throw new Error(payload.error || "세션을 불러오지 못했습니다.");
  }

  return payload.data.user;
}

export function logout() {
  return apiRequest<{ ok: true }>("/api/auth/logout", {
    method: "POST"
  });
}

export function devLogin(role: "student" | "advertiser" = "student") {
  return apiRequest<{ user: PublicUser }>("/api/dev/login", {
    method: "POST",
    body: { role }
  });
}

export function resetDemoData() {
  return apiRequest<{ removed: number; advertiser: PublicUser; student: PublicUser }>("/api/dev/demo/reset", {
    method: "POST"
  });
}

export function verifyGoogleCredential(credential: string) {
  return apiRequest<AuthResult>("/api/auth/google/verify", {
    method: "POST",
    body: { credential }
  });
}

export function verifyGoogleAccessToken(accessToken: string) {
  return apiRequest<AuthResult>("/api/auth/google/oauth/verify", {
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
}) {
  return apiRequest<AuthResult>("/api/auth/wallet/verify", {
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

export function registerAccount(payload: RegisterPayload) {
  return apiRequest<{ user: PublicUser }>("/api/auth/register", {
    method: "POST",
    body: payload
  });
}

export function listAdvertiserCampaigns() {
  return apiRequest<{ campaigns: AdvertiserCampaignDto[] }>("/api/advertiser/campaigns");
}

export function createAdvertiserCampaign(payload: AdvertiserCampaignPayload) {
  return apiRequest<{ campaign: AdvertiserCampaignDto }>("/api/advertiser/campaigns", {
    method: "POST",
    body: payload
  });
}

export function updateAdvertiserCampaign(campaignId: string, payload: Partial<AdvertiserCampaignPayload>) {
  return apiRequest<{ campaign: AdvertiserCampaignDto }>(`/api/advertiser/campaigns/${encodeURIComponent(campaignId)}`, {
    method: "PATCH",
    body: payload
  });
}

export function listAdvertiserSubmissions() {
  return apiRequest<{ submissions: AdvertiserSubmissionDto[] }>("/api/advertiser/submissions");
}

export function reviewAdvertiserSubmission(submissionId: string, payload: AdvertiserSubmissionReviewPayload) {
  return apiRequest<{ submission: AdvertiserSubmissionDto }>(
    `/api/advertiser/submissions/${encodeURIComponent(submissionId)}`,
    {
      method: "PATCH",
      body: payload
    }
  );
}

export function getAdvertiserDeposits() {
  return apiRequest<AdvertiserDepositData>("/api/advertiser/deposits");
}

export function createAdvertiserDeposit(amount: string, txHash = "") {
  return apiRequest<AdvertiserDepositData & { deposit: AdvertiserDepositData["deposits"][number] | null }>(
    "/api/advertiser/deposits",
    {
      method: "POST",
      body: { amount, txHash }
    }
  );
}

export function listDevWithdrawals() {
  return apiRequest<{ withdrawals: DevWithdrawalDto[] }>("/api/dev/withdrawals");
}

export function createDevWithdrawalDemo(amount = "12") {
  return apiRequest<{ withdrawal: DevWithdrawalDto | null; created: boolean }>("/api/dev/withdrawals/demo", {
    method: "POST",
    body: { amount }
  });
}

export function settleDevWithdrawal(withdrawalId: string, payload: DevWithdrawalSettlementPayload) {
  return apiRequest<{ withdrawal: DevWithdrawalDto | null }>(`/api/dev/withdrawals/${encodeURIComponent(withdrawalId)}`, {
    method: "PATCH",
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
