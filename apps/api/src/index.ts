import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";

import {
  countUserIdentities,
  createUserWithIdentity,
  createWalletNonce,
  deleteWalletIdentityByAddress,
  deleteUserTestData,
  ensureGoogleIdentity,
  ensureWalletIdentity,
  findUserByEmail,
  findUserByEmailAndRole,
  findUserById,
  findUserByProvider,
  findUsersByEmail,
  findUserByWalletAddress,
  findWalletNonce,
  markWalletNonceUsed,
  touchIdentityLogin,
  type UserRow
} from "./lib/db";
import { hasSessionSecret, readPublicConfig, type Env } from "./lib/env";
import { verifyGoogleAccessToken, verifyGoogleIdToken } from "./lib/google";
import { signToken, verifyToken, type RegistrationPayload, type SessionPayload } from "./lib/token";
import { createWalletLoginMessage, normalizeWalletAddress, recoverWalletAddress } from "./lib/wallet";

const SESSION_COOKIE_NAME = "crc_session";
const DEV_STUDENT_WALLET_ADDRESS = normalizeWalletAddress("0xb1530000000000000000000000000000001996b5");
type AppContext = Context<{ Bindings: Env }>;
type UserRole = "student" | "advertiser";
type AuthSurfaceOptions = {
  requiredRole?: UserRole;
  registrationRole?: UserRole;
};
type RegisterBody = {
  ticket?: string;
  role?: string;
  name?: string;
  email?: string;
  phone?: string;
  companyName?: string;
};

function getDevUserProfile(role: UserRole) {
  return role === "advertiser"
    ? {
        googleSub: "dev-google-advertiser",
        name: "광운대학교",
        email: "dev.advertiser@campus-reward-chain.local",
        phone: "010-0000-0002",
        companyName: "광운대학교"
      }
    : {
        googleSub: "dev-google-student",
        name: "테스트 학생",
        email: "dev.student@campus-reward-chain.local",
        phone: "010-0000-0001",
        companyName: ""
      };
}
type ParticipationStatus = "joined" | "submitted" | "approved" | "rejected" | "rewarded";
type StudentMissionStatus = "available" | "active" | "submitted" | "approved" | "rejected";
type MissionCategory = "방문" | "SNS" | "설문";
type StudentMissionRow = {
  id: string;
  campaign_id: string;
  campaign_title: string;
  advertiser_name: string | null;
  advertiser_company: string | null;
  title: string;
  description: string;
  condition_text: string | null;
  verification_guide: string | null;
  steps_json: string | null;
  reward_amount: string;
  submission_type: "image" | "text" | "mixed";
  max_participants: number;
  current_participants: number;
  mission_status: "draft" | "active" | "paused" | "ended";
  campaign_status: AdvertiserCampaignStatus;
  start_date: string;
  end_date: string;
  participation_id: string | null;
  participation_status: ParticipationStatus | null;
  proof_text: string | null;
  proof_url: string | null;
  review_note: string | null;
  joined_at: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  rewarded_at: string | null;
  rejected_at: string | null;
  created_at: string;
  updated_at: string;
};
type RewardRow = {
  id: string;
  title: string;
  brand: string | null;
  reward_amount: string;
  participation_status: ParticipationStatus;
  updated_at: string;
};
type WithdrawalRow = {
  id: string;
  student_user_id: string;
  wallet_address: string;
  amount: string;
  status: "processing" | "sent" | "failed";
  tx_hash: string | null;
  explorer_url: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
};
type DevWithdrawalRow = WithdrawalRow & {
  student_name: string;
  student_email: string;
  student_phone: string | null;
};
type BalanceRow = {
  deposited_amount?: string;
  available_amount?: string;
  locked_amount?: string;
  reward_amount: string;
  withdrawable_amount: string;
};
type ChainTransactionRow = {
  id: string;
  type: "deposit" | "reward" | "withdraw";
  direction: "in" | "out";
  asset_symbol: string;
  amount: string;
  status: "pending" | "confirmed" | "failed";
  tx_hash: string | null;
  network: string;
  explorer_url: string | null;
  block_number: number | null;
  related_entity_type: string | null;
  related_entity_id: string | null;
  note: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
};
type AdvertiserCampaignStatus = "draft" | "active" | "paused" | "ended";
type AdvertiserMissionSubmissionType = "image" | "text" | "mixed";
type AdvertiserCampaignRow = {
  id: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string;
  budget_amount: string;
  reserved_amount: string;
  spent_amount: string;
  status: AdvertiserCampaignStatus;
  created_at: string;
  updated_at: string;
  submissions: number | string | null;
  participation_count: number | string | null;
  approved_count: number | string | null;
  mission_id: string | null;
  mission_title: string | null;
  mission_description: string | null;
  mission_condition_text: string | null;
  mission_verification_guide: string | null;
  mission_steps_json: string | null;
  mission_reward_amount: string | null;
  mission_submission_type: AdvertiserMissionSubmissionType | null;
  mission_max_participants: number | string | null;
};
type AdvertiserSubmissionRow = {
  id: string;
  status: ParticipationStatus;
  proof_text: string | null;
  proof_url: string | null;
  review_note: string | null;
  rejection_reason: string | null;
  joined_at: string;
  submitted_at: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  updated_at: string;
  mission_id: string;
  mission_title: string;
  mission_reward_amount: string;
  mission_submission_type: AdvertiserMissionSubmissionType;
  campaign_id: string;
  campaign_title: string;
  advertiser_user_id: string;
  student_user_id: string;
  student_name: string;
  student_email: string;
  student_phone: string;
};
type AdvertiserCampaignMissionInput = {
  title?: string;
  description?: string;
  conditionText?: string;
  verificationGuide?: string;
  steps?: string[] | string;
  reward?: string | number;
  submissionType?: string;
  maxParticipants?: number | string;
};
type AdvertiserCampaignInput = {
  title?: string;
  description?: string;
  status?: string;
  budget?: string;
  spent?: string;
  submissions?: number | string;
  startDate?: string;
  endDate?: string;
  mission?: AdvertiserCampaignMissionInput;
};
type AdvertiserSubmissionReviewInput = {
  status?: string;
  reviewNote?: string;
};
type WithdrawalSettlementInput = {
  status?: string;
  txHash?: string;
  explorerUrl?: string;
  note?: string;
  errorMessage?: string;
};
type AdvertiserDepositInput = {
  amount?: string | number;
  txHash?: string;
};
type JsonRpcEnvelope<T> = {
  result?: T;
  error?: {
    message?: string;
  };
};
type RpcTransactionReceipt = {
  status?: string;
  to?: string;
  blockNumber?: string;
  logs?: Array<{
    address?: string;
    topics?: string[];
    data?: string;
  }>;
};
type DepositVerificationResult = {
  status: ChainTransactionRow["status"];
  blockNumber: number | null;
  explorerUrl: string;
  note: string;
  errorMessage: string;
  confirmedAt: string | null;
};

const app = new Hono<{ Bindings: Env }>();

app.use(
  "/api/*",
  cors({
    origin: (origin, c) => {
      if (!origin) {
        return c.env.APP_BASE_URL || "*";
      }

      return origin;
    },
    credentials: true
  })
);

function success<T>(data: T) {
  return {
    success: true as const,
    data,
    error: null
  };
}

function failure(message: string) {
  return {
    success: false as const,
    data: null,
    error: message
  };
}

function requireText(value: unknown, label: string) {
  const text = String(value || "").trim();

  if (!text) {
    throw new Error(`${label}은(는) 필수입니다.`);
  }

  return text;
}

function getSessionSecret(env: Env) {
  return env.SESSION_SECRET || "change-this-before-production";
}

function requireDatabaseBinding(env: Env) {
  const database = (env as Partial<Env>).DB;

  if (!database) {
    throw new Error("Cloudflare D1 binding이 설정되지 않았습니다. wrangler.toml의 [[d1_databases]]를 확인해 주세요.");
  }

  return database;
}

function requireSessionSecret(env: Env) {
  if (!hasSessionSecret(env)) {
    throw new Error("SESSION_SECRET이 설정되지 않았습니다. apps/api/.dev.vars를 확인해 주세요.");
  }

  return getSessionSecret(env);
}

function isSecureRequest(c: AppContext) {
  return new URL(c.req.url).protocol === "https:";
}

function isLocalOrPrivateHost(hostname: string) {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
  );
}

function isLocalDevelopmentRequest(c: AppContext) {
  const requestHost = new URL(c.req.url).hostname;
  const appBaseHost = (() => {
    try {
      return new URL(c.env.APP_BASE_URL || "").hostname;
    } catch {
      return "";
    }
  })();

  return isLocalOrPrivateHost(requestHost) || isLocalOrPrivateHost(appBaseHost);
}

function toPublicUser(user: UserRow) {
  return {
    id: user.id,
    role: user.role,
    status: user.status,
    name: user.name,
    email: user.email,
    phone: user.phone || "",
    avatarUrl: user.avatar_url || "",
    companyName: user.company_name || "",
    banReason: user.ban_reason || "",
    bannedAt: user.banned_at || null,
    walletAddress: user.linked_wallet_address || "",
    updatedAt: user.updated_at,
    createdAt: user.created_at
  };
}

function toDevWithdrawalDto(withdrawal: DevWithdrawalRow) {
  return {
    id: withdrawal.id,
    student: {
      id: withdrawal.student_user_id,
      name: withdrawal.student_name,
      email: withdrawal.student_email,
      phone: withdrawal.student_phone || ""
    },
    walletAddress: withdrawal.wallet_address,
    amount: parseAmount(withdrawal.amount),
    status: withdrawal.status,
    txHash: withdrawal.tx_hash || "",
    explorerUrl: withdrawal.explorer_url || "",
    note: withdrawal.note || "",
    createdAt: withdrawal.created_at,
    updatedAt: withdrawal.updated_at
  };
}

async function setSessionCookie(c: AppContext, user: UserRow) {
  const token = await signToken(requireSessionSecret(c.env), {
    type: "session",
    sub: user.id,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7
  });

  setCookie(c, SESSION_COOKIE_NAME, token, {
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
    secure: isSecureRequest(c),
    maxAge: 60 * 60 * 24 * 7
  });
}

async function requireSessionUser(c: AppContext) {
  const token = getCookie(c, SESSION_COOKIE_NAME);

  if (!token) {
    throw new Error("로그인이 필요합니다.");
  }

  const payload = await verifyToken<SessionPayload>(requireSessionSecret(c.env), token);

  if (payload.type !== "session") {
    throw new Error("세션 토큰 형식이 올바르지 않습니다.");
  }

  const user = await findUserById(requireDatabaseBinding(c.env), payload.sub);

  if (!user) {
    throw new Error("사용자를 찾을 수 없습니다.");
  }

  if (user.status === "banned") {
    throw new Error(user.ban_reason || "이 계정은 현재 이용이 제한되어 있습니다.");
  }

  return user;
}

async function requireRoleSessionUser(c: AppContext, role: UserRole) {
  const user = await requireSessionUser(c);

  if (user.role !== role) {
    throw new Error(getRoleAccessMessage(role));
  }

  return user;
}

async function issueRegistrationTicket(env: Env, payload: Omit<RegistrationPayload, "type" | "exp">) {
  return signToken(requireSessionSecret(env), {
    ...payload,
    type: "register",
    exp: Math.floor(Date.now() / 1000) + 60 * 10
  });
}

function getRoleAccessMessage(role: UserRole) {
  return role === "student"
    ? "모바일 앱은 일반 사용자 계정으로만 이용할 수 있습니다."
    : "광고주 워크스페이스는 광고주 계정으로만 이용할 수 있습니다.";
}

function getGoogleIdentitySubject(role: UserRole, googleSub: string) {
  return `${role}:${googleSub}`;
}

function parseAmount(value: string | number | null | undefined) {
  const amount = Number(value || 0);
  return Number.isFinite(amount) ? amount : 0;
}

function formatAmount(value: number) {
  if (!Number.isFinite(value)) {
    return "0";
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
}

function parseCurrencyInput(value: string | number | null | undefined) {
  const rawValue = String(value ?? "").replace(/,/g, "");
  const amount = Number(rawValue.replace(/[^\d.]/g, ""));

  return formatAmount(Number.isFinite(amount) ? amount : 0);
}

function formatUsdcDisplay(value: string | number | null | undefined) {
  const amount = parseAmount(value);
  const formatted = Number.isInteger(amount)
    ? amount.toLocaleString("en-US")
    : amount.toLocaleString("en-US", { maximumFractionDigits: 6 });

  return `${formatted} USDC`;
}

function addAmount(left: string | number | null | undefined, right: string | number | null | undefined) {
  return formatAmount(parseAmount(left) + parseAmount(right));
}

function subtractAmount(left: string | number | null | undefined, right: string | number | null | undefined) {
  return formatAmount(Math.max(0, parseAmount(left) - parseAmount(right)));
}

function getCampaignReservedBudget(
  budget: string | number | null | undefined,
  spent: string | number | null | undefined,
  status: AdvertiserCampaignStatus
) {
  if (status === "paused" || status === "ended") {
    return "0";
  }

  return subtractAmount(budget, spent);
}

function assertCampaignBudgetIsValid(budget: string | number | null | undefined, spent: string | number | null | undefined) {
  if (parseAmount(budget) < parseAmount(spent)) {
    throw new Error("광고 예산은 이미 집행된 금액보다 작을 수 없습니다.");
  }
}

async function assertAdvertiserBudgetAvailable(db: D1Database, advertiserUserId: string, reserveDelta: number) {
  if (reserveDelta <= 0) {
    return;
  }

  const balance = await db
    .prepare(
      `
        SELECT available_amount, locked_amount, reward_amount, withdrawable_amount
        FROM balances
        WHERE user_id = ?
        LIMIT 1
      `
    )
    .bind(advertiserUserId)
    .first<BalanceRow>();
  const available = parseAmount(balance?.available_amount);

  if (available < reserveDelta) {
    throw new Error(
      `예치금이 부족합니다. 필요 ${formatUsdcDisplay(reserveDelta)}, 사용 가능 ${formatUsdcDisplay(available)}.`
    );
  }
}

function getAdvertiserBudgetBalanceStatement(
  db: D1Database,
  advertiserUserId: string,
  reserveDelta: number,
  updatedAt: string
) {
  if (reserveDelta > 0) {
    return db
      .prepare(
        `
          UPDATE balances
          SET available_amount = CAST(available_amount AS REAL) - ?,
              locked_amount = CAST(locked_amount AS REAL) + ?,
              updated_at = ?
          WHERE user_id = ?
        `
      )
      .bind(formatAmount(reserveDelta), formatAmount(reserveDelta), updatedAt, advertiserUserId);
  }

  if (reserveDelta < 0) {
    const releaseAmount = Math.abs(reserveDelta);

    return db
      .prepare(
        `
          UPDATE balances
          SET available_amount = CAST(available_amount AS REAL) + ?,
              locked_amount = MAX(CAST(locked_amount AS REAL) - ?, 0),
              updated_at = ?
          WHERE user_id = ?
        `
      )
      .bind(formatAmount(releaseAmount), formatAmount(releaseAmount), updatedAt, advertiserUserId);
  }

  return null;
}

function createLocalTxHash() {
  return `0x${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().replace(/-/g, "")}`;
}

function isTxHash(value: string) {
  return /^0x[a-fA-F0-9]{64}$/.test(value.trim());
}

function isEvmAddress(value: string | null | undefined) {
  return /^0x[a-fA-F0-9]{40}$/.test(String(value || "").trim());
}

function normalizeEvmAddress(value: string | null | undefined) {
  const normalized = String(value || "").trim();

  if (!isEvmAddress(normalized)) {
    return "";
  }

  return normalized.toLowerCase();
}

function getTokenDecimals(env: Env) {
  const tokenDecimals = Number(env.STABLE_TOKEN_DECIMALS || "6");

  return Number.isInteger(tokenDecimals) && tokenDecimals >= 0 ? tokenDecimals : 6;
}

function parseTokenUnits(value: string, decimals: number) {
  const normalized = value.replace(/,/g, "").trim();

  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    throw new Error("전송 금액을 숫자로 입력해 주세요.");
  }

  const [wholePart, fractionPart = ""] = normalized.split(".");

  if (fractionPart.length > decimals) {
    throw new Error(`소수점은 최대 ${decimals}자리까지 입력할 수 있습니다.`);
  }

  return BigInt(wholePart || "0") * (10n ** BigInt(decimals)) + BigInt((fractionPart + "0".repeat(decimals)).slice(0, decimals) || "0");
}

function getBlockExplorerTxUrl(env: Env, txHash: string) {
  const explorerUrl = String(env.BLOCK_EXPLORER_URL || "").replace(/\/$/, "");

  return explorerUrl ? `${explorerUrl}/tx/${txHash}` : "";
}

function getAddressTopic(address: string) {
  return `0x${normalizeEvmAddress(address).slice(2).padStart(64, "0")}`;
}

function parseHexBigInt(value: string | null | undefined) {
  try {
    return BigInt(value || "0x0");
  } catch {
    return 0n;
  }
}

async function callJsonRpc<T>(env: Env, method: string, params: unknown[]) {
  const rpcUrl = String(env.RPC_URL || "").trim();

  if (!rpcUrl) {
    throw new Error("RPC_URL이 설정되지 않았습니다.");
  }

  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: crypto.randomUUID(),
      method,
      params
    })
  });
  const payload = (await response.json()) as JsonRpcEnvelope<T>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message || "RPC 요청에 실패했습니다.");
  }

  return payload.result || null;
}

async function verifyDepositTransaction(env: Env, txHash: string, amountText: string, now: string): Promise<DepositVerificationResult> {
  const explorerUrl = getBlockExplorerTxUrl(env, txHash);
  const escrowAddress = normalizeEvmAddress(env.ESCROW_ADDRESS);
  const tokenAddress = normalizeEvmAddress(env.USDC_TOKEN_ADDRESS);

  if (!env.RPC_URL || !escrowAddress || !tokenAddress) {
    return {
      status: "pending",
      blockNumber: null,
      explorerUrl,
      note: "전송 해시 접수, RPC 검증 대기",
      errorMessage: "",
      confirmedAt: null
    };
  }

  let receipt: RpcTransactionReceipt | null = null;

  try {
    receipt = await callJsonRpc<RpcTransactionReceipt | null>(env, "eth_getTransactionReceipt", [txHash]);
  } catch (error) {
    return {
      status: "pending",
      blockNumber: null,
      explorerUrl,
      note: "RPC 검증 실패, 재시도 대기",
      errorMessage: error instanceof Error ? error.message : "RPC 검증에 실패했습니다.",
      confirmedAt: null
    };
  }

  if (!receipt) {
    return {
      status: "pending",
      blockNumber: null,
      explorerUrl,
      note: "체인 receipt 대기",
      errorMessage: "",
      confirmedAt: null
    };
  }

  const blockNumber = Number.parseInt(String(receipt.blockNumber || "0x0"), 16) || null;

  if (String(receipt.status || "").toLowerCase() !== "0x1") {
    return {
      status: "failed",
      blockNumber,
      explorerUrl,
      note: "체인 전송 실패",
      errorMessage: "트랜잭션이 실패 상태입니다.",
      confirmedAt: null
    };
  }

  if (normalizeEvmAddress(receipt.to) !== tokenAddress) {
    return {
      status: "failed",
      blockNumber,
      explorerUrl,
      note: "토큰 계약 불일치",
      errorMessage: "트랜잭션 대상이 설정된 토큰 계약과 다릅니다.",
      confirmedAt: null
    };
  }

  const transferTopic = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
  const escrowTopic = getAddressTopic(escrowAddress);
  const expectedAmount = parseTokenUnits(amountText, getTokenDecimals(env));
  const hasMatchingTransfer = (receipt.logs || []).some((log) => {
    const topics = log.topics || [];

    return normalizeEvmAddress(log.address) === tokenAddress
      && String(topics[0] || "").toLowerCase() === transferTopic
      && String(topics[2] || "").toLowerCase() === escrowTopic
      && parseHexBigInt(log.data) === expectedAmount;
  });

  if (!hasMatchingTransfer) {
    return {
      status: "failed",
      blockNumber,
      explorerUrl,
      note: "Escrow 입금 로그 불일치",
      errorMessage: "설정된 Escrow 주소와 금액에 맞는 Transfer 로그를 찾지 못했습니다.",
      confirmedAt: null
    };
  }

  return {
    status: "confirmed",
    blockNumber,
    explorerUrl,
    note: "체인 검증 완료",
    errorMessage: "",
    confirmedAt: now
  };
}

function parseIntegerInput(value: string | number | null | undefined) {
  const parsed = Number.parseInt(String(value ?? "0").replace(/[^\d]/g, ""), 10);

  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeCampaignStatus(value: string | null | undefined): AdvertiserCampaignStatus {
  if (value === "active" || value === "draft" || value === "paused" || value === "ended") {
    return value;
  }

  return "draft";
}

function normalizeMissionSubmissionType(value: string | null | undefined): AdvertiserMissionSubmissionType {
  if (value === "image" || value === "text" || value === "mixed") {
    return value;
  }

  return "mixed";
}

function normalizeMissionStepsInput(value: string[] | string | null | undefined, fallback: string[]) {
  const rawSteps = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value
          .split(/\r?\n/)
          .flatMap((line) => line.split("|"))
      : fallback;
  const steps = rawSteps.map((step) => String(step || "").trim()).filter(Boolean);

  return steps.length ? steps.slice(0, 6) : fallback;
}

function parseMissionStepsJson(value: string | null | undefined, fallback: string[]) {
  if (!value) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(value) as unknown;

    if (Array.isArray(parsed)) {
      return normalizeMissionStepsInput(parsed.map((step) => String(step)), fallback);
    }
  } catch {
    return normalizeMissionStepsInput(value, fallback);
  }

  return fallback;
}

function parsePositiveIntegerInput(value: string | number | null | undefined, fallback: number) {
  const parsed = parseIntegerInput(value);

  return parsed > 0 ? parsed : fallback;
}

function getDefaultCampaignDates() {
  const now = new Date();
  const end = new Date(now);

  end.setDate(end.getDate() + 30);

  return {
    startDate: now.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10)
  };
}

function toAdvertiserCampaign(row: AdvertiserCampaignRow) {
  const submissions = Number(row.submissions || 0);
  const participationCount = Number(row.participation_count || 0);
  const approvedCount = Number(row.approved_count || 0);
  const approvalRate =
    participationCount > 0
      ? `${Math.round((approvedCount / participationCount) * 100)}%`
      : submissions > 0
        ? "0%"
        : "-";

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: normalizeCampaignStatus(row.status),
    budget: formatUsdcDisplay(row.budget_amount),
    reserved: formatUsdcDisplay(row.reserved_amount),
    remainingBudget: formatUsdcDisplay(subtractAmount(row.budget_amount, row.spent_amount)),
    spent: formatUsdcDisplay(row.spent_amount),
    submissions,
    approvalRate,
    mission: {
      title: row.mission_title || row.title,
      description: row.mission_description || row.description,
      conditionText: row.mission_condition_text || row.mission_description || row.description,
      verificationGuide: row.mission_verification_guide || getMissionProof(normalizeMissionSubmissionType(row.mission_submission_type)),
      steps: parseMissionStepsJson(
        row.mission_steps_json,
        getMissionSteps({
          title: row.mission_title || row.title,
          submission_type: normalizeMissionSubmissionType(row.mission_submission_type)
        })
      ),
      reward: formatUsdcDisplay(row.mission_reward_amount || "0"),
      submissionType: normalizeMissionSubmissionType(row.mission_submission_type),
      maxParticipants: Number(row.mission_max_participants || 500)
    },
    startDate: row.start_date,
    endDate: row.end_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function toAdvertiserSubmission(row: AdvertiserSubmissionRow) {
  return {
    id: row.id,
    status: row.status,
    proofText: row.proof_text || "",
    proofUrl: row.proof_url || "",
    reviewNote: row.review_note || "",
    rejectionReason: row.rejection_reason || "",
    joinedAt: row.joined_at,
    submittedAt: row.submitted_at,
    approvedAt: row.approved_at,
    rejectedAt: row.rejected_at,
    updatedAt: row.updated_at,
    mission: {
      id: row.mission_id,
      title: row.mission_title,
      reward: formatUsdcDisplay(row.mission_reward_amount),
      submissionType: normalizeMissionSubmissionType(row.mission_submission_type)
    },
    campaign: {
      id: row.campaign_id,
      title: row.campaign_title
    },
    student: {
      id: row.student_user_id,
      name: row.student_name,
      email: row.student_email,
      phone: row.student_phone
    }
  };
}

function getAdvertiserMissionInput(
  body: AdvertiserCampaignInput,
  fallback: {
    campaignTitle: string;
    campaignDescription: string;
    missionTitle?: string | null;
    missionDescription?: string | null;
    missionConditionText?: string | null;
    missionVerificationGuide?: string | null;
    missionStepsJson?: string | null;
    missionReward?: string | null;
    missionSubmissionType?: string | null;
    missionMaxParticipants?: string | number | null;
  }
) {
  const missionBody = body.mission || {};
  const title = String(missionBody.title ?? fallback.missionTitle ?? fallback.campaignTitle).trim();
  const description = String(missionBody.description ?? fallback.missionDescription ?? fallback.campaignDescription).trim();
  const submissionType = normalizeMissionSubmissionType(String(missionBody.submissionType ?? fallback.missionSubmissionType ?? "mixed"));
  const defaultSteps = getMissionSteps({ title: title || fallback.campaignTitle, submission_type: submissionType });
  const fallbackSteps = parseMissionStepsJson(fallback.missionStepsJson, defaultSteps);
  const steps = normalizeMissionStepsInput(missionBody.steps, fallbackSteps);

  return {
    title: title || fallback.campaignTitle,
    description: description || fallback.campaignDescription || `${fallback.campaignTitle} 참여 조건을 확인하고 인증을 제출해 주세요.`,
    reward: parseCurrencyInput(missionBody.reward ?? fallback.missionReward ?? "0"),
    conditionText:
      String(missionBody.conditionText ?? fallback.missionConditionText ?? description).trim() ||
      description ||
      fallback.campaignDescription,
    verificationGuide:
      String(missionBody.verificationGuide ?? fallback.missionVerificationGuide ?? getMissionProof(submissionType)).trim() ||
      getMissionProof(submissionType),
    steps,
    submissionType,
    maxParticipants: parsePositiveIntegerInput(missionBody.maxParticipants ?? fallback.missionMaxParticipants ?? 500, 500)
  };
}

function getMissionCategory(row: Pick<StudentMissionRow, "title" | "campaign_title" | "submission_type">): MissionCategory {
  const text = `${row.title} ${row.campaign_title}`.toLowerCase();

  if (text.includes("sns") || row.submission_type === "mixed") {
    return "SNS";
  }

  if (text.includes("설문") || row.submission_type === "text") {
    return "설문";
  }

  return "방문";
}

function getMissionLocation(row: Pick<StudentMissionRow, "title" | "campaign_title" | "submission_type">) {
  const text = `${row.title} ${row.campaign_title}`;

  if (row.submission_type === "mixed" || text.includes("SNS") || text.includes("온라인")) {
    return "온라인 참여";
  }

  if (text.includes("푸드")) {
    return "학생회관";
  }

  if (text.includes("팝업")) {
    return "도서관 앞 부스";
  }

  return "광운대 정문 4분";
}

function getMissionDuration(submissionType: StudentMissionRow["submission_type"]) {
  if (submissionType === "text") {
    return "5분";
  }

  if (submissionType === "mixed") {
    return "8분";
  }

  return "12분";
}

function getMissionProof(submissionType: StudentMissionRow["submission_type"]) {
  if (submissionType === "text") {
    return "설문 완료 화면";
  }

  if (submissionType === "mixed") {
    return "게시물 링크";
  }

  return "영수증 또는 매장 사진";
}

function getMissionSteps(row: Pick<StudentMissionRow, "submission_type" | "title">) {
  if (row.submission_type === "text") {
    return ["프로모션 확인", "설문 응답", "완료 화면 제출"];
  }

  if (row.submission_type === "mixed") {
    return ["콘텐츠 확인", "SNS 리뷰 작성", "게시물 링크 제출"];
  }

  if (row.title.includes("팝업")) {
    return ["부스 방문", "QR 체크인", "짧은 후기 작성"];
  }

  return ["매장 방문", "지정 메뉴 주문", "사진 또는 영수증 제출"];
}

function getTodayDate() {
  return new Date().toISOString().slice(0, 10);
}

function isMissionOpen(row: Pick<StudentMissionRow, "mission_status" | "campaign_status" | "start_date" | "end_date" | "current_participants" | "max_participants">) {
  const today = getTodayDate();
  const startsOn = row.start_date || today;
  const endsOn = row.end_date || today;
  const maxParticipants = Number(row.max_participants || 0);
  const currentParticipants = Number(row.current_participants || 0);

  return (
    row.mission_status === "active" &&
    row.campaign_status === "active" &&
    startsOn <= today &&
    today <= endsOn &&
    maxParticipants > 0 &&
    currentParticipants < maxParticipants
  );
}

function getMissionUnavailableMessage(row: StudentMissionRow) {
  const today = getTodayDate();

  if (row.campaign_status !== "active" || row.mission_status !== "active") {
    return "현재 참여할 수 없는 미션입니다.";
  }

  if (row.start_date && row.start_date > today) {
    return "아직 시작되지 않은 미션입니다.";
  }

  if (row.end_date && row.end_date < today) {
    return "참여 기간이 종료된 미션입니다.";
  }

  if (Number(row.current_participants || 0) >= Number(row.max_participants || 0)) {
    return "참여 정원이 마감된 미션입니다.";
  }

  return "현재 참여할 수 없는 미션입니다.";
}

function getStudentMissionStatus(status: ParticipationStatus | null): StudentMissionStatus {
  if (!status) {
    return "available";
  }

  if (status === "joined") {
    return "active";
  }

  if (status === "submitted") {
    return "submitted";
  }

  if (status === "approved" || status === "rewarded") {
    return "approved";
  }

  return "rejected";
}

function toStudentMission(row: StudentMissionRow) {
  const defaultSteps = getMissionSteps(row);

  return {
    id: row.id,
    campaignId: row.campaign_id,
    category: getMissionCategory(row),
    title: row.title,
    brand: row.advertiser_company || row.advertiser_name || row.campaign_title,
    location: getMissionLocation(row),
    reward: parseAmount(row.reward_amount),
    deadline: row.end_date,
    duration: getMissionDuration(row.submission_type),
    capacity: Number(row.max_participants || 0),
    participants: Number(row.current_participants || 0),
    proof: row.verification_guide || getMissionProof(row.submission_type),
    description: row.condition_text || row.description,
    conditionText: row.condition_text || row.description,
    submissionType: row.submission_type,
    status: getStudentMissionStatus(row.participation_status),
    steps: parseMissionStepsJson(row.steps_json, defaultSteps),
    participation: row.participation_id
      ? {
          id: row.participation_id,
          status: row.participation_status,
          proofText: row.proof_text || "",
          proofUrl: row.proof_url || "",
          reviewNote: row.review_note || "",
          joinedAt: row.joined_at,
          submittedAt: row.submitted_at,
          approvedAt: row.approved_at,
          rewardedAt: row.rewarded_at,
          rejectedAt: row.rejected_at
        }
      : null,
    updatedAt: row.updated_at,
    createdAt: row.created_at
  };
}

async function getStudentMissionRows(db: D1Database, studentUserId: string) {
  const result = await db
    .prepare(
      `
        SELECT
          missions.id,
          missions.campaign_id,
          campaigns.title AS campaign_title,
          users.name AS advertiser_name,
          users.company_name AS advertiser_company,
          missions.title,
          missions.description,
          missions.condition_text,
          missions.verification_guide,
          missions.steps_json,
          missions.reward_amount,
          missions.submission_type,
          missions.max_participants,
          missions.current_participants,
          missions.status AS mission_status,
          campaigns.status AS campaign_status,
          campaigns.start_date,
          campaigns.end_date,
          participations.id AS participation_id,
          participations.status AS participation_status,
          participations.proof_text,
          participations.proof_url,
          participations.review_note,
          participations.joined_at,
          participations.submitted_at,
          participations.approved_at,
          participations.rewarded_at,
          participations.rejected_at,
          missions.created_at,
          missions.updated_at
        FROM missions
        JOIN campaigns ON campaigns.id = missions.campaign_id
        JOIN users ON users.id = missions.advertiser_user_id
        LEFT JOIN participations
          ON participations.mission_id = missions.id
          AND participations.student_user_id = ?
        ORDER BY
          CASE WHEN participations.id IS NULL THEN 0 ELSE 1 END,
          missions.created_at DESC
      `
    )
    .bind(studentUserId)
    .all<StudentMissionRow>();

  return (result.results || []).filter((row) => Boolean(row.participation_id) || isMissionOpen(row));
}

async function getStudentMissionRow(db: D1Database, studentUserId: string, missionId: string) {
  const row = await db
    .prepare(
      `
        SELECT
          missions.id,
          missions.campaign_id,
          campaigns.title AS campaign_title,
          users.name AS advertiser_name,
          users.company_name AS advertiser_company,
          missions.title,
          missions.description,
          missions.condition_text,
          missions.verification_guide,
          missions.steps_json,
          missions.reward_amount,
          missions.submission_type,
          missions.max_participants,
          missions.current_participants,
          missions.status AS mission_status,
          campaigns.status AS campaign_status,
          campaigns.start_date,
          campaigns.end_date,
          participations.id AS participation_id,
          participations.status AS participation_status,
          participations.proof_text,
          participations.proof_url,
          participations.review_note,
          participations.joined_at,
          participations.submitted_at,
          participations.approved_at,
          participations.rewarded_at,
          participations.rejected_at,
          missions.created_at,
          missions.updated_at
        FROM missions
        JOIN campaigns ON campaigns.id = missions.campaign_id
        JOIN users ON users.id = missions.advertiser_user_id
        LEFT JOIN participations
          ON participations.mission_id = missions.id
          AND participations.student_user_id = ?
        WHERE missions.id = ?
        LIMIT 1
      `
    )
    .bind(studentUserId, missionId)
    .first<StudentMissionRow>();

  return row || null;
}

function toMobileTransaction(row: ChainTransactionRow) {
  return {
    id: row.id,
    type: row.type,
    direction: row.direction,
    assetSymbol: row.asset_symbol,
    amount: parseAmount(row.amount),
    status: row.status,
    txHash: row.tx_hash || "",
    network: row.network,
    explorerUrl: row.explorer_url || "",
    blockNumber: row.block_number,
    relatedEntityType: row.related_entity_type || "",
    relatedEntityId: row.related_entity_id || "",
    note: row.note || "",
    errorMessage: row.error_message || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    confirmedAt: row.confirmed_at
  };
}

async function getMobileTransactions(db: D1Database, userId: string, limit = 20) {
  const normalizedLimit = Math.min(100, Math.max(1, Math.floor(limit)));
  const result = await db
    .prepare(
      `
        SELECT *
        FROM chain_transactions
        WHERE user_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `
    )
    .bind(userId, normalizedLimit)
    .all<ChainTransactionRow>();

  return (result.results || []).map(toMobileTransaction);
}

function getEscrowPreviewAddress(env: Env) {
  const escrowAddress = env.ESCROW_ADDRESS?.trim();

  if (escrowAddress) {
    return escrowAddress;
  }

  return `Escrow-${env.CHAIN_NAME || "sepolia"}-Preview`;
}

function toAdvertiserDeposit(row: ChainTransactionRow, walletAddress: string) {
  return {
    id: row.id,
    amount: formatUsdcDisplay(row.amount),
    rawAmount: parseAmount(row.amount),
    status: row.status,
    walletAddress,
    txHash: row.tx_hash || "",
    network: row.network || "",
    explorerUrl: row.explorer_url || "",
    note: row.note || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    confirmedAt: row.confirmed_at
  };
}

function toAdvertiserDepositSummary(balance: BalanceRow | null | undefined) {
  const deposited = parseAmount(balance?.deposited_amount);
  const available = parseAmount(balance?.available_amount);
  const locked = parseAmount(balance?.locked_amount);

  return {
    deposited,
    available,
    locked,
    depositedDisplay: formatUsdcDisplay(deposited),
    availableDisplay: formatUsdcDisplay(available),
    lockedDisplay: formatUsdcDisplay(locked)
  };
}

async function syncPendingAdvertiserDeposits(db: D1Database, user: UserRow, env: Env) {
  const now = new Date().toISOString();
  const pendingResult = await db
    .prepare(
      `
        SELECT *
        FROM chain_transactions
        WHERE user_id = ?
          AND type = 'deposit'
          AND status = 'pending'
          AND tx_hash IS NOT NULL
        ORDER BY created_at ASC
        LIMIT 20
      `
    )
    .bind(user.id)
    .all<ChainTransactionRow>();

  for (const transaction of pendingResult.results || []) {
    const txHash = transaction.tx_hash || "";

    if (!isTxHash(txHash)) {
      continue;
    }

    const verification = await verifyDepositTransaction(env, txHash, transaction.amount, now);

    if (verification.status === "pending") {
      await db
        .prepare(
          `
            UPDATE chain_transactions
            SET note = ?,
                explorer_url = ?,
                error_message = ?,
                updated_at = ?
            WHERE id = ?
              AND status = 'pending'
          `
        )
        .bind(verification.note, verification.explorerUrl, verification.errorMessage, now, transaction.id)
        .run();
      continue;
    }

    const updateTransaction = db
      .prepare(
        `
          UPDATE chain_transactions
          SET status = ?,
              explorer_url = ?,
              block_number = ?,
              note = ?,
              error_message = ?,
              updated_at = ?,
              confirmed_at = ?
          WHERE id = ?
            AND status = 'pending'
        `
      )
      .bind(
        verification.status,
        verification.explorerUrl,
        verification.blockNumber,
        verification.note,
        verification.errorMessage,
        now,
        verification.confirmedAt,
        transaction.id
      );

    if (verification.status !== "confirmed") {
      await updateTransaction.run();
      continue;
    }

    await db.batch([
      db
        .prepare(
          `
            INSERT INTO balances (
              user_id, deposited_amount, available_amount, locked_amount,
              reward_amount, withdrawable_amount, updated_at
            ) VALUES (?, ?, ?, '0', '0', '0', ?)
            ON CONFLICT(user_id) DO UPDATE SET
              deposited_amount = CAST(balances.deposited_amount AS REAL) + CAST(excluded.deposited_amount AS REAL),
              available_amount = CAST(balances.available_amount AS REAL) + CAST(excluded.available_amount AS REAL),
              updated_at = excluded.updated_at
          `
        )
        .bind(user.id, transaction.amount, transaction.amount, now),
      updateTransaction
    ]);
  }
}

async function getAdvertiserDepositData(db: D1Database, user: UserRow, env: Env) {
  await syncPendingAdvertiserDeposits(db, user, env);

  const balance = await db
    .prepare(
      `
        SELECT
          deposited_amount,
          available_amount,
          locked_amount,
          reward_amount,
          withdrawable_amount
        FROM balances
        WHERE user_id = ?
        LIMIT 1
      `
    )
    .bind(user.id)
    .first<BalanceRow>();
  const depositsResult = await db
    .prepare(
      `
        SELECT *
        FROM chain_transactions
        WHERE user_id = ?
          AND type = 'deposit'
        ORDER BY created_at DESC
        LIMIT 30
      `
    )
    .bind(user.id)
    .all<ChainTransactionRow>();

  return {
    summary: toAdvertiserDepositSummary(balance),
    walletAddress: user.linked_wallet_address || "",
    escrowAddress: getEscrowPreviewAddress(env),
    deposits: (depositsResult.results || []).map((deposit) => toAdvertiserDeposit(deposit, user.linked_wallet_address || ""))
  };
}

async function getAdvertiserCampaignRows(db: D1Database, advertiserUserId: string) {
  const result = await db
    .prepare(
      `
        SELECT
          campaigns.*,
          (
            SELECT missions.id
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_id,
          (
            SELECT missions.title
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_title,
          (
            SELECT missions.description
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_description,
          (
            SELECT missions.condition_text
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_condition_text,
          (
            SELECT missions.verification_guide
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_verification_guide,
          (
            SELECT missions.steps_json
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_steps_json,
          (
            SELECT missions.reward_amount
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_reward_amount,
          (
            SELECT missions.submission_type
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_submission_type,
          (
            SELECT missions.max_participants
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_max_participants,
          COALESCE((
            SELECT SUM(missions.current_participants)
            FROM missions
            WHERE missions.campaign_id = campaigns.id
          ), 0) AS submissions,
          (
            SELECT COUNT(*)
            FROM participations
            JOIN missions ON missions.id = participations.mission_id
            WHERE missions.campaign_id = campaigns.id
          ) AS participation_count,
          (
            SELECT COUNT(*)
            FROM participations
            JOIN missions ON missions.id = participations.mission_id
            WHERE missions.campaign_id = campaigns.id
              AND participations.status IN ('approved', 'rewarded')
          ) AS approved_count
        FROM campaigns
        WHERE campaigns.advertiser_user_id = ?
        ORDER BY campaigns.created_at DESC
      `
    )
    .bind(advertiserUserId)
    .all<AdvertiserCampaignRow>();

  return result.results || [];
}

async function getAdvertiserCampaignRow(db: D1Database, advertiserUserId: string, campaignId: string) {
  const rows = await db
    .prepare(
      `
        SELECT
          campaigns.*,
          (
            SELECT missions.id
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_id,
          (
            SELECT missions.title
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_title,
          (
            SELECT missions.description
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_description,
          (
            SELECT missions.condition_text
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_condition_text,
          (
            SELECT missions.verification_guide
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_verification_guide,
          (
            SELECT missions.steps_json
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_steps_json,
          (
            SELECT missions.reward_amount
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_reward_amount,
          (
            SELECT missions.submission_type
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_submission_type,
          (
            SELECT missions.max_participants
            FROM missions
            WHERE missions.campaign_id = campaigns.id
            ORDER BY missions.created_at ASC
            LIMIT 1
          ) AS mission_max_participants,
          COALESCE((
            SELECT SUM(missions.current_participants)
            FROM missions
            WHERE missions.campaign_id = campaigns.id
          ), 0) AS submissions,
          (
            SELECT COUNT(*)
            FROM participations
            JOIN missions ON missions.id = participations.mission_id
            WHERE missions.campaign_id = campaigns.id
          ) AS participation_count,
          (
            SELECT COUNT(*)
            FROM participations
            JOIN missions ON missions.id = participations.mission_id
            WHERE missions.campaign_id = campaigns.id
              AND participations.status IN ('approved', 'rewarded')
          ) AS approved_count
        FROM campaigns
        WHERE campaigns.advertiser_user_id = ?
          AND campaigns.id = ?
        LIMIT 1
      `
    )
    .bind(advertiserUserId, campaignId)
    .all<AdvertiserCampaignRow>();

  return rows.results?.[0] || null;
}

async function getAdvertiserSubmissionRows(db: D1Database, advertiserUserId: string) {
  const result = await db
    .prepare(
      `
        SELECT
          participations.id,
          participations.status,
          participations.proof_text,
          participations.proof_url,
          participations.review_note,
          participations.rejection_reason,
          participations.joined_at,
          participations.submitted_at,
          participations.approved_at,
          participations.rejected_at,
          participations.updated_at,
          missions.id AS mission_id,
          missions.title AS mission_title,
          missions.reward_amount AS mission_reward_amount,
          missions.submission_type AS mission_submission_type,
          campaigns.id AS campaign_id,
          campaigns.title AS campaign_title,
          campaigns.advertiser_user_id,
          users.id AS student_user_id,
          users.name AS student_name,
          users.email AS student_email,
          users.phone AS student_phone
        FROM participations
        JOIN missions ON missions.id = participations.mission_id
        JOIN campaigns ON campaigns.id = missions.campaign_id
        JOIN users ON users.id = participations.student_user_id
        WHERE campaigns.advertiser_user_id = ?
          AND participations.status != 'joined'
        ORDER BY
          CASE participations.status
            WHEN 'submitted' THEN 0
            WHEN 'rejected' THEN 1
            WHEN 'approved' THEN 2
            WHEN 'rewarded' THEN 3
            ELSE 4
          END,
          COALESCE(participations.submitted_at, participations.updated_at) DESC
      `
    )
    .bind(advertiserUserId)
    .all<AdvertiserSubmissionRow>();

  return result.results || [];
}

async function getAdvertiserSubmissionRow(db: D1Database, advertiserUserId: string, participationId: string) {
  const row = await db
    .prepare(
      `
        SELECT
          participations.id,
          participations.status,
          participations.proof_text,
          participations.proof_url,
          participations.review_note,
          participations.rejection_reason,
          participations.joined_at,
          participations.submitted_at,
          participations.approved_at,
          participations.rejected_at,
          participations.updated_at,
          missions.id AS mission_id,
          missions.title AS mission_title,
          missions.reward_amount AS mission_reward_amount,
          missions.submission_type AS mission_submission_type,
          campaigns.id AS campaign_id,
          campaigns.title AS campaign_title,
          campaigns.advertiser_user_id,
          users.id AS student_user_id,
          users.name AS student_name,
          users.email AS student_email,
          users.phone AS student_phone
        FROM participations
        JOIN missions ON missions.id = participations.mission_id
        JOIN campaigns ON campaigns.id = missions.campaign_id
        JOIN users ON users.id = participations.student_user_id
        WHERE campaigns.advertiser_user_id = ?
          AND participations.id = ?
        LIMIT 1
      `
    )
    .bind(advertiserUserId, participationId)
    .first<AdvertiserSubmissionRow>();

  return row || null;
}

async function settleSubmissionReward(db: D1Database, submission: AdvertiserSubmissionRow, now: string, reviewNote: string) {
  const existingRewardTransaction = await db
    .prepare(
      `
        SELECT id
        FROM chain_transactions
        WHERE type = 'reward'
          AND related_entity_type = 'participation'
          AND related_entity_id = ?
        LIMIT 1
      `
    )
    .bind(submission.id)
    .first<{ id: string }>();
  const rewardAmount = formatAmount(parseAmount(submission.mission_reward_amount));
  const transactionId = existingRewardTransaction?.id || crypto.randomUUID();
  const participationStatus = "rewarded";

  if (existingRewardTransaction) {
    await db
      .prepare(
        `
          UPDATE participations
          SET status = ?,
              review_note = ?,
              rejection_reason = '',
              approved_at = COALESCE(approved_at, ?),
              rewarded_at = COALESCE(rewarded_at, ?),
              rejected_at = NULL,
              updated_at = ?
          WHERE id = ?
        `
      )
      .bind(participationStatus, reviewNote, now, now, now, submission.id)
      .run();

    return {
      amount: rewardAmount,
      transactionId,
      credited: false
    };
  }

  const campaignBudget = await db
    .prepare(
      `
        SELECT advertiser_user_id, reserved_amount, spent_amount
        FROM campaigns
        WHERE id = ?
        LIMIT 1
      `
    )
    .bind(submission.campaign_id)
    .first<{ advertiser_user_id: string; reserved_amount: string; spent_amount: string }>();

  if (!campaignBudget) {
    throw new Error("광고 예산 정보를 찾을 수 없습니다.");
  }

  if (parseAmount(campaignBudget.reserved_amount) < parseAmount(rewardAmount)) {
    throw new Error(
      `예약 예산이 부족합니다. 필요 ${formatUsdcDisplay(rewardAmount)}, 예약 ${formatUsdcDisplay(campaignBudget.reserved_amount)}.`
    );
  }

  const nextSpentAmount = addAmount(campaignBudget.spent_amount, rewardAmount);
  const nextReservedAmount = subtractAmount(campaignBudget.reserved_amount, rewardAmount);

  await db.batch([
    db
      .prepare(
        `
          UPDATE participations
          SET status = ?,
              review_note = ?,
              rejection_reason = '',
              approved_at = ?,
              rewarded_at = ?,
              rejected_at = NULL,
              updated_at = ?
          WHERE id = ?
        `
      )
      .bind(participationStatus, reviewNote, now, now, now, submission.id),
    db
      .prepare(
        `
          INSERT INTO balances (
            user_id, deposited_amount, available_amount, locked_amount,
            reward_amount, withdrawable_amount, updated_at
          ) VALUES (?, '0', '0', '0', ?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET
            reward_amount = CAST(balances.reward_amount AS REAL) + CAST(excluded.reward_amount AS REAL),
            withdrawable_amount = CAST(balances.withdrawable_amount AS REAL) + CAST(excluded.withdrawable_amount AS REAL),
            updated_at = excluded.updated_at
        `
      )
      .bind(
        submission.student_user_id,
        rewardAmount,
        rewardAmount,
        now
      ),
    db
      .prepare(
        `
          INSERT INTO chain_transactions (
            id, user_id, type, direction, asset_symbol, amount, status,
            tx_hash, network, explorer_url, block_number,
            related_entity_type, related_entity_id, note, error_message,
            created_at, updated_at, confirmed_at
          ) VALUES (?, ?, 'reward', 'in', 'USDC', ?, 'confirmed', NULL, 'offchain-local', '', NULL, 'participation', ?, ?, '', ?, ?, ?)
        `
      )
      .bind(
        transactionId,
        submission.student_user_id,
        rewardAmount,
        submission.id,
        `${submission.campaign_title} / ${submission.mission_title} 보상 지급`,
        now,
        now,
        now
      ),
    db
      .prepare(
        `
          UPDATE campaigns
          SET spent_amount = ?,
              reserved_amount = ?,
              updated_at = ?
          WHERE id = ?
        `
      )
      .bind(nextSpentAmount, nextReservedAmount, now, submission.campaign_id),
    db
      .prepare(
        `
          UPDATE balances
          SET locked_amount = MAX(CAST(locked_amount AS REAL) - ?, 0),
              updated_at = ?
          WHERE user_id = ?
        `
      )
      .bind(rewardAmount, now, campaignBudget.advertiser_user_id)
  ]);

  return {
    amount: rewardAmount,
    transactionId,
    credited: true
  };
}

async function upsertCampaignMissionMetric(
  db: D1Database,
  campaignId: string,
  advertiserUserId: string,
  input: {
    title: string;
    description: string;
    mission: {
      title: string;
      description: string;
      conditionText: string;
      verificationGuide: string;
      steps: string[];
      reward: string;
      submissionType: AdvertiserMissionSubmissionType;
      maxParticipants: number;
    };
    status: AdvertiserCampaignStatus;
    reservedBudget: string;
    submissions: number;
    updatedAt: string;
  }
) {
  const existingMission = await db
    .prepare("SELECT id FROM missions WHERE campaign_id = ? ORDER BY created_at ASC LIMIT 1")
    .bind(campaignId)
    .first<{ id: string }>();

  if (existingMission) {
    await db
      .prepare(
        `
          UPDATE missions
          SET title = ?,
              description = ?,
              condition_text = ?,
              verification_guide = ?,
              steps_json = ?,
              reward_amount = ?,
              submission_type = ?,
              max_participants = ?,
              reserved_budget_amount = ?,
              status = ?,
              current_participants = ?,
              updated_at = ?
          WHERE campaign_id = ?
        `
      )
      .bind(
        input.mission.title,
        input.mission.description,
        input.mission.conditionText || input.mission.description,
        input.mission.verificationGuide || getMissionProof(input.mission.submissionType),
        JSON.stringify(input.mission.steps),
        input.mission.reward,
        input.mission.submissionType,
        input.mission.maxParticipants,
        input.reservedBudget,
        input.status,
        input.submissions,
        input.updatedAt,
        campaignId
      )
      .run();
    return;
  }

  await db
    .prepare(
      `
        INSERT INTO missions (
          id, campaign_id, advertiser_user_id, title, description, condition_text,
          verification_guide, steps_json, reward_amount,
          submission_type, max_participants, current_participants, reserved_budget_amount,
          status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
    )
    .bind(
      crypto.randomUUID(),
      campaignId,
      advertiserUserId,
      input.mission.title,
      input.mission.description,
      input.mission.conditionText || input.mission.description,
      input.mission.verificationGuide || getMissionProof(input.mission.submissionType),
      JSON.stringify(input.mission.steps),
      input.mission.reward,
      input.mission.submissionType,
      input.mission.maxParticipants,
      input.submissions,
      input.reservedBudget,
      input.status,
      input.updatedAt,
      input.updatedAt
    )
    .run();
}

async function repairLocalAdvertiserDemoBudget(db: D1Database, advertiserUserId: string, now: string) {
  const campaignsResult = await db
    .prepare(
      `
        SELECT id, budget_amount, reserved_amount, spent_amount, status
        FROM campaigns
        WHERE advertiser_user_id = ?
      `
    )
    .bind(advertiserUserId)
    .all<Pick<AdvertiserCampaignRow, "id" | "budget_amount" | "reserved_amount" | "spent_amount" | "status">>();
  const statements: D1PreparedStatement[] = [];
  let reservedTotal = 0;

  for (const campaign of campaignsResult.results || []) {
    const status = normalizeCampaignStatus(campaign.status);
    const reservedBudget = getCampaignReservedBudget(campaign.budget_amount, campaign.spent_amount, status);

    reservedTotal += parseAmount(reservedBudget);

    if (formatAmount(parseAmount(campaign.reserved_amount)) !== reservedBudget) {
      statements.push(
        db
          .prepare(
            `
              UPDATE campaigns
              SET reserved_amount = ?,
                  updated_at = ?
              WHERE id = ?
                AND advertiser_user_id = ?
            `
          )
          .bind(reservedBudget, now, campaign.id, advertiserUserId),
        db
          .prepare(
            `
              UPDATE missions
              SET reserved_budget_amount = ?,
                  status = ?,
                  updated_at = ?
              WHERE campaign_id = ?
                AND advertiser_user_id = ?
            `
          )
          .bind(reservedBudget, status, now, campaign.id, advertiserUserId)
      );
    }
  }

  const existingBalance = await db
    .prepare(
      `
        SELECT deposited_amount, reward_amount, withdrawable_amount
        FROM balances
        WHERE user_id = ?
        LIMIT 1
      `
    )
    .bind(advertiserUserId)
    .first<BalanceRow>();
  const depositedAmount = formatAmount(Math.max(12500, parseAmount(existingBalance?.deposited_amount), reservedTotal));
  const lockedAmount = formatAmount(reservedTotal);
  const availableAmount = subtractAmount(depositedAmount, lockedAmount);

  statements.push(
    db
      .prepare(
        `
          INSERT INTO balances (
            user_id, deposited_amount, available_amount, locked_amount,
            reward_amount, withdrawable_amount, updated_at
          ) VALUES (?, ?, ?, ?, '0', '0', ?)
          ON CONFLICT(user_id) DO UPDATE SET
            deposited_amount = excluded.deposited_amount,
            available_amount = excluded.available_amount,
            locked_amount = excluded.locked_amount,
            reward_amount = balances.reward_amount,
            withdrawable_amount = balances.withdrawable_amount,
            updated_at = excluded.updated_at
        `
      )
      .bind(advertiserUserId, depositedAmount, availableAmount, lockedAmount, now)
  );

  if (statements.length > 0) {
    await db.batch(statements);
  }
}

async function ensureDevRoleUser(db: D1Database, role: UserRole, now: string) {
  const profile = getDevUserProfile(role);
  let user = await findUserByProvider(db, "google", profile.googleSub);

  if (!user) {
    user = await findUserByEmailAndRole(db, profile.email, role);
  }

  if (!user) {
    const userId = crypto.randomUUID();

    await createUserWithIdentity(db, {
      id: userId,
      role,
      name: profile.name,
      email: profile.email,
      phone: profile.phone,
      avatarUrl: "",
      companyName: profile.companyName,
      googleSub: profile.googleSub,
      walletAddress: role === "student" ? DEV_STUDENT_WALLET_ADDRESS : undefined,
      createdAt: now
    });

    user = await findUserById(db, userId);
  }

  if (!user) {
    throw new Error("개발용 사용자를 불러오지 못했습니다.");
  }

  await ensureGoogleIdentity(db, user.id, profile.googleSub, profile.email, now);

  if (role === "student") {
    await deleteWalletIdentityByAddress(db, DEV_STUDENT_WALLET_ADDRESS);
    await ensureWalletIdentity(db, user.id, DEV_STUDENT_WALLET_ADDRESS, now);
    user = await findUserById(db, user.id);
  }

  if (!user) {
    throw new Error("개발용 사용자를 불러오지 못했습니다.");
  }

  return user;
}

async function seedAdvertiserDemoCampaignsIfMissing(c: AppContext, advertiserUserId: string) {
  if (!isLocalDevelopmentRequest(c)) {
    return;
  }

  const db = requireDatabaseBinding(c.env);
  const now = new Date().toISOString();
  const countRow = await db
    .prepare("SELECT COUNT(*) AS count FROM campaigns WHERE advertiser_user_id = ?")
    .bind(advertiserUserId)
    .first<{ count: number | string }>();

  if (Number(countRow?.count || 0) > 0) {
    await repairLocalAdvertiserDemoBudget(db, advertiserUserId, now);
    return;
  }

  const { startDate, endDate } = getDefaultCampaignDates();
  const seedCampaigns = [
    {
      title: "봄 시즌 로컬 카페 체험 광고",
      description: "광운대 주변 로컬 카페 방문 체험 광고입니다.",
      budget: "3000",
      spent: "1240",
      status: "active" as const,
      submissions: 84,
      mission: {
        reward: "8",
        submissionType: "image" as const,
        maxParticipants: 500
      }
    },
    {
      title: "캠퍼스 푸드 프로모션",
      description: "학생식당과 캠퍼스 푸드 프로모션 참여 광고입니다.",
      budget: "2200",
      spent: "980",
      status: "active" as const,
      submissions: 59,
      mission: {
        reward: "5",
        submissionType: "text" as const,
        maxParticipants: 400
      }
    },
    {
      title: "브랜드 SNS 미션형 광고",
      description: "SNS 리뷰와 링크 인증을 받는 브랜드 광고입니다.",
      budget: "1800",
      spent: "1720",
      status: "ended" as const,
      submissions: 131,
      mission: {
        reward: "12",
        submissionType: "mixed" as const,
        maxParticipants: 300
      }
    },
    {
      title: "신규 제품 바이럴 광고",
      description: "신규 제품 바이럴 참여를 대기 중인 광고입니다.",
      budget: "4500",
      spent: "0",
      status: "draft" as const,
      submissions: 0,
      mission: {
        reward: "10",
        submissionType: "mixed" as const,
        maxParticipants: 600
      }
    }
  ];

  for (const seedCampaign of seedCampaigns) {
    const campaignId = crypto.randomUUID();
    const reservedBudget = getCampaignReservedBudget(seedCampaign.budget, seedCampaign.spent, seedCampaign.status);

    await db
      .prepare(
        `
          INSERT INTO campaigns (
            id, advertiser_user_id, title, description, start_date, end_date,
            budget_amount, reserved_amount, spent_amount, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `
      )
      .bind(
        campaignId,
        advertiserUserId,
        seedCampaign.title,
        seedCampaign.description,
        startDate,
        endDate,
        seedCampaign.budget,
        reservedBudget,
        seedCampaign.spent,
        seedCampaign.status,
        now,
        now
      )
      .run();

    await upsertCampaignMissionMetric(db, campaignId, advertiserUserId, {
      title: seedCampaign.title,
      description: seedCampaign.description,
      mission: {
        title: seedCampaign.title,
        description: seedCampaign.description,
        conditionText: seedCampaign.description,
        verificationGuide: getMissionProof(seedCampaign.mission.submissionType),
        steps: getMissionSteps({ title: seedCampaign.title, submission_type: seedCampaign.mission.submissionType }),
        reward: seedCampaign.mission.reward,
        submissionType: seedCampaign.mission.submissionType,
        maxParticipants: seedCampaign.mission.maxParticipants
      },
      status: seedCampaign.status,
      reservedBudget,
      submissions: seedCampaign.submissions,
      updatedAt: now
    });
  }

  await repairLocalAdvertiserDemoBudget(db, advertiserUserId, now);
}

async function completeGoogleSignIn(c: AppContext, profile: {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  avatarUrl: string;
}, options: AuthSurfaceOptions = {}) {
  if (!profile.emailVerified) {
    return c.json(failure("Google 계정의 이메일 검증이 필요합니다."), 403);
  }

  const database = requireDatabaseBinding(c.env);
  const role = options.registrationRole || options.requiredRole || "advertiser";
  const googleSubject = getGoogleIdentitySubject(role, profile.sub);
  let user = await findUserByProvider(database, "google", googleSubject);

  if (!user) {
    const matchedByEmail = await findUserByEmailAndRole(database, profile.email, role);

    if (matchedByEmail) {
      if (options.requiredRole && matchedByEmail.role !== options.requiredRole) {
        return c.json(failure(getRoleAccessMessage(options.requiredRole)), 403);
      }

      await ensureGoogleIdentity(
        database,
        matchedByEmail.id,
        googleSubject,
        profile.email,
        new Date().toISOString()
      );
      user = matchedByEmail;
    }
  }

  if (!user) {
    const ticket = await issueRegistrationTicket(c.env, {
      authMethod: "google",
      requiredRole: options.registrationRole,
      googleSub: profile.sub,
      email: profile.email,
      name: profile.name,
      avatarUrl: profile.avatarUrl
    });

    return c.json(
      success({
        registrationRequired: true,
        ticket,
        profile
      })
    );
  }

  if (user.status === "banned") {
    return c.json(failure(user.ban_reason || "이 계정은 현재 이용이 제한되어 있습니다."), 403);
  }

  if (options.requiredRole && user.role !== options.requiredRole) {
    return c.json(failure(getRoleAccessMessage(options.requiredRole)), 403);
  }

  await touchIdentityLogin(database, "google", googleSubject, new Date().toISOString());
  await setSessionCookie(c, user);

  return c.json(
    success({
      registrationRequired: false,
      user: toPublicUser(user)
    })
  );
}

async function completeWalletSignIn(c: AppContext, input: {
  walletAddress: string;
  nonce: string;
  signature: string;
}, options: AuthSurfaceOptions = {}) {
  const { walletAddress, nonce, signature } = input;
  const database = requireDatabaseBinding(c.env);
  const nonceRow = await findWalletNonce(database, walletAddress, nonce);

  if (!nonceRow) {
    return c.json(failure("유효한 nonce를 찾지 못했습니다."), 401);
  }

  if (new Date(nonceRow.expires_at).getTime() <= Date.now()) {
    return c.json(failure("nonce가 만료되었습니다."), 401);
  }

  const recovered = recoverWalletAddress(nonceRow.message, signature);

  if (recovered !== walletAddress) {
    return c.json(failure("서명한 지갑 주소가 요청한 주소와 다릅니다."), 401);
  }

  await markWalletNonceUsed(database, nonceRow.id, new Date().toISOString());
  const user = await findUserByWalletAddress(database, walletAddress);

  if (!user) {
    const ticket = await issueRegistrationTicket(c.env, {
      authMethod: "wallet",
      requiredRole: options.registrationRole,
      walletAddress
    });

    return c.json(
      success({
        registrationRequired: true,
        ticket,
        profile: {
          walletAddress
        }
      })
    );
  }

  if (user.status === "banned") {
    return c.json(failure(user.ban_reason || "이 계정은 현재 이용이 제한되어 있습니다."), 403);
  }

  if (options.requiredRole && user.role !== options.requiredRole) {
    return c.json(failure(getRoleAccessMessage(options.requiredRole)), 403);
  }

  await touchIdentityLogin(database, "wallet", walletAddress, new Date().toISOString());
  await setSessionCookie(c, user);

  return c.json(
    success({
      registrationRequired: false,
      user: toPublicUser(user)
    })
  );
}

async function completeRegistration(c: AppContext, body: RegisterBody, options: { forceRole?: UserRole } = {}) {
  const role = options.forceRole || requireText(body.role, "역할");

  if (!["student", "advertiser"].includes(role)) {
    return c.json(failure("공개 가입은 일반 사용자 또는 광고주만 가능합니다."), 403);
  }

  const typedRole = role as UserRole;
  const ticket = requireText(body.ticket, "가입 티켓");
  const payload = await verifyToken<RegistrationPayload>(requireSessionSecret(c.env), ticket);

  if (payload.type !== "register") {
    return c.json(failure("가입 티켓 형식이 올바르지 않습니다."), 400);
  }

  if (payload.requiredRole && role !== payload.requiredRole) {
    return c.json(failure(getRoleAccessMessage(payload.requiredRole)), 403);
  }

  const name = requireText(body.name || payload.name, "이름");
  const phone = requireText(body.phone, "전화번호");
  const email =
    payload.authMethod === "google"
      ? requireText(payload.email, "Google 이메일")
      : requireText(body.email, "이메일").toLowerCase();
  const database = requireDatabaseBinding(c.env);
  const existing = await findUserByEmailAndRole(database, email, typedRole);

  if (existing) {
    return c.json(failure("이미 사용 중인 이메일입니다."), 409);
  }

  const userId = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  await createUserWithIdentity(database, {
    id: userId,
    role: typedRole,
    name,
    email,
    phone,
    avatarUrl: payload.avatarUrl || "",
    companyName: role === "advertiser" ? requireText(body.companyName, "회사명") : "",
    googleSub:
      payload.authMethod === "google"
        ? getGoogleIdentitySubject(typedRole, requireText(payload.googleSub, "Google 계정"))
        : undefined,
    walletAddress:
      payload.authMethod === "wallet"
        ? normalizeWalletAddress(requireText(payload.walletAddress, "지갑 주소"))
        : undefined,
    createdAt
  });

  const user = await findUserById(database, userId);

  if (!user) {
    return c.json(failure("가입 후 사용자를 불러오지 못했습니다."), 500);
  }

  await setSessionCookie(c, user);

  return c.json(success({ user: toPublicUser(user) }));
}

app.get("/api/health", (c) => {
  return c.json(
    success({
      status: "ok",
      timestamp: new Date().toISOString()
    })
  );
});

app.get("/api/config", (c) => {
  return c.json(success(readPublicConfig(c.env)));
});

app.get("/api/auth/me", async (c) => {
  try {
    const user = await requireSessionUser(c);

    if (user.role !== "advertiser") {
      return c.json(failure(getRoleAccessMessage("advertiser")), 403);
    }

    return c.json(success({ user: toPublicUser(user) }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "세션 확인에 실패했습니다."), 401);
  }
});

app.get("/api/mobile/auth/me", async (c) => {
  try {
    const user = await requireSessionUser(c);

    if (user.role !== "student") {
      return c.json(failure(getRoleAccessMessage("student")), 403);
    }

    return c.json(success({ user: toPublicUser(user) }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "세션 확인에 실패했습니다."), 401);
  }
});

app.get("/api/advertiser/campaigns", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "advertiser");
    const database = requireDatabaseBinding(c.env);

    await seedAdvertiserDemoCampaignsIfMissing(c, user.id);

    const campaigns = (await getAdvertiserCampaignRows(database, user.id)).map(toAdvertiserCampaign);

    return c.json(success({ campaigns }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "광고 목록을 불러오지 못했습니다."), 401);
  }
});

app.post("/api/advertiser/campaigns", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "advertiser");
    const body = (await c.req.json<AdvertiserCampaignInput>().catch(() => ({}))) as Partial<AdvertiserCampaignInput>;
    const database = requireDatabaseBinding(c.env);
    const now = new Date().toISOString();
    const defaultDates = getDefaultCampaignDates();
    const campaignId = crypto.randomUUID();
    const title = requireText(body.title, "광고명");
    const description = String(body.description || `${title} 캠페인`).trim();
    const status = normalizeCampaignStatus(body.status);
    const submissions = parseIntegerInput(body.submissions);
    const budget = parseCurrencyInput(body.budget);
    const spent = parseCurrencyInput(body.spent);
    const reservedBudget = getCampaignReservedBudget(budget, spent, status);
    const mission = getAdvertiserMissionInput(body, {
      campaignTitle: title,
      campaignDescription: description || `${title} 캠페인`
    });
    const reserveDelta = parseAmount(reservedBudget);
    const balanceStatement = getAdvertiserBudgetBalanceStatement(database, user.id, reserveDelta, now);

    assertCampaignBudgetIsValid(budget, spent);
    await assertAdvertiserBudgetAvailable(database, user.id, reserveDelta);
    await database.batch([
      database
        .prepare(
          `
            INSERT INTO campaigns (
              id, advertiser_user_id, title, description, start_date, end_date,
              budget_amount, reserved_amount, spent_amount, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `
        )
        .bind(
          campaignId,
          user.id,
          title,
          description,
          String(body.startDate || defaultDates.startDate),
          String(body.endDate || defaultDates.endDate),
          budget,
          reservedBudget,
          spent,
          status,
          now,
          now
        ),
      ...(balanceStatement ? [balanceStatement] : [])
    ]);

    await upsertCampaignMissionMetric(database, campaignId, user.id, {
      title,
      description,
      mission,
      status,
      reservedBudget,
      submissions,
      updatedAt: now
    });

    const row = await getAdvertiserCampaignRow(database, user.id, campaignId);

    if (!row) {
      return c.json(failure("생성한 광고를 불러오지 못했습니다."), 500);
    }

    return c.json(success({ campaign: toAdvertiserCampaign(row) }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "광고 생성에 실패했습니다."), 400);
  }
});

app.patch("/api/advertiser/campaigns/:campaignId", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "advertiser");
    const campaignId = requireText(c.req.param("campaignId"), "광고");
    const body = (await c.req.json<AdvertiserCampaignInput>().catch(() => ({}))) as Partial<AdvertiserCampaignInput>;
    const database = requireDatabaseBinding(c.env);
    const existing = await getAdvertiserCampaignRow(database, user.id, campaignId);

    if (!existing) {
      return c.json(failure("광고를 찾을 수 없습니다."), 404);
    }

    const now = new Date().toISOString();
    const title = body.title === undefined ? existing.title : requireText(body.title, "광고명");
    const description = body.description === undefined ? existing.description : String(body.description || "").trim();
    const status = body.status === undefined ? normalizeCampaignStatus(existing.status) : normalizeCampaignStatus(body.status);
    const budget = body.budget === undefined ? existing.budget_amount : parseCurrencyInput(body.budget);
    const spent = body.spent === undefined ? existing.spent_amount : parseCurrencyInput(body.spent);
    const shouldRecalculateReservation =
      body.budget !== undefined || body.spent !== undefined || body.status !== undefined || parseAmount(existing.reserved_amount) > 0;
    const reservedBudget = shouldRecalculateReservation
      ? getCampaignReservedBudget(budget, spent, status)
      : existing.reserved_amount;
    const reserveDelta = parseAmount(reservedBudget) - parseAmount(existing.reserved_amount);
    const submissions = body.submissions === undefined ? Number(existing.submissions || 0) : parseIntegerInput(body.submissions);
    const mission = getAdvertiserMissionInput(body, {
      campaignTitle: title,
      campaignDescription: description || `${title} 캠페인`,
      missionTitle: existing.mission_title,
      missionDescription: existing.mission_description,
      missionConditionText: existing.mission_condition_text,
      missionVerificationGuide: existing.mission_verification_guide,
      missionStepsJson: existing.mission_steps_json,
      missionReward: existing.mission_reward_amount,
      missionSubmissionType: existing.mission_submission_type,
      missionMaxParticipants: existing.mission_max_participants
    });
    const balanceStatement = getAdvertiserBudgetBalanceStatement(database, user.id, reserveDelta, now);

    assertCampaignBudgetIsValid(budget, spent);
    await assertAdvertiserBudgetAvailable(database, user.id, reserveDelta);
    await database.batch([
      database
        .prepare(
          `
            UPDATE campaigns
            SET title = ?,
                description = ?,
                start_date = ?,
                end_date = ?,
                budget_amount = ?,
                reserved_amount = ?,
                spent_amount = ?,
                status = ?,
                updated_at = ?
            WHERE id = ?
              AND advertiser_user_id = ?
          `
        )
        .bind(
          title,
          description || `${title} 캠페인`,
          String(body.startDate || existing.start_date),
          String(body.endDate || existing.end_date),
          budget,
          reservedBudget,
          spent,
          status,
          now,
          campaignId,
          user.id
        ),
      ...(balanceStatement ? [balanceStatement] : [])
    ]);

    await upsertCampaignMissionMetric(database, campaignId, user.id, {
      title,
      description: description || `${title} 캠페인`,
      mission,
      status,
      reservedBudget,
      submissions,
      updatedAt: now
    });

    const row = await getAdvertiserCampaignRow(database, user.id, campaignId);

    if (!row) {
      return c.json(failure("수정한 광고를 불러오지 못했습니다."), 500);
    }

    return c.json(success({ campaign: toAdvertiserCampaign(row) }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "광고 수정에 실패했습니다."), 400);
  }
});

app.get("/api/advertiser/deposits", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "advertiser");
    const data = await getAdvertiserDepositData(requireDatabaseBinding(c.env), user, c.env);

    return c.json(success(data));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "예치 정보를 불러오지 못했습니다."), 401);
  }
});

app.post("/api/advertiser/deposits", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "advertiser");

    if (!user.linked_wallet_address) {
      return c.json(failure("예치하려면 먼저 광고주 지갑을 연결해 주세요."), 409);
    }

    const body = (await c.req.json<AdvertiserDepositInput>().catch(() => ({}))) as Partial<AdvertiserDepositInput>;
    const amount = parseAmount(parseCurrencyInput(body.amount));

    if (amount <= 0) {
      return c.json(failure("예치 금액을 입력해 주세요."), 400);
    }

    const database = requireDatabaseBinding(c.env);
    const now = new Date().toISOString();
    const amountText = formatAmount(amount);
    const transactionId = crypto.randomUUID();
    const submittedTxHash = String(body.txHash || "").trim();

    if (submittedTxHash && !isTxHash(submittedTxHash)) {
      return c.json(failure("트랜잭션 해시 형식이 올바르지 않습니다."), 400);
    }

    if (submittedTxHash) {
      const duplicate = await database
        .prepare(
          `
            SELECT id
            FROM chain_transactions
            WHERE tx_hash = ?
            LIMIT 1
          `
        )
        .bind(submittedTxHash)
        .first<{ id: string }>();

      if (duplicate) {
        return c.json(failure("이미 등록된 트랜잭션 해시입니다."), 409);
      }
    }

    const txHash = submittedTxHash || createLocalTxHash();
    const localPreviewDeposit = !submittedTxHash;
    const verification: DepositVerificationResult = localPreviewDeposit
      ? {
          status: "confirmed",
          blockNumber: null,
          explorerUrl: "",
          note: "로컬 프리뷰 예치",
          errorMessage: "",
          confirmedAt: now
        }
      : await verifyDepositTransaction(c.env, txHash, amountText, now);
    const insertTransaction = database
      .prepare(
        `
          INSERT INTO chain_transactions (
            id, user_id, type, direction, asset_symbol, amount, status,
            tx_hash, network, explorer_url, block_number,
            related_entity_type, related_entity_id, note, error_message,
            created_at, updated_at, confirmed_at
          ) VALUES (?, ?, 'deposit', 'in', ?, ?, ?, ?, ?, ?, ?, 'deposit', ?, ?, ?, ?, ?, ?)
        `
      )
      .bind(
        transactionId,
        user.id,
        c.env.STABLE_TOKEN_SYMBOL || "USDC",
        amountText,
        verification.status,
        txHash,
        localPreviewDeposit ? "offchain-local" : c.env.CHAIN_NAME || "sepolia",
        verification.explorerUrl,
        verification.blockNumber,
        transactionId,
        verification.note,
        verification.errorMessage,
        now,
        now,
        verification.confirmedAt
      );

    if (verification.status === "confirmed") {
      await database.batch([
        database
          .prepare(
            `
              INSERT INTO balances (
                user_id, deposited_amount, available_amount, locked_amount,
                reward_amount, withdrawable_amount, updated_at
              ) VALUES (?, ?, ?, '0', '0', '0', ?)
              ON CONFLICT(user_id) DO UPDATE SET
                deposited_amount = CAST(balances.deposited_amount AS REAL) + CAST(excluded.deposited_amount AS REAL),
                available_amount = CAST(balances.available_amount AS REAL) + CAST(excluded.available_amount AS REAL),
                updated_at = excluded.updated_at
            `
          )
          .bind(user.id, amountText, amountText, now),
        insertTransaction
      ]);
    } else {
      await insertTransaction.run();
    }

    const data = await getAdvertiserDepositData(database, user, c.env);
    const deposit = data.deposits.find((item) => item.id === transactionId) || null;

    return c.json(success({ ...data, deposit }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "예치 처리에 실패했습니다."), 400);
  }
});

app.get("/api/advertiser/submissions", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "advertiser");
    const database = requireDatabaseBinding(c.env);
    const submissions = (await getAdvertiserSubmissionRows(database, user.id)).map(toAdvertiserSubmission);

    return c.json(success({ submissions }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "제출 검수 목록을 불러오지 못했습니다."), 401);
  }
});

app.patch("/api/advertiser/submissions/:participationId", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "advertiser");
    const participationId = requireText(c.req.param("participationId"), "제출 건");
    const body = (await c.req.json<AdvertiserSubmissionReviewInput>().catch(() => ({}))) as Partial<AdvertiserSubmissionReviewInput>;
    const nextStatus = String(body.status || "").trim();
    const reviewNote = String(body.reviewNote || "").trim();
    const database = requireDatabaseBinding(c.env);
    const existing = await getAdvertiserSubmissionRow(database, user.id, participationId);

    if (!existing) {
      return c.json(failure("제출 건을 찾을 수 없습니다."), 404);
    }

    if (existing.status === "joined") {
      return c.json(failure("아직 제출되지 않은 참여 건입니다."), 409);
    }

    if (existing.status === "rewarded") {
      return c.json(failure("이미 보상 지급 처리된 제출 건은 변경할 수 없습니다."), 409);
    }

    if (nextStatus !== "approved" && nextStatus !== "rejected") {
      return c.json(failure("승인 또는 반려 상태만 선택할 수 있습니다."), 400);
    }

    const now = new Date().toISOString();

    if (nextStatus === "approved") {
      await settleSubmissionReward(database, existing, now, reviewNote || "승인 및 보상 지급 완료");
    } else {
      await database
        .prepare(
          `
            UPDATE participations
            SET status = 'rejected',
                review_note = ?,
                rejection_reason = ?,
                rejected_at = ?,
                approved_at = NULL,
                updated_at = ?
            WHERE id = ?
          `
        )
        .bind(reviewNote || "미션 조건을 다시 확인해 주세요.", reviewNote || "미션 조건을 다시 확인해 주세요.", now, now, participationId)
        .run();
    }

    const nextRow = await getAdvertiserSubmissionRow(database, user.id, participationId);

    if (!nextRow) {
      return c.json(failure("검수 결과를 불러오지 못했습니다."), 500);
    }

    return c.json(success({ submission: toAdvertiserSubmission(nextRow) }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "제출 검수 처리에 실패했습니다."), 400);
  }
});

app.post("/api/auth/logout", async (c) => {
  deleteCookie(c, SESSION_COOKIE_NAME, {
    path: "/"
  });

  return c.json(success({ ok: true }));
});

app.post("/api/mobile/auth/logout", async (c) => {
  deleteCookie(c, SESSION_COOKIE_NAME, {
    path: "/"
  });

  return c.json(success({ ok: true }));
});

app.get("/api/mobile/missions", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "student");
    const query = String(c.req.query("query") || "").trim().toLowerCase();
    const category = String(c.req.query("category") || "전체").trim();
    const status = String(c.req.query("status") || "").trim();
    const rows = await getStudentMissionRows(requireDatabaseBinding(c.env), user.id);
    const missions = rows.map(toStudentMission).filter((mission) => {
      const matchesCategory = category === "전체" || !category || mission.category === category;
      const matchesStatus = !status || mission.status === status;
      const matchesQuery =
        !query ||
        `${mission.title} ${mission.brand} ${mission.location} ${mission.description} ${mission.proof} ${mission.steps.join(" ")}`
          .toLowerCase()
          .includes(query);

      return matchesCategory && matchesStatus && matchesQuery;
    });

    return c.json(
      success({
        missions,
        filters: {
          categories: ["전체", "방문", "SNS", "설문"],
          statuses: ["available", "active", "submitted", "approved", "rejected"]
        }
      })
    );
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "미션 목록을 불러오지 못했습니다."), 401);
  }
});

app.get("/api/mobile/missions/recommended", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "student");
    const rows = await getStudentMissionRows(requireDatabaseBinding(c.env), user.id);
    const missions = rows
      .map(toStudentMission)
      .filter((mission) => mission.status === "available")
      .sort((left, right) => right.participants / right.capacity - left.participants / left.capacity)
      .slice(0, 3);

    return c.json(success({ missions }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "추천 미션을 불러오지 못했습니다."), 401);
  }
});

app.get("/api/mobile/missions/:missionId", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "student");
    const missionId = requireText(c.req.param("missionId"), "미션");
    const row = await getStudentMissionRow(requireDatabaseBinding(c.env), user.id, missionId);

    if (!row || (!row.participation_id && !isMissionOpen(row))) {
      return c.json(failure("미션을 찾을 수 없습니다."), 404);
    }

    return c.json(success({ mission: toStudentMission(row) }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "미션 상세를 불러오지 못했습니다."), 401);
  }
});

app.post("/api/mobile/missions/:missionId/join", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "student");
    const missionId = requireText(c.req.param("missionId"), "미션");
    const database = requireDatabaseBinding(c.env);
    const row = await getStudentMissionRow(database, user.id, missionId);

    if (!row) {
      return c.json(failure("미션을 찾을 수 없습니다."), 404);
    }

    if (row.participation_id) {
      return c.json(success({ mission: toStudentMission(row) }));
    }

    if (!isMissionOpen(row)) {
      return c.json(failure(getMissionUnavailableMessage(row)), 409);
    }

    const now = new Date().toISOString();

    await database.batch([
      database
        .prepare(
          `
            INSERT INTO participations (
              id, mission_id, student_user_id, status,
              proof_text, proof_url, review_note, rejection_reason,
              joined_at, submitted_at, approved_at, rewarded_at, rejected_at,
              created_at, updated_at
            ) VALUES (?, ?, ?, 'joined', '', '', '', '', ?, NULL, NULL, NULL, NULL, ?, ?)
          `
        )
        .bind(crypto.randomUUID(), missionId, user.id, now, now, now),
      database
        .prepare(
          `
            UPDATE missions
            SET current_participants = current_participants + 1,
                updated_at = ?
            WHERE id = ?
          `
        )
        .bind(now, missionId)
    ]);

    const nextRow = await getStudentMissionRow(database, user.id, missionId);

    return c.json(success({ mission: nextRow ? toStudentMission(nextRow) : toStudentMission(row) }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "미션 참여에 실패했습니다."), 400);
  }
});

app.post("/api/mobile/missions/:missionId/submit", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "student");
    const missionId = requireText(c.req.param("missionId"), "미션");
    const body = (await c.req.json<{ proofText?: string; proofUrl?: string }>().catch(() => ({}))) as {
      proofText?: string;
      proofUrl?: string;
    };
    const proofText = requireText(body.proofText || body.proofUrl, "인증 내용");
    const proofUrl = String(body.proofUrl || "").trim();
    const database = requireDatabaseBinding(c.env);
    const row = await getStudentMissionRow(database, user.id, missionId);

    if (!row || !row.participation_id) {
      return c.json(failure("먼저 미션에 참여해 주세요."), 409);
    }

    if (!["joined", "rejected"].includes(row.participation_status || "")) {
      return c.json(failure("이미 제출되었거나 완료된 미션입니다."), 409);
    }

    const now = new Date().toISOString();

    await database
      .prepare(
        `
          UPDATE participations
          SET status = 'submitted',
              proof_text = ?,
              proof_url = ?,
              submitted_at = ?,
              rejection_reason = '',
              updated_at = ?
          WHERE id = ?
        `
      )
      .bind(proofText, proofUrl, now, now, row.participation_id)
      .run();

    const nextRow = await getStudentMissionRow(database, user.id, missionId);

    return c.json(success({ mission: nextRow ? toStudentMission(nextRow) : toStudentMission(row) }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "인증 제출에 실패했습니다."), 400);
  }
});

app.get("/api/mobile/rewards", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "student");
    const database = requireDatabaseBinding(c.env);
    const rewardsResult = await database
      .prepare(
        `
          SELECT
            participations.id,
            missions.title,
            users.company_name AS brand,
            missions.reward_amount,
            participations.status AS participation_status,
            participations.updated_at
          FROM participations
          JOIN missions ON missions.id = participations.mission_id
          JOIN users ON users.id = missions.advertiser_user_id
          WHERE participations.student_user_id = ?
            AND participations.status != 'joined'
          ORDER BY participations.updated_at DESC
        `
      )
      .bind(user.id)
      .all<RewardRow>();
    const withdrawalsResult = await database
      .prepare(
        `
          SELECT *
          FROM withdrawals
          WHERE student_user_id = ?
          ORDER BY created_at DESC
        `
      )
      .bind(user.id)
      .all<WithdrawalRow>();
    const balance = await database
      .prepare(
        `
          SELECT reward_amount, withdrawable_amount
          FROM balances
          WHERE user_id = ?
          LIMIT 1
        `
      )
      .bind(user.id)
      .first<BalanceRow>();
    const rewards = (rewardsResult.results || []).map((reward) => ({
      id: reward.id,
      title: reward.title,
      brand: reward.brand || "K-AD 파트너",
      amount: parseAmount(reward.reward_amount),
      status: getStudentMissionStatus(reward.participation_status),
      updatedAt: reward.updated_at
    }));
    const withdrawals = (withdrawalsResult.results || []).map((withdrawal) => ({
      id: withdrawal.id,
      walletAddress: withdrawal.wallet_address,
      amount: parseAmount(withdrawal.amount),
      status: withdrawal.status,
      txHash: withdrawal.tx_hash || "",
      explorerUrl: withdrawal.explorer_url || "",
      note: withdrawal.note || "",
      createdAt: withdrawal.created_at,
      updatedAt: withdrawal.updated_at
    }));
    const transactions = await getMobileTransactions(database, user.id);
    const approvedFromRewards = rewards
      .filter((reward) => reward.status === "approved")
      .reduce((sum, reward) => sum + reward.amount, 0);
    const pending = rewards
      .filter((reward) => reward.status === "submitted")
      .reduce((sum, reward) => sum + reward.amount, 0);
    const withdrawn = withdrawals
      .filter((withdrawal) => withdrawal.status !== "failed")
      .reduce((sum, withdrawal) => sum + withdrawal.amount, 0);
    const balanceRewardAmount = balance ? parseAmount(balance.reward_amount) : 0;
    const approved = Math.max(balanceRewardAmount, approvedFromRewards);
    const computedWithdrawable = Math.max(0, approvedFromRewards - withdrawn);
    const withdrawable =
      balance && balanceRewardAmount >= approvedFromRewards
        ? parseAmount(balance.withdrawable_amount)
        : computedWithdrawable;

    return c.json(
      success({
        summary: {
          totalEarned: approved,
          approved,
          pending,
          withdrawn,
          withdrawable
        },
        walletAddress: user.linked_wallet_address || "",
        rewards,
        withdrawals,
        transactions
      })
    );
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "보상 내역을 불러오지 못했습니다."), 401);
  }
});

app.get("/api/mobile/rewards/transactions", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "student");
    const limit = parsePositiveIntegerInput(c.req.query("limit"), 50);
    const transactions = await getMobileTransactions(requireDatabaseBinding(c.env), user.id, limit);

    return c.json(success({ transactions }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "거래 내역을 불러오지 못했습니다."), 401);
  }
});

app.post("/api/mobile/rewards/withdrawals", async (c) => {
  try {
    const user = await requireRoleSessionUser(c, "student");

    if (!user.linked_wallet_address) {
      return c.json(failure("출금하려면 먼저 지갑을 연결해 주세요."), 409);
    }

    const body = (await c.req.json<{ amount?: number | string }>().catch(() => ({}))) as {
      amount?: number | string;
    };
    const database = requireDatabaseBinding(c.env);
    const processingWithdrawal = await database
      .prepare(
        `
          SELECT id
          FROM withdrawals
          WHERE student_user_id = ?
            AND status = 'processing'
          LIMIT 1
        `
      )
      .bind(user.id)
      .first<{ id: string }>();

    if (processingWithdrawal) {
      return c.json(failure("이미 처리중인 출금 요청이 있습니다."), 409);
    }

    const rewardsResult = await database
      .prepare(
        `
          SELECT missions.reward_amount, participations.status AS participation_status
          FROM participations
          JOIN missions ON missions.id = participations.mission_id
          WHERE participations.student_user_id = ?
            AND participations.status IN ('approved', 'rewarded')
        `
      )
      .bind(user.id)
      .all<{ reward_amount: string; participation_status: ParticipationStatus }>();
    const withdrawalsResult = await database
      .prepare(
        `
          SELECT amount, status
          FROM withdrawals
          WHERE student_user_id = ?
            AND status != 'failed'
        `
      )
      .bind(user.id)
      .all<{ amount: string; status: string }>();
    const balance = await database
      .prepare(
        `
          SELECT reward_amount, withdrawable_amount
          FROM balances
          WHERE user_id = ?
          LIMIT 1
        `
      )
      .bind(user.id)
      .first<BalanceRow>();
    const approved = (rewardsResult.results || []).reduce((sum, reward) => sum + parseAmount(reward.reward_amount), 0);
    const withdrawn = (withdrawalsResult.results || []).reduce((sum, withdrawal) => sum + parseAmount(withdrawal.amount), 0);
    const balanceRewardAmount = balance ? parseAmount(balance.reward_amount) : 0;
    const currentRewardAmount = Math.max(balanceRewardAmount, approved);
    const computedWithdrawable = Math.max(0, approved - withdrawn);
    const withdrawable =
      balance && balanceRewardAmount >= approved
        ? parseAmount(balance.withdrawable_amount)
        : computedWithdrawable;
    const requestedAmount = body.amount === undefined || body.amount === "" ? withdrawable : parseAmount(body.amount);

    if (requestedAmount <= 0) {
      return c.json(failure("출금 가능한 보상이 없습니다."), 409);
    }

    if (requestedAmount > withdrawable) {
      return c.json(failure("출금 요청 금액이 출금 가능 금액보다 큽니다."), 409);
    }

    const now = new Date().toISOString();
    const withdrawalId = crypto.randomUUID();
    const transactionId = crypto.randomUUID();
    const nextWithdrawable = subtractAmount(withdrawable, requestedAmount);
    const normalizedRewardAmount = formatAmount(Math.max(currentRewardAmount, approved));

    await database.batch([
      database
        .prepare(
          `
            INSERT INTO withdrawals (
              id, student_user_id, wallet_address, amount,
              status, tx_hash, explorer_url, note,
              created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'processing', NULL, NULL, '학생 모바일 출금 요청', ?, ?)
          `
        )
        .bind(withdrawalId, user.id, user.linked_wallet_address, formatAmount(requestedAmount), now, now),
      database
        .prepare(
          `
            INSERT INTO balances (
              user_id, deposited_amount, available_amount, locked_amount,
              reward_amount, withdrawable_amount, updated_at
            ) VALUES (?, '0', '0', '0', ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
              reward_amount = CASE
                WHEN CAST(balances.reward_amount AS REAL) < CAST(excluded.reward_amount AS REAL)
                  THEN excluded.reward_amount
                ELSE balances.reward_amount
              END,
              withdrawable_amount = excluded.withdrawable_amount,
              updated_at = excluded.updated_at
          `
        )
        .bind(user.id, normalizedRewardAmount, nextWithdrawable, now),
      database
        .prepare(
          `
            INSERT INTO chain_transactions (
              id, user_id, type, direction, asset_symbol, amount, status,
              tx_hash, network, explorer_url, block_number,
              related_entity_type, related_entity_id, note, error_message,
              created_at, updated_at, confirmed_at
            ) VALUES (?, ?, 'withdraw', 'out', 'USDC', ?, 'pending', NULL, 'offchain-local', '', NULL, 'withdrawal', ?, '학생 모바일 출금 요청', '', ?, ?, NULL)
          `
        )
        .bind(transactionId, user.id, formatAmount(requestedAmount), withdrawalId, now, now)
    ]);

    const withdrawal = await database
      .prepare("SELECT * FROM withdrawals WHERE id = ?")
      .bind(withdrawalId)
      .first<WithdrawalRow>();

    return c.json(
      success({
        withdrawal: withdrawal
          ? {
              id: withdrawal.id,
              walletAddress: withdrawal.wallet_address,
              amount: parseAmount(withdrawal.amount),
              status: withdrawal.status,
              txHash: withdrawal.tx_hash || "",
              explorerUrl: withdrawal.explorer_url || "",
              note: withdrawal.note || "",
              createdAt: withdrawal.created_at,
              updatedAt: withdrawal.updated_at
            }
          : null
      })
    );
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "출금 요청에 실패했습니다."), 400);
  }
});

app.get("/api/dev/withdrawals", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("출금 정산 테스트는 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const database = requireDatabaseBinding(c.env);
    const withdrawalsResult = await database
      .prepare(
        `
          SELECT
            withdrawals.*,
            users.name AS student_name,
            users.email AS student_email,
            users.phone AS student_phone
          FROM withdrawals
          JOIN users ON users.id = withdrawals.student_user_id
          ORDER BY withdrawals.created_at DESC
          LIMIT 80
        `
      )
      .all<DevWithdrawalRow>();
    const withdrawals = (withdrawalsResult.results || []).map(toDevWithdrawalDto);

    return c.json(success({ withdrawals }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "출금 요청 목록을 불러오지 못했습니다."), 400);
  }
});

app.post("/api/dev/withdrawals/demo", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("출금 정산 테스트는 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const body = (await c.req.json<{ amount?: string | number; walletAddress?: string }>().catch(() => ({}))) as {
      amount?: string | number;
      walletAddress?: string;
    };
    const amount = parseAmount(parseCurrencyInput(body.amount ?? "12"));

    if (amount <= 0) {
      return c.json(failure("테스트 출금 금액은 0보다 커야 합니다."), 400);
    }

    const database = requireDatabaseBinding(c.env);
    const now = new Date().toISOString();
    const walletAddress = normalizeWalletAddress(
      body.walletAddress || "0xb1530000000000000000000000000000001996b5"
    );
    const studentProfile = {
      googleSub: "dev-google-student",
      name: "테스트 학생",
      email: "dev.student@campus-reward-chain.local",
      phone: "010-0000-0001"
    };
    const legacyStudent = await findUserByEmailAndRole(
      database,
      "dev.withdrawal.student@campus-reward-chain.local",
      "student"
    );

    if (legacyStudent) {
      await deleteUserTestData(database, legacyStudent.id);
    }

    let student = await findUserByProvider(database, "google", studentProfile.googleSub);

    if (!student) {
      student = await findUserByEmailAndRole(database, studentProfile.email, "student");
    }

    if (!student) {
      const studentId = crypto.randomUUID();

      await createUserWithIdentity(database, {
        id: studentId,
        role: "student",
        name: studentProfile.name,
        email: studentProfile.email,
        phone: studentProfile.phone,
        avatarUrl: "",
        companyName: "",
        googleSub: studentProfile.googleSub,
        walletAddress,
        createdAt: now
      });

      student = await findUserById(database, studentId);
    }

    if (!student) {
      return c.json(failure("테스트 학생 계정을 생성하지 못했습니다."), 500);
    }

    await ensureGoogleIdentity(database, student.id, studentProfile.googleSub, studentProfile.email, now);
    await deleteWalletIdentityByAddress(database, walletAddress);
    await ensureWalletIdentity(database, student.id, walletAddress, now);

    const existingWithdrawal = await database
      .prepare(
        `
          SELECT
            withdrawals.*,
            users.name AS student_name,
            users.email AS student_email,
            users.phone AS student_phone
          FROM withdrawals
          JOIN users ON users.id = withdrawals.student_user_id
          WHERE withdrawals.student_user_id = ?
            AND withdrawals.status = 'processing'
          ORDER BY withdrawals.created_at DESC
          LIMIT 1
        `
      )
      .bind(student.id)
      .first<DevWithdrawalRow>();

    if (existingWithdrawal) {
      return c.json(success({ withdrawal: toDevWithdrawalDto(existingWithdrawal), created: false }));
    }

    const withdrawalId = crypto.randomUUID();
    const transactionId = crypto.randomUUID();
    const amountText = formatAmount(amount);

    await database.batch([
      database
        .prepare(
          `
            INSERT INTO withdrawals (
              id, student_user_id, wallet_address, amount,
              status, tx_hash, explorer_url, note,
              created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'processing', NULL, NULL, '개발용 테스트 출금 요청', ?, ?)
          `
        )
        .bind(withdrawalId, student.id, walletAddress, amountText, now, now),
      database
        .prepare(
          `
            INSERT INTO balances (
              user_id, deposited_amount, available_amount, locked_amount,
              reward_amount, withdrawable_amount, updated_at
            ) VALUES (?, '0', '0', '0', ?, '0', ?)
            ON CONFLICT(user_id) DO UPDATE SET
              reward_amount = CASE
                WHEN CAST(balances.reward_amount AS REAL) < CAST(excluded.reward_amount AS REAL)
                  THEN excluded.reward_amount
                ELSE balances.reward_amount
              END,
              withdrawable_amount = '0',
              updated_at = excluded.updated_at
          `
        )
        .bind(student.id, amountText, now),
      database
        .prepare(
          `
            INSERT INTO chain_transactions (
              id, user_id, type, direction, asset_symbol, amount, status,
              tx_hash, network, explorer_url, block_number,
              related_entity_type, related_entity_id, note, error_message,
              created_at, updated_at, confirmed_at
            ) VALUES (?, ?, 'withdraw', 'out', 'USDC', ?, 'pending', NULL, 'offchain-local', '', NULL, 'withdrawal', ?, '개발용 테스트 출금 요청', '', ?, ?, NULL)
          `
        )
        .bind(transactionId, student.id, amountText, withdrawalId, now, now)
    ]);

    const withdrawal = await database
      .prepare(
        `
          SELECT
            withdrawals.*,
            users.name AS student_name,
            users.email AS student_email,
            users.phone AS student_phone
          FROM withdrawals
          JOIN users ON users.id = withdrawals.student_user_id
          WHERE withdrawals.id = ?
          LIMIT 1
        `
      )
      .bind(withdrawalId)
      .first<DevWithdrawalRow>();

    return c.json(success({ withdrawal: withdrawal ? toDevWithdrawalDto(withdrawal) : null, created: true }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "테스트 출금 요청 생성에 실패했습니다."), 400);
  }
});

app.patch("/api/dev/withdrawals/:withdrawalId", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("출금 정산 테스트는 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const withdrawalId = requireText(c.req.param("withdrawalId"), "출금 요청");
    const body = (await c.req.json<WithdrawalSettlementInput>().catch(() => ({}))) as Partial<WithdrawalSettlementInput>;
    const nextStatus = String(body.status || "").trim();

    if (nextStatus !== "sent" && nextStatus !== "failed") {
      return c.json(failure("출금 상태는 sent 또는 failed만 처리할 수 있습니다."), 400);
    }

    const database = requireDatabaseBinding(c.env);
    const withdrawal = await database
      .prepare("SELECT * FROM withdrawals WHERE id = ?")
      .bind(withdrawalId)
      .first<WithdrawalRow>();

    if (!withdrawal) {
      return c.json(failure("출금 요청을 찾을 수 없습니다."), 404);
    }

    if (withdrawal.status !== "processing") {
      return c.json(failure("이미 처리된 출금 요청입니다."), 409);
    }

    const now = new Date().toISOString();
    const txHash = String(body.txHash || withdrawal.tx_hash || "").trim();
    const submittedExplorerUrl = String(body.explorerUrl || withdrawal.explorer_url || "").trim();
    const explorerUrl = submittedExplorerUrl || (txHash ? getBlockExplorerTxUrl(c.env, txHash) : "");

    if (txHash && !isTxHash(txHash)) {
      return c.json(failure("트랜잭션 해시는 0x로 시작하는 64자리 hex 값이어야 합니다."), 400);
    }

    const note =
      String(body.note || "").trim() ||
      (nextStatus === "sent" ? "출금 전송 완료" : "출금 전송 실패");
    const errorMessage =
      nextStatus === "failed"
        ? String(body.errorMessage || note).trim()
        : "";
    const statements = [
      database
        .prepare(
          `
            UPDATE withdrawals
            SET status = ?,
                tx_hash = ?,
                explorer_url = ?,
                note = ?,
                updated_at = ?
            WHERE id = ?
          `
        )
        .bind(nextStatus, txHash || null, explorerUrl || null, note, now, withdrawalId),
      database
        .prepare(
          `
            UPDATE chain_transactions
            SET status = ?,
                tx_hash = ?,
                explorer_url = ?,
                note = ?,
                error_message = ?,
                updated_at = ?,
                confirmed_at = ?
            WHERE related_entity_type = 'withdrawal'
              AND related_entity_id = ?
              AND type = 'withdraw'
          `
        )
        .bind(
          nextStatus === "sent" ? "confirmed" : "failed",
          txHash || null,
          explorerUrl || "",
          note,
          errorMessage,
          now,
          nextStatus === "sent" ? now : null,
          withdrawalId
        )
    ];

    if (nextStatus === "failed") {
      const balance = await database
        .prepare(
          `
            SELECT reward_amount, withdrawable_amount
            FROM balances
            WHERE user_id = ?
            LIMIT 1
          `
        )
        .bind(withdrawal.student_user_id)
        .first<BalanceRow>();
      const restoredWithdrawable = addAmount(balance?.withdrawable_amount, withdrawal.amount);
      const rewardAmount = balance?.reward_amount || withdrawal.amount;

      statements.push(
        database
          .prepare(
            `
              INSERT INTO balances (
                user_id, deposited_amount, available_amount, locked_amount,
                reward_amount, withdrawable_amount, updated_at
              ) VALUES (?, '0', '0', '0', ?, ?, ?)
              ON CONFLICT(user_id) DO UPDATE SET
                withdrawable_amount = excluded.withdrawable_amount,
                updated_at = excluded.updated_at
            `
          )
          .bind(withdrawal.student_user_id, rewardAmount, restoredWithdrawable, now)
      );
    }

    await database.batch(statements);

    const nextWithdrawal = await database
      .prepare(
        `
          SELECT
            withdrawals.*,
            users.name AS student_name,
            users.email AS student_email,
            users.phone AS student_phone
          FROM withdrawals
          JOIN users ON users.id = withdrawals.student_user_id
          WHERE withdrawals.id = ?
          LIMIT 1
        `
      )
      .bind(withdrawalId)
      .first<DevWithdrawalRow>();

    return c.json(
      success({
        withdrawal: nextWithdrawal ? toDevWithdrawalDto(nextWithdrawal) : null
      })
    );
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "출금 정산 처리에 실패했습니다."), 400);
  }
});

app.post("/api/dev/demo/reset", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("시연 데이터 초기화는 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const database = requireDatabaseBinding(c.env);
    const usersToDelete = new Map<string, UserRow>();

    for (const role of ["advertiser", "student"] as const) {
      const profile = getDevUserProfile(role);
      const byProvider = await findUserByProvider(database, "google", profile.googleSub);
      const byEmail = await findUserByEmailAndRole(database, profile.email, role);

      if (byProvider) {
        usersToDelete.set(byProvider.id, byProvider);
      }

      if (byEmail) {
        usersToDelete.set(byEmail.id, byEmail);
      }
    }

    for (const user of usersToDelete.values()) {
      await deleteUserTestData(database, user.id);
    }

    const now = new Date().toISOString();
    const advertiser = await ensureDevRoleUser(database, "advertiser", now);
    const student = await ensureDevRoleUser(database, "student", now);

    await seedAdvertiserDemoCampaignsIfMissing(c, advertiser.id);
    deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });

    return c.json(
      success({
        removed: usersToDelete.size,
        advertiser: toPublicUser(advertiser),
        student: toPublicUser(student)
      })
    );
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "시연 데이터 초기화에 실패했습니다."), 400);
  }
});

app.post("/api/dev/login", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("개발용 로그인은 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const body: { role?: string } = await c.req.json<{ role?: string }>().catch(() => ({}));
    const role = body.role === "advertiser" ? "advertiser" : "student";
    const database = requireDatabaseBinding(c.env);
    const createdAt = new Date().toISOString();
    const profile = getDevUserProfile(role);
    const user = await ensureDevRoleUser(database, role, createdAt);

    if (role === "advertiser") {
      await seedAdvertiserDemoCampaignsIfMissing(c, user.id);
    }

    await touchIdentityLogin(database, "google", profile.googleSub, createdAt);
    await setSessionCookie(c, user);

    return c.json(success({ user: toPublicUser(user) }));
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "개발용 로그인 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/auth/google/verify", async (c) => {
  try {
    const body = await c.req.json<{ credential?: string }>();
    const credential = requireText(body.credential, "Google credential");
    const profile = await verifyGoogleIdToken(c.env.GOOGLE_CLIENT_ID || "", credential);
    return completeGoogleSignIn(c, profile, {
      requiredRole: "advertiser",
      registrationRole: "advertiser"
    });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "Google 로그인 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/auth/google/oauth/verify", async (c) => {
  try {
    const body = await c.req.json<{ accessToken?: string }>();
    const accessToken = requireText(body.accessToken, "Google access token");
    const profile = await verifyGoogleAccessToken(accessToken);
    return completeGoogleSignIn(c, profile, {
      requiredRole: "advertiser",
      registrationRole: "advertiser"
    });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "Google 로그인 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/mobile/auth/google/oauth/verify", async (c) => {
  try {
    const body = await c.req.json<{ accessToken?: string }>();
    const accessToken = requireText(body.accessToken, "Google access token");
    const profile = await verifyGoogleAccessToken(accessToken);

    return completeGoogleSignIn(c, profile, {
      requiredRole: "student",
      registrationRole: "student"
    });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "Google 로그인 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/dev/google/reset", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("이 초기화 기능은 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const body = await c.req.json<{ accessToken?: string }>();
    const accessToken = requireText(body.accessToken, "Google access token");
    const profile = await verifyGoogleAccessToken(accessToken);
    const database = requireDatabaseBinding(c.env);

    let user = await findUserByProvider(database, "google", profile.sub);

    if (!user) {
      user = await findUserByEmail(database, profile.email);
    }

    if (!user) {
      deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
      return c.json(
        success({
          removed: false,
          email: profile.email
        })
      );
    }

    await deleteUserTestData(database, user.id);
    deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });

    return c.json(
      success({
        removed: true,
        email: profile.email
      })
    );
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "Google 테스트 계정 초기화에 실패했습니다."),
      400
    );
  }
});

app.post("/api/dev/registration/reset", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("이 초기화 기능은 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const body = await c.req.json<{
      email?: string;
      walletAddress?: string;
    }>();
    const email = String(body.email || "").trim().toLowerCase();
    const walletAddressInput = String(body.walletAddress || "").trim();

    if (!email && !walletAddressInput) {
      return c.json(failure("초기화할 이메일 또는 지갑 주소를 입력해 주세요."), 400);
    }

    const database = requireDatabaseBinding(c.env);
    const matchedUsers = new Map<string, UserRow>();
    let normalizedWalletAddress = "";

    if (email) {
      const users = await findUsersByEmail(database, email);

      for (const user of users) {
        matchedUsers.set(user.id, user);
      }
    }

    if (walletAddressInput) {
      normalizedWalletAddress = normalizeWalletAddress(walletAddressInput);
      const user = await findUserByWalletAddress(database, normalizedWalletAddress);

      if (user) {
        matchedUsers.set(user.id, user);
      }
    }

    for (const user of matchedUsers.values()) {
      await deleteUserTestData(database, user.id);
    }

    deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });

    return c.json(
      success({
        removed: matchedUsers.size,
        email,
        walletAddress: normalizedWalletAddress
      })
    );
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "가입 테스트 데이터 초기화에 실패했습니다."),
      400
    );
  }
});

app.post("/api/dev/mobile/reset-students", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("이 초기화 기능은 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const database = requireDatabaseBinding(c.env);
    const usersResult = await database
      .prepare("SELECT id FROM users WHERE role = 'student'")
      .all<{ id: string }>();
    const userIds = (usersResult.results || []).map((user) => user.id);

    for (const userId of userIds) {
      await deleteUserTestData(database, userId);
    }

    deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });

    return c.json(
      success({
        removed: userIds.length
      })
    );
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "모바일 테스트 데이터 초기화에 실패했습니다."),
      400
    );
  }
});

app.post("/api/dev/wallet/reset", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("이 초기화 기능은 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const body = await c.req.json<{
      walletAddress?: string;
      nonce?: string;
      signature?: string;
    }>();
    const walletAddress = normalizeWalletAddress(requireText(body.walletAddress, "지갑 주소"));
    const nonce = requireText(body.nonce, "nonce");
    const signature = requireText(body.signature, "서명");
    const database = requireDatabaseBinding(c.env);
    const nonceRow = await findWalletNonce(database, walletAddress, nonce);

    if (!nonceRow) {
      return c.json(failure("유효한 nonce를 찾지 못했습니다."), 401);
    }

    if (new Date(nonceRow.expires_at).getTime() <= Date.now()) {
      return c.json(failure("nonce가 만료되었습니다."), 401);
    }

    const recovered = recoverWalletAddress(nonceRow.message, signature);

    if (recovered !== walletAddress) {
      return c.json(failure("서명한 지갑 주소가 요청한 주소와 다릅니다."), 401);
    }

    await markWalletNonceUsed(database, nonceRow.id, new Date().toISOString());
    const user = await findUserByWalletAddress(database, walletAddress);

    if (!user) {
      deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
      return c.json(
        success({
          removed: false,
          walletAddress,
          mode: "none"
        })
      );
    }

    const identityCount = await countUserIdentities(database, user.id);

    if (identityCount > 1) {
      await deleteWalletIdentityByAddress(database, walletAddress);
      deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
      return c.json(
        success({
          removed: true,
          walletAddress,
          mode: "unlinked"
        })
      );
    }

    await deleteUserTestData(database, user.id);
    deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });

    return c.json(
      success({
        removed: true,
        walletAddress,
        mode: "deleted"
      })
    );
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "MetaMask 테스트 데이터 초기화에 실패했습니다."),
      400
    );
  }
});

app.post("/api/auth/wallet/nonce", async (c) => {
  try {
    const body = await c.req.json<{ walletAddress?: string }>();
    const walletAddress = normalizeWalletAddress(requireText(body.walletAddress, "지갑 주소"));
    const nonce = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 5).toISOString();
    const message = createWalletLoginMessage(c.env.APP_NAME || "Campus Rewardy", nonce);
    const database = requireDatabaseBinding(c.env);

    await createWalletNonce(database, {
      id: crypto.randomUUID(),
      walletAddress,
      nonce,
      message,
      expiresAt,
      createdAt
    });

    return c.json(
      success({
        walletAddress,
        nonce,
        message,
        expiresAt
      })
    );
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "nonce 발급에 실패했습니다."), 400);
  }
});

app.post("/api/auth/wallet/verify", async (c) => {
  try {
    const body = await c.req.json<{
      walletAddress?: string;
      nonce?: string;
      signature?: string;
    }>();
    const walletAddress = normalizeWalletAddress(requireText(body.walletAddress, "지갑 주소"));
    const nonce = requireText(body.nonce, "nonce");
    const signature = requireText(body.signature, "서명");
    return completeWalletSignIn(c, { walletAddress, nonce, signature }, {
      requiredRole: "advertiser",
      registrationRole: "advertiser"
    });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "지갑 로그인 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/mobile/auth/wallet/verify", async (c) => {
  try {
    const body = await c.req.json<{
      walletAddress?: string;
      nonce?: string;
      signature?: string;
    }>();
    const walletAddress = normalizeWalletAddress(requireText(body.walletAddress, "지갑 주소"));
    const nonce = requireText(body.nonce, "nonce");
    const signature = requireText(body.signature, "서명");

    return completeWalletSignIn(c, { walletAddress, nonce, signature }, {
      requiredRole: "student",
      registrationRole: "student"
    });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "지갑 로그인 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/account/wallet/link", async (c) => {
  try {
    const sessionUser = await requireSessionUser(c);
    const body = await c.req.json<{
      walletAddress?: string;
      nonce?: string;
      signature?: string;
    }>();
    const walletAddress = normalizeWalletAddress(requireText(body.walletAddress, "지갑 주소"));
    const nonce = requireText(body.nonce, "nonce");
    const signature = requireText(body.signature, "서명");
    const database = requireDatabaseBinding(c.env);
    const nonceRow = await findWalletNonce(database, walletAddress, nonce);

    if (!nonceRow) {
      return c.json(failure("유효한 nonce를 찾지 못했습니다."), 401);
    }

    if (new Date(nonceRow.expires_at).getTime() <= Date.now()) {
      return c.json(failure("nonce가 만료되었습니다."), 401);
    }

    const recovered = recoverWalletAddress(nonceRow.message, signature);

    if (recovered !== walletAddress) {
      return c.json(failure("서명한 지갑 주소가 요청한 주소와 다릅니다."), 401);
    }

    await markWalletNonceUsed(database, nonceRow.id, new Date().toISOString());

    if (sessionUser.linked_wallet_address && sessionUser.linked_wallet_address !== walletAddress) {
      return c.json(failure("이 계정에는 이미 다른 지갑이 연결되어 있습니다."), 409);
    }

    const walletOwner = await findUserByWalletAddress(database, walletAddress);

    if (walletOwner && walletOwner.id !== sessionUser.id) {
      return c.json(failure("이 지갑은 다른 계정에 이미 연결되어 있습니다."), 409);
    }

    await ensureWalletIdentity(database, sessionUser.id, walletAddress, new Date().toISOString());
    await touchIdentityLogin(database, "wallet", walletAddress, new Date().toISOString());

    const refreshedUser = await findUserById(database, sessionUser.id);

    if (!refreshedUser) {
      return c.json(failure("지갑 연결 후 사용자 정보를 불러오지 못했습니다."), 500);
    }

    return c.json(
      success({
        user: toPublicUser(refreshedUser)
      })
    );
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "지갑 연결에 실패했습니다."),
      400
    );
  }
});

app.post("/api/account/wallet/unlink", async (c) => {
  try {
    const sessionUser = await requireSessionUser(c);
    const database = requireDatabaseBinding(c.env);

    if (!sessionUser.linked_wallet_address) {
      return c.json(failure("현재 연결된 지갑이 없습니다."), 409);
    }

    const identityCount = await countUserIdentities(database, sessionUser.id);

    if (identityCount <= 1) {
      return c.json(failure("이 계정의 마지막 로그인 수단은 해제할 수 없습니다."), 409);
    }

    await deleteWalletIdentityByAddress(database, sessionUser.linked_wallet_address);

    const refreshedUser = await findUserById(database, sessionUser.id);

    if (!refreshedUser) {
      return c.json(failure("지갑 해제 후 사용자 정보를 불러오지 못했습니다."), 500);
    }

    return c.json(
      success({
        user: toPublicUser(refreshedUser)
      })
    );
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "지갑 연결 해제에 실패했습니다."),
      400
    );
  }
});

app.post("/api/auth/register", async (c) => {
  try {
    const body = await c.req.json<RegisterBody>();
    return completeRegistration(c, body, { forceRole: "advertiser" });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "회원가입 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/mobile/auth/register", async (c) => {
  try {
    const body = await c.req.json<RegisterBody>();
    return completeRegistration(c, body, { forceRole: "student" });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "회원가입 처리에 실패했습니다."),
      400
    );
  }
});

app.notFound((c) => {
  return c.json(failure("API route not found."), 404);
});

export default app;
